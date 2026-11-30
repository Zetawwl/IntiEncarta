// src/views/SetupWizardView.ts — Asistente de instalación e importación de ISO (Fase 6)
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { api, type IsoProgressEvent, type IsoValidation, type SetupStatus } from "../api";
import { router } from "../router";
import { renderIntiEmblemSvg } from "../utils/intiLogo";
import { clearHomeCategoriesCache } from "./HomeView";

let activeUnlisten: UnlistenFn | null = null;

export function cleanupSetupWizardListeners(): void {
  if (activeUnlisten) {
    try {
      activeUnlisten();
    } catch (_) {}
    activeUnlisten = null;
  }
}

export async function SetupWizardView(): Promise<string> {
  let status: SetupStatus = {
    db_exists: false,
    has_any_pack: false,
    has_classic_pack: false,
    active_packs: [],
    total_articles: 0,
    default_output_dir: "~/.local/share/inti-encarta",
    suggested_iso_path: "",
  };

  try {
    status = await api.checkSetupStatus();
  } catch (_) {}

  const packNotice = status.has_classic_pack
    ? `<div class="setup-status-banner banner-installed">
         <strong>✓ Paquete clásico ya instalado:</strong> puedes reimportar o reparar desde la ISO cuando quieras sin perder tus paquetes de expansión instalados.
       </div>`
    : status.has_any_pack
    ? `<div class="setup-status-banner banner-partial">
         <strong>✨ Tienes paquetes educativos libres listos (${status.active_packs.join(", ")}):</strong> puedes importar también la ISO clásica o continuar directamente.
       </div>`
    : `<div class="setup-status-banner banner-fresh">
         <strong>👋 ¡Bienvenido a IntiEncarta!</strong> Para comenzar con la enciclopedia clásica, selecciona tu archivo <code>.iso</code> original de <em>Mi Primera Encarta</em>.
       </div>`;

  return `
    <div class="setup-wizard-page" data-suggested-iso="${esc(status.suggested_iso_path)}">
      <div class="setup-wizard-card">
        <header class="setup-wizard-header">
          <div class="setup-brand-wrap">
            ${renderIntiEmblemSvg("setup", "setup-inti-svg")}
            <div>
              <h1 class="setup-title">Asistente de Instalación de IntiEncarta</h1>
              <p class="setup-subtitle">Importador local de recursos a formatos abiertos Linux (WebP, OGG, WebM y SQLite FTS5)</p>
            </div>
          </div>
          ${
            status.has_any_pack
              ? `<a href="#/" class="setup-skip-btn" title="Ir a la enciclopedia">Continuar sin ISO →</a>`
              : ""
          }
        </header>

        ${packNotice}

        <div class="setup-step-box">
          <div class="setup-step-title">
            <span class="setup-step-num">1</span>
            <span>Selecciona tu imagen ISO de Mi Primera Encarta</span>
          </div>

          <div class="setup-iso-input-row">
            <input type="text"
                   id="setup-iso-path"
                   class="setup-iso-input"
                   value="${esc(status.suggested_iso_path)}"
                   placeholder="/home/usuario/Descargas/Encarta.iso"
                   autocomplete="off" />
            <button type="button" class="setup-btn setup-btn-browse" id="btn-pick-iso">
              📂 Buscar ISO...
            </button>
            <button type="button" class="setup-btn setup-btn-validate" id="btn-validate-iso">
              Verificar
            </button>
          </div>

          <div class="setup-validation-box hidden" id="setup-validation-box"></div>
          <p class="setup-hint-text">
            Destino de extracción local (XDG): <code>${esc(status.default_output_dir)}</code> · No se modificará ni distribuirá tu archivo ISO original.
          </p>
        </div>

        <div class="setup-step-box">
          <div class="setup-step-title">
            <span class="setup-step-num">2</span>
            <span>Extracción y conversión automática</span>
          </div>

          <div class="setup-actions-row">
            <button type="button" class="setup-btn setup-btn-primary" id="btn-start-import" ${status.suggested_iso_path ? "" : "disabled"}>
              🚀 ${status.has_classic_pack ? "Reimportar paquete clásico" : "Comenzar importación"}
            </button>
            <button type="button" class="setup-btn setup-btn-cancel hidden" id="btn-cancel-import">
              Cancelar
            </button>
            <a href="#/" class="setup-btn setup-btn-finish hidden" id="btn-enter-app">
              Entrar a IntiEncarta →
            </a>
          </div>

          <div class="setup-progress-area hidden" id="setup-progress-area">
            <div class="setup-progress-meta">
              <span class="setup-stage-text" id="setup-stage-text">Preparando importación...</span>
              <span class="setup-pct-text" id="setup-pct-text">0%</span>
            </div>
            <div class="setup-progress-track">
              <div class="setup-progress-fill" id="setup-progress-fill" style="width: 0%;"></div>
            </div>
            <pre class="setup-log-box" id="setup-log-box"></pre>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function initSetupWizardEvents(): void {
  cleanupSetupWizardListeners();

  const pathInput = document.getElementById("setup-iso-path") as HTMLInputElement | null;
  const pickBtn = document.getElementById("btn-pick-iso") as HTMLButtonElement | null;
  const valBtn = document.getElementById("btn-validate-iso") as HTMLButtonElement | null;
  const valBox = document.getElementById("setup-validation-box");
  const startBtn = document.getElementById("btn-start-import") as HTMLButtonElement | null;
  const cancelBtn = document.getElementById("btn-cancel-import") as HTMLButtonElement | null;
  const enterBtn = document.getElementById("btn-enter-app") as HTMLElement | null;
  const progArea = document.getElementById("setup-progress-area");
  const stageText = document.getElementById("setup-stage-text");
  const pctText = document.getElementById("setup-pct-text");
  const progFill = document.getElementById("setup-progress-fill");
  const logBox = document.getElementById("setup-log-box");

  let isRunning = false;
  let lastValidatedPath = "";
  let lastValidOk = false;

  const setValidationUi = (res: IsoValidation | null, errMsg?: string) => {
    if (!valBox) return;
    valBox.classList.remove("hidden", "val-ok", "val-err");
    if (errMsg) {
      valBox.classList.add("val-err");
      valBox.textContent = `✕ ${errMsg}`;
      lastValidOk = false;
      if (startBtn && !isRunning) startBtn.disabled = true;
      return;
    }
    if (!res) {
      valBox.classList.add("hidden");
      return;
    }
    lastValidOk = res.valid;
    lastValidatedPath = pathInput?.value.trim() || "";
    valBox.classList.add(res.valid ? "val-ok" : "val-err");
    valBox.textContent = `${res.valid ? "✓" : "✕"} ${res.message}`;
    if (startBtn && !isRunning) {
      startBtn.disabled = !res.valid;
    }
  };

  const runValidation = async () => {
    const p = pathInput?.value.trim() || "";
    if (!p) {
      setValidationUi(null, "Selecciona o escribe primero la ruta del archivo .iso.");
      return false;
    }
    if (valBtn) valBtn.disabled = true;
    try {
      const res = await api.validateIsoFile(p);
      setValidationUi(res);
      return res.valid;
    } catch (err) {
      setValidationUi(null, String(err));
      return false;
    } finally {
      if (valBtn) valBtn.disabled = false;
    }
  };

  // Validar automáticamente si viene sugerida una ISO existente
  if (pathInput?.value.trim()) {
    void runValidation();
  }

  pathInput?.addEventListener("input", () => {
    const hasText = Boolean(pathInput.value.trim());
    if (startBtn && !isRunning) startBtn.disabled = !hasText;
    if (valBox && pathInput.value.trim() !== lastValidatedPath) {
      lastValidOk = false;
    }
  });

  pickBtn?.addEventListener("click", async () => {
    if (isRunning) return;
    pickBtn.disabled = true;
    try {
      const picked = await api.pickIsoFile();
      if (picked && pathInput) {
        pathInput.value = picked;
        await runValidation();
      }
    } catch (err) {
      setValidationUi(null, String(err));
      pathInput?.focus();
    } finally {
      pickBtn.disabled = false;
    }
  });

  valBtn?.addEventListener("click", () => {
    void runValidation();
  });

  const appendLog = (line: string) => {
    if (!logBox) return;
    const prev = logBox.textContent ? logBox.textContent.split("\n") : [];
    prev.push(line);
    if (prev.length > 80) prev.splice(0, prev.length - 80);
    logBox.textContent = prev.join("\n");
    logBox.scrollTop = logBox.scrollHeight;
  };

  const setRunningState = (running: boolean) => {
    isRunning = running;
    if (startBtn) startBtn.disabled = running;
    if (pickBtn) pickBtn.disabled = running;
    if (valBtn) valBtn.disabled = running;
    if (pathInput) pathInput.disabled = running;
    cancelBtn?.classList.toggle("hidden", !running);
  };

  startBtn?.addEventListener("click", async () => {
    const isoPath = pathInput?.value.trim() || "";
    if (!isoPath || isRunning) return;

    if (!lastValidOk || lastValidatedPath !== isoPath) {
      const ok = await runValidation();
      if (!ok) return;
    }

    cleanupSetupWizardListeners();
    if (logBox) logBox.textContent = "";
    if (stageText) stageText.textContent = "Iniciando proceso de extracción...";
    if (pctText) pctText.textContent = "0%";
    if (progFill) progFill.style.width = "0%";
    progArea?.classList.remove("hidden");
    enterBtn?.classList.add("hidden");
    setRunningState(true);

    try {
      activeUnlisten = await listen<IsoProgressEvent>("iso-import-progress", (ev) => {
        const p = ev.payload;
        if (p.percent !== null && p.percent !== undefined) {
          const pct = Math.max(0, Math.min(100, p.percent));
          if (pctText) pctText.textContent = `${pct}%`;
          if (progFill) progFill.style.width = `${pct}%`;
        }
        if (p.stage && stageText) {
          stageText.textContent = p.stage;
        }
        if (p.log_line) {
          appendLog(p.log_line);
        }
        if (p.finished) {
          setRunningState(false);
          cleanupSetupWizardListeners();
          if (p.success) {
            clearHomeCategoriesCache();
            enterBtn?.classList.remove("hidden");
            if (startBtn) startBtn.classList.add("hidden");
            setValidationUi({
              valid: true,
              message: "¡Importación completada! Todo el contenido está listo para explorar.",
              found_contkdc: true,
              found_msencdat: true,
              size_mb: 0,
            });
          } else if (p.error) {
            setValidationUi(null, p.error);
          }
        }
      });

      await api.startIsoImport(isoPath);
    } catch (err) {
      setRunningState(false);
      cleanupSetupWizardListeners();
      setValidationUi(null, String(err));
    }
  });

  cancelBtn?.addEventListener("click", async () => {
    try {
      await api.cancelIsoImport();
      appendLog("Cancelación solicitada por el usuario...");
    } catch (_) {}
  });

  enterBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    router.navigate("#/");
  });
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
