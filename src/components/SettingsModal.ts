// src/components/SettingsModal.ts — Modal de Configuración de IntiEncarta
import { open as shellOpen } from "@tauri-apps/plugin-shell";
import { api, type AppInfo, type PackInfo } from "../api";
import { router } from "../router";
import { clearHomeCategoriesCache } from "../views/HomeView";
import {
  UI_SCALE_OPTIONS,
  loadPreferences,
  onPreferencesChange,
  savePreferences,
} from "../utils/preferences";

interface LanguageOption {
  code: string;
  label: string;
  available: boolean;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GitHubReleaseLatest {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "es", label: "Español (España / Latinoamérica)", available: true },
];

const LANG_STORAGE_KEY = "inti_encarta_language";
const GITHUB_RELEASES_LATEST_URL = "https://api.github.com/repos/Zetawwl/IntiEncarta/releases/latest";
const GITHUB_RELEASES_PAGE_URL = "https://github.com/Zetawwl/IntiEncarta/releases";

let escListener: ((e: KeyboardEvent) => void) | null = null;
let unsubModalPrefs: (() => void) | null = null;
let cachedAppInfo: AppInfo | null = null;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isSafeHttpsUrl(url: string | undefined): url is string {
  return typeof url === "string" && /^https:\/\//i.test(url.trim());
}

async function openExternalUrl(url: string): Promise<void> {
  if (!isSafeHttpsUrl(url)) return;
  try {
    await shellOpen(url);
    return;
  } catch (_) {
    // Respaldo cuando se ejecuta en navegador durante desarrollo
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

function formatAssetSizeMb(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return "";
  return ` (${(bytes / (1024 * 1024)).toFixed(1)} MB)`;
}

function getSavedLanguage(): string {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved && l.available)) {
      return saved;
    }
  } catch (_) {}
  return "es";
}

function saveLanguage(code: string) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, code);
  } catch (_) {}
}

function compareSemver(current: string, latest: string): number {
  const pa = current.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = latest.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const a = pa[i] ?? 0;
    const b = pb[i] ?? 0;
    if (a < b) return -1;
    if (a > b) return 1;
  }
  return 0;
}

function ensureModalRoot(): HTMLElement {
  let root = document.getElementById("settings-modal");
  if (!root) {
    root = document.createElement("div");
    root.id = "settings-modal";
    root.className = "settings-modal-overlay hidden";
    document.body.appendChild(root);
  }
  return root;
}

export function closeSettingsModal(): void {
  const root = document.getElementById("settings-modal");
  if (root) {
    root.classList.add("hidden");
    root.innerHTML = "";
  }
  if (escListener) {
    window.removeEventListener("keydown", escListener);
    escListener = null;
  }
  if (unsubModalPrefs) {
    unsubModalPrefs();
    unsubModalPrefs = null;
  }
}

export async function openSettingsModal(): Promise<void> {
  const root = ensureModalRoot();
  const prefs = loadPreferences();
  const currentLang = prefs.language || getSavedLanguage();

  root.innerHTML = `
    <div class="settings-modal-backdrop" id="settings-backdrop"></div>
    <section class="settings-modal-window" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
      <header class="settings-modal-header">
        <div class="settings-header-title-wrap">
          <span class="settings-header-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="settings-header-gear-svg">
              <path fill="currentColor" d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6s3.6 1.62 3.6 3.6s-1.62 3.6-3.6 3.6z"/>
            </svg>
          </span>
          <h2 id="settings-modal-title">Configuración</h2>
        </div>
        <button type="button" class="settings-close-btn" id="btn-close-settings" title="Cerrar" aria-label="Cerrar configuración">✕</button>
      </header>

      <div class="settings-modal-body">
        <!-- 1. Idioma -->
        <div class="settings-section">
          <div class="settings-section-head">
            <h3>🌐 Idioma de la interfaz</h3>
            <span class="settings-pill-badge">Español</span>
          </div>
          <div class="settings-row">
            <label for="settings-language-select" class="settings-label">Idioma activo:</label>
            <select id="settings-language-select" class="settings-select">
              ${SUPPORTED_LANGUAGES.map(
                (lang) =>
                  `<option value="${esc(lang.code)}" ${lang.code === currentLang ? "selected" : ""}>${esc(lang.label)}</option>`
              ).join("")}
            </select>
          </div>
          <p class="settings-help-text" id="settings-lang-note">
            Actualmente solo está disponible Español. La arquitectura queda preparada para futuros paquetes de idioma.
          </p>
        </div>

        <!-- 2. Audio y Volumen independiente -->
        <div class="settings-section">
          <div class="settings-section-head">
            <h3>🔊 Audio y volumen independiente</h3>
            <button type="button" class="settings-mute-pill ${prefs.muted ? "is-muted" : ""}" id="settings-btn-mute">
              ${prefs.muted ? "🔇 Sonido silenciado" : "🔊 Silenciar todo"}
            </button>
          </div>
          <div class="settings-volume-list">
            <label class="settings-volume-row">
              <div class="settings-volume-label-row">
                <span>🎬 Multimedia / Artículos (videos WebM y audios OGG)</span>
                <strong id="settings-media-vol-val">${prefs.muted ? "Silencio" : `${Math.round(prefs.mediaVolume * 100)}%`}</strong>
              </div>
              <input type="range" id="settings-media-vol-range" min="0" max="100" step="1" value="${Math.round(prefs.mediaVolume * 100)}" />
            </label>
            <label class="settings-volume-row">
              <div class="settings-volume-label-row">
                <span>🎮 Juegos y Actividades (Minijuegos y Ruffle Flash)</span>
                <strong id="settings-games-vol-val">${prefs.muted ? "Silencio" : `${Math.round(prefs.gamesVolume * 100)}%`}</strong>
              </div>
              <input type="range" id="settings-games-vol-range" min="0" max="100" step="1" value="${Math.round(prefs.gamesVolume * 100)}" />
            </label>
          </div>
        </div>

        <!-- 3. Escala de interfaz (HiDPI / Zoom) -->
        <div class="settings-section">
          <div class="settings-section-head">
            <h3>🖥️ Escala de interfaz (HiDPI / Zoom)</h3>
            <span class="settings-pill-badge settings-pill-version" id="settings-scale-badge">${Math.round(prefs.uiScale * 100)}%</span>
          </div>
          <div class="settings-scale-pills" id="settings-scale-pills">
            ${UI_SCALE_OPTIONS.map(
              (sc) => `
              <button type="button"
                      class="settings-scale-btn ${Math.abs(prefs.uiScale - sc) < 0.01 ? "active" : ""}"
                      data-scale="${sc}">
                ${Math.round(sc * 100)}%
              </button>`
            ).join("")}
          </div>
          <p class="settings-help-text">
            También puedes ajustar en cualquier momento con los atajos <code>Ctrl + +</code>, <code>Ctrl + -</code> y <code>Ctrl + 0</code>.
          </p>
        </div>

        <!-- 4. Información de versión -->
        <div class="settings-section">
          <div class="settings-section-head">
            <h3>ℹ️ Información de versión</h3>
            <span class="settings-pill-badge settings-pill-version" id="settings-version-badge">v0.1.0</span>
          </div>
          <div class="settings-info-grid" id="settings-info-grid">
            <div class="settings-info-row">
              <span class="settings-info-key">Aplicación:</span>
              <span class="settings-info-val">IntiEncarta</span>
            </div>
            <div class="settings-info-row">
              <span class="settings-info-key">Motor nativo:</span>
              <span class="settings-info-val">Cargando información del sistema...</span>
            </div>
          </div>
        </div>

        <!-- 5. Paquetes educativos instalados -->
        <div class="settings-section">
          <div class="settings-section-head">
            <h3>📚 Paquetes educativos instalados</h3>
            <span class="settings-pill-badge" id="settings-packs-count">Cargando...</span>
          </div>
          <div class="settings-packs-list" id="settings-packs-list">
            <p class="settings-help-text">Buscando paquetes en ~/.local/share/inti-encarta/packs/...</p>
          </div>
          <div class="settings-iso-reimport-bar">
            <button type="button" class="settings-iso-wizard-btn" id="btn-open-iso-wizard">
              💿 Importar ISO clásica / Reinstalar paquete base
            </button>
          </div>
        </div>

        <!-- 6. Actualizaciones -->
        <div class="settings-section">
          <div class="settings-section-head">
            <h3>🔄 Actualizaciones</h3>
          </div>
          <div class="settings-updates-bar">
            <button type="button" class="settings-update-btn" id="btn-check-updates">
              Buscar actualizaciones
            </button>
          </div>
          <div class="settings-update-status status-idle" id="settings-update-status">
            Comprueba si hay nuevas versiones disponibles de IntiEncarta.
          </div>
        </div>
      </div>

      <footer class="settings-modal-footer">
        <button type="button" class="settings-done-btn" id="btn-done-settings">Cerrar</button>
      </footer>
    </section>
  `;

  root.classList.remove("hidden");

  document.getElementById("settings-backdrop")?.addEventListener("click", closeSettingsModal);
  document.getElementById("btn-close-settings")?.addEventListener("click", closeSettingsModal);
  document.getElementById("btn-done-settings")?.addEventListener("click", closeSettingsModal);

  if (escListener) window.removeEventListener("keydown", escListener);
  escListener = (e: KeyboardEvent) => {
    if (e.key === "Escape") closeSettingsModal();
  };
  window.addEventListener("keydown", escListener);

  const langSelect = document.getElementById("settings-language-select") as HTMLSelectElement | null;
  langSelect?.addEventListener("change", () => {
    saveLanguage(langSelect.value);
    savePreferences({ language: langSelect.value });
  });

  // Controles de audio y escala HiDPI sincronizados con barra rápida
  const muteBtn = document.getElementById("settings-btn-mute");
  const mediaVolRange = document.getElementById("settings-media-vol-range") as HTMLInputElement | null;
  const gamesVolRange = document.getElementById("settings-games-vol-range") as HTMLInputElement | null;
  const mediaVolVal = document.getElementById("settings-media-vol-val");
  const gamesVolVal = document.getElementById("settings-games-vol-val");
  const scaleBadge = document.getElementById("settings-scale-badge");
  const scaleBtns = root.querySelectorAll<HTMLButtonElement>(".settings-scale-btn");

  const syncModalPrefsUi = () => {
    const p = loadPreferences();
    const mPct = Math.round(p.mediaVolume * 100);
    const gPct = Math.round(p.gamesVolume * 100);
    if (mediaVolRange) mediaVolRange.value = String(mPct);
    if (gamesVolRange) gamesVolRange.value = String(gPct);
    if (mediaVolVal) mediaVolVal.textContent = p.muted ? "Silencio" : `${mPct}%`;
    if (gamesVolVal) gamesVolVal.textContent = p.muted ? "Silencio" : `${gPct}%`;
    if (muteBtn) {
      muteBtn.textContent = p.muted ? "🔇 Sonido silenciado" : "🔊 Silenciar todo";
      muteBtn.classList.toggle("is-muted", p.muted);
    }
    if (scaleBadge) scaleBadge.textContent = `${Math.round(p.uiScale * 100)}%`;
    scaleBtns.forEach((b) => {
      const val = parseFloat(b.dataset.scale || "1");
      b.classList.toggle("active", Math.abs(val - p.uiScale) < 0.01);
    });
  };

  if (unsubModalPrefs) unsubModalPrefs();
  unsubModalPrefs = onPreferencesChange(syncModalPrefsUi);

  muteBtn?.addEventListener("click", () => {
    const cur = loadPreferences();
    savePreferences({ muted: !cur.muted });
  });

  mediaVolRange?.addEventListener("input", () => {
    savePreferences({ mediaVolume: parseInt(mediaVolRange.value, 10) / 100, muted: false });
  });

  gamesVolRange?.addEventListener("input", () => {
    savePreferences({ gamesVolume: parseInt(gamesVolRange.value, 10) / 100, muted: false });
  });

  scaleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = parseFloat(btn.dataset.scale || "1");
      savePreferences({ uiScale: sc });
    });
  });

  document.getElementById("btn-open-iso-wizard")?.addEventListener("click", () => {
    closeSettingsModal();
    router.navigate("#/setup");
  });

  // Cargar información real y paquetes instalados desde Rust/Tauri
  let info: AppInfo;
  try {
    info = await api.getAppInfo();
    cachedAppInfo = info;
  } catch (_) {
    info = cachedAppInfo || {
      app_name: "IntiEncarta",
      version: "0.1.0",
      platform: "linux",
      stack: "Tauri v2 · Rust + TypeScript + SQLite FTS5 + Ruffle WASM",
      pack_id: "00_encarta_clasico",
      pack_name: "IntiEncarta Clásico",
      pack_version: "1.0.0",
      pack_installed: true,
      total_articles: 749,
      total_categories: 61,
      total_minigames: 1011,
      pack_path: "~/.local/share/inti-encarta/packs",
      packs_count: 1,
      active_packs_count: 1,
    };
  }

  const renderAppSummary = (curInfo: AppInfo) => {
    const versionBadge = document.getElementById("settings-version-badge");
    const infoGrid = document.getElementById("settings-info-grid");
    if (versionBadge) {
      versionBadge.textContent = `v${curInfo.version}`;
    }
    if (infoGrid) {
      const packStatusClass = curInfo.pack_installed ? "pack-status-ok" : "pack-status-missing";
      const packStatusText = curInfo.pack_installed
        ? `${curInfo.active_packs_count ?? 1} de ${curInfo.packs_count ?? 1} activos`
        : "Sin paquetes";
      infoGrid.innerHTML = `
        <div class="settings-info-row">
          <span class="settings-info-key">Aplicación:</span>
          <span class="settings-info-val"><strong>${esc(curInfo.app_name)} v${esc(curInfo.version)}</strong></span>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-key">Stack nativo:</span>
          <span class="settings-info-val">${esc(curInfo.stack)}</span>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-key">Sistema:</span>
          <span class="settings-info-val">${esc(curInfo.platform)}</span>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-key">Estado de paquetes:</span>
          <span class="settings-info-val">
            <span class="settings-pack-pill ${packStatusClass}">${packStatusText}</span>
          </span>
        </div>
        <div class="settings-info-row">
          <span class="settings-info-key">Acervo activo total:</span>
          <span class="settings-info-val">${curInfo.total_articles.toLocaleString("es-ES")} artículos · ${curInfo.total_categories} categorías · ${curInfo.total_minigames.toLocaleString("es-ES")} actividades</span>
        </div>
      `;
    }
  };

  renderAppSummary(info);

  const renderPacksList = (packs: PackInfo[]) => {
    const countBadge = document.getElementById("settings-packs-count");
    const listEl = document.getElementById("settings-packs-list");
    if (countBadge) {
      const enabledCount = packs.filter((p) => p.enabled).length;
      countBadge.textContent = `${enabledCount}/${packs.length} activos`;
    }
    if (!listEl) return;
    if (packs.length === 0) {
      listEl.innerHTML = `<p class="settings-help-text">No se encontraron paquetes instalados en packs/.</p>`;
      return;
    }
    listEl.innerHTML = packs
      .map(
        (p) => `
      <label class="settings-pack-card ${p.enabled ? "is-enabled" : "is-disabled"}">
        <div class="settings-pack-meta">
          <div class="settings-pack-title-row">
            <strong>${esc(p.name)}</strong>
            <span class="settings-pack-ver">v${esc(p.version)}</span>
            ${p.is_builtin_classic ? "" : `<span class="expansion-pack-pill">✨ Expansión</span>`}
          </div>
          <div class="settings-pack-stats">
            ${p.total_articles.toLocaleString("es-ES")} artículos · ${p.total_categories} categorías${
              p.total_minigames > 0 ? ` · ${p.total_minigames.toLocaleString("es-ES")} actividades` : ""
            }
          </div>
          ${p.description ? `<div class="settings-pack-desc">${esc(p.description)}</div>` : ""}
        </div>
        <div class="settings-pack-toggle-wrap">
          <input type="checkbox"
                 class="settings-pack-checkbox"
                 data-pack-id="${esc(p.pack_id)}"
                 ${p.enabled ? "checked" : ""} />
          <span class="settings-pack-state">${p.enabled ? "Activo" : "Inactivo"}</span>
        </div>
      </label>`
      )
      .join("");

    listEl.querySelectorAll<HTMLInputElement>(".settings-pack-checkbox").forEach((cb) => {
      cb.addEventListener("change", async () => {
        const packId = cb.dataset.packId;
        if (!packId) return;
        cb.disabled = true;
        try {
          const updated = await api.togglePack(packId, cb.checked);
          clearHomeCategoriesCache();
          cachedAppInfo = await api.getAppInfo();
          renderAppSummary(cachedAppInfo);
          renderPacksList(updated);
          window.dispatchEvent(new HashChangeEvent("hashchange"));
        } catch (err) {
          console.error("Error cambiando estado del paquete:", err);
          cb.checked = !cb.checked;
        } finally {
          cb.disabled = false;
        }
      });
    });
  };

  try {
    const packs = await api.getPacks();
    renderPacksList(packs);
  } catch (_) {
    const listEl = document.getElementById("settings-packs-list");
    if (listEl) {
      listEl.innerHTML = `<p class="settings-help-text">Paquete activo: ${esc(info.pack_name)}</p>`;
    }
  }

  // Botón funcional "Buscar actualizaciones" conectado a GitHub Releases (Zetawwl/IntiEncarta)
  const updateBtn = document.getElementById("btn-check-updates") as HTMLButtonElement | null;
  const statusEl = document.getElementById("settings-update-status");

  const bindExternalLinks = (container: HTMLElement) => {
    container.querySelectorAll<HTMLAnchorElement>("a[data-external-url]").forEach((anchor) => {
      anchor.addEventListener("click", (e) => {
        e.preventDefault();
        const targetUrl = anchor.dataset.externalUrl || anchor.href;
        void openExternalUrl(targetUrl);
      });
    });
  };

  updateBtn?.addEventListener("click", async () => {
    if (!statusEl || !info) return;
    updateBtn.disabled = true;
    updateBtn.textContent = "Comprobando...";
    statusEl.className = "settings-update-status status-checking";
    statusEl.textContent = `Consultando GitHub Releases para comparar con v${info.version}...`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      await new Promise((r) => setTimeout(r, 250));

      if (!navigator.onLine) {
        clearTimeout(timer);
        statusEl.className = "settings-update-status status-offline";
        statusEl.textContent = `Sin conexión a internet. Estás usando la versión v${info.version} (modo sin conexión activo).`;
        return;
      }

      const resp = await fetch(GITHUB_RELEASES_LATEST_URL, {
        headers: { Accept: "application/vnd.github+json" },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (resp.status === 404) {
        statusEl.className = "settings-update-status status-offline";
        statusEl.innerHTML = `
          <div>Aún no hay lanzamientos publicados en GitHub (versión local instalada: <strong>v${esc(info.version)}</strong>).</div>
          <div class="settings-update-actions">
            <a href="${GITHUB_RELEASES_PAGE_URL}"
               data-external-url="${GITHUB_RELEASES_PAGE_URL}"
               class="settings-release-link"
               target="_blank"
               rel="noopener noreferrer">
              Abrir lanzamientos en GitHub ↗
            </a>
          </div>
        `;
        bindExternalLinks(statusEl);
        return;
      }

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const data = (await resp.json()) as GitHubReleaseLatest;
      const rawTag = (data.tag_name || data.name || "").trim();
      const latestVersion = rawTag.replace(/^v/i, "") || info.version;
      const displayTag = rawTag
        ? /^v/i.test(rawTag)
          ? rawTag
          : `v${rawTag}`
        : `v${latestVersion}`;
      const timeStr = new Date().toLocaleTimeString("es-ES");

      const appImageAsset = (data.assets || []).find(
        (asset) =>
          isSafeHttpsUrl(asset.browser_download_url) &&
          ((asset.name || "").toLowerCase().endsWith(".appimage") ||
            asset.browser_download_url.toLowerCase().endsWith(".appimage"))
      );
      const releasePageUrl = isSafeHttpsUrl(data.html_url)
        ? data.html_url
        : GITHUB_RELEASES_PAGE_URL;
      const notesBody = (data.body || "").trim();

      if (compareSemver(info.version, latestVersion) < 0) {
        statusEl.className = "settings-update-status status-available";
        const downloadUrl =
          appImageAsset && isSafeHttpsUrl(appImageAsset.browser_download_url)
            ? appImageAsset.browser_download_url
            : releasePageUrl;
        const downloadLabel =
          appImageAsset && isSafeHttpsUrl(appImageAsset.browser_download_url)
            ? `⬇️ Descargar ${appImageAsset.name || `IntiEncarta ${displayTag} (.AppImage)`}${formatAssetSizeMb(appImageAsset.size)}`
            : `⬇️ Descargar ${displayTag} en GitHub`;

        const notesHtml = notesBody
          ? `<div class="settings-update-notes">${esc(notesBody)}</div>`
          : "";

        statusEl.innerHTML = `
          <div class="settings-update-header">
            <strong>🎉 ¡Nueva versión disponible: ${esc(displayTag)}!</strong>
            <span class="settings-update-meta">Instalada: v${esc(info.version)} · Comprobado a las ${esc(timeStr)}</span>
          </div>
          ${notesHtml}
          <div class="settings-update-actions">
            <a href="${esc(downloadUrl)}"
               data-external-url="${esc(downloadUrl)}"
               class="settings-download-release-btn"
               id="btn-download-update"
               target="_blank"
               rel="noopener noreferrer">
              ${esc(downloadLabel)}
            </a>
            <a href="${esc(releasePageUrl)}"
               data-external-url="${esc(releasePageUrl)}"
               class="settings-release-link"
               target="_blank"
               rel="noopener noreferrer">
              Ver en GitHub Releases ↗
            </a>
          </div>
        `;
        bindExternalLinks(statusEl);
      } else {
        statusEl.className = "settings-update-status status-uptodate";
        statusEl.innerHTML = `
          <div>✓ Ya tienes la última versión disponible de IntiEncarta (<strong>${esc(displayTag)}</strong>). Comprobado a las ${esc(timeStr)}.</div>
          <div class="settings-update-actions">
            <a href="${esc(releasePageUrl)}"
               data-external-url="${esc(releasePageUrl)}"
               class="settings-release-link"
               target="_blank"
               rel="noopener noreferrer">
              Ver lanzamiento ${esc(displayTag)} en GitHub ↗
            </a>
          </div>
        `;
        bindExternalLinks(statusEl);
      }
    } catch (_) {
      clearTimeout(timer);
      statusEl.className = "settings-update-status status-offline";
      statusEl.textContent = `No se pudo contactar con GitHub Releases. Versión actual instalada: v${info.version}.`;
    } finally {
      updateBtn.disabled = false;
      updateBtn.textContent = "Buscar actualizaciones";
    }
  });
}
