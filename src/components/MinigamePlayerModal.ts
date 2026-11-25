// src/components/MinigamePlayerModal.ts — Reproductor modal interactivo completo (.swf, .iax, .dcr)
import { api, assetUrl, type MinigameItem } from "../api";

let activePlayerInstance: any = null;
let escHandler: ((e: KeyboardEvent) => void) | null = null;
let audioCtx: AudioContext | null = null;
let activeAudioEl: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playChime(success: boolean) {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (success) {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      osc.frequency.setValueAtTime(1046.50, now + 0.24);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.55);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.linearRampToValueAtTime(160, now + 0.25);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  } catch (e) {
    console.warn("playChime error:", e);
  }
}

export function playDiceSound() {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "square";
      const freq = 450 + Math.random() * 500;
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.08, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.04);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.05);
    }
  } catch (_) {}
}

/**
 * Detecta el tipo MIME de audio real analizando los primeros bytes mágicos
 */
function detectAudioMime(bytes: Uint8Array | number[]): string {
  if (bytes.length >= 4) {
    // Ogg: 'OggS'
    if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
      return "audio/ogg";
    }
    // WAV: 'RIFF....WAVE'
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes.length >= 12) {
      if (bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45) {
        return "audio/wav";
      }
    }
    // MP3: 'ID3' o cabecera frame 0xFF, 0xFB / 0xF3 / 0xF2
    if ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
      return "audio/mpeg";
    }
  }
  return "audio/ogg";
}

function showAudioToast(msg: string) {
  let toast = document.getElementById("mg-audio-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "mg-audio-toast";
    toast.className = "mg-audio-toast";
    document.body.appendChild(toast);
  }
  toast.textContent = `🔈 ${msg}`;
  toast.classList.add("visible");
  setTimeout(() => toast?.classList.remove("visible"), 2500);
}

export async function playAudioFile(filename: string, actId?: string) {
  try {
    if (activeAudioEl) {
      try {
        activeAudioEl.pause();
      } catch (_) {}
      activeAudioEl = null;
    }
    const clean = filename.trim();
    if (!clean) return;

    const base = clean.split("/").pop() || clean;
    const stem = base.replace(/\.(ogg|mp3|wav|wma|mid)$/i, "").trim();

    // Candidatos a probar priorizando .ogg (formato nativo Linux convertido), luego .mp3, .wav y original
    const candidates: string[] = [
      `${stem}.ogg`,
      clean,
      `${stem}.mp3`,
      `${stem}.wav`,
    ];
    if (base !== clean) {
      candidates.push(base, `${stem}.ogg`, `${stem}.mp3`);
    }

    let bytes: number[] | null = null;
    for (const cand of candidates) {
      if (actId) {
        try {
          const res = await api.getMinigameBytes(`${actId}/${cand}`);
          if (res && res.length > 0) {
            bytes = res;
            break;
          }
        } catch (_) {}
      }
      try {
        const res = await api.getMinigameBytes(cand);
        if (res && res.length > 0) {
          bytes = res;
          break;
        }
      } catch (_) {}
    }

    if (bytes && bytes.length > 0) {
      const mime = detectAudioMime(bytes);
      const blob = new Blob([new Uint8Array(bytes)], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const audio = new Audio(blobUrl);
      activeAudioEl = audio;
      audio.onended = () => {
        URL.revokeObjectURL(blobUrl);
        if (activeAudioEl === audio) activeAudioEl = null;
      };
      audio.onerror = () => {
        URL.revokeObjectURL(blobUrl);
        if (activeAudioEl === audio) activeAudioEl = null;
      };
      await audio.play();
    } else {
      console.warn(`Pista de audio no encontrada: ${clean} (${actId || ""})`);
      showAudioToast(`Audio no disponible: "${stem}"`);
    }
  } catch (e) {
    console.warn("playAudioFile error:", e);
  }
}

export async function openMinigameModal(item: MinigameItem) {
  const modalEl = document.getElementById("minigame-modal");
  if (!modalEl) return;

  // Limpiar instancia previa
  closeMinigameModal();

  const isIax = item.extension.toLowerCase() === ".iax";
  const badgeLabel = isIax ? "IAX INTERACTIVO" : item.extension.replace(".", "").toUpperCase();

  modalEl.classList.remove("hidden");
  modalEl.innerHTML = `
    <div class="mg-modal-backdrop" id="mg-modal-backdrop"></div>
    <div class="mg-modal-window">
      <header class="mg-modal-header">
        <div class="mg-modal-title-area">
          <span class="mg-modal-badge mg-badge-${item.extension.replace(".", "").toLowerCase()}">
            ${badgeLabel}
          </span>
          <div class="mg-title-texts">
            <h2 class="mg-modal-title" id="mg-modal-title">${esc(item.title)}</h2>
            <span class="mg-modal-meta" id="mg-modal-meta">${esc(item.filename)} • ${(item.size_bytes / 1024).toFixed(1)} KB</span>
          </div>
        </div>
        <div class="mg-modal-controls">
          <button class="mg-ctrl-btn" id="mg-btn-restart" title="Reiniciar actividad">🔄</button>
          <button class="mg-ctrl-btn" id="mg-btn-fullscreen" title="Pantalla completa">⛶</button>
          <button class="mg-ctrl-btn mg-btn-close" id="mg-btn-close" title="Cerrar">✕</button>
        </div>
      </header>
      <div class="mg-modal-body" id="mg-modal-body">
        <div class="mg-loading">
          <div class="loading-spinner">⏳</div>
          <p>Iniciando actividad interactiva...</p>
        </div>
      </div>
    </div>
  `;

  // Controladores de cierre
  document.getElementById("mg-btn-close")?.addEventListener("click", closeMinigameModal);
  document.getElementById("mg-modal-backdrop")?.addEventListener("click", closeMinigameModal);

  escHandler = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      closeMinigameModal();
    }
  };
  window.addEventListener("keydown", escHandler);

  // Pantalla completa
  const modalWindow = modalEl.querySelector(".mg-modal-window") as HTMLElement;
  document.getElementById("mg-btn-fullscreen")?.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      modalWindow.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  const bodyEl = document.getElementById("mg-modal-body");
  if (!bodyEl) return;

  const ext = item.extension.toLowerCase();

  try {
    if (ext === ".swf") {
      await renderSwfPlayer(item, bodyEl);
    } else if (ext === ".iax") {
      await renderIaxPlayer(item, bodyEl);
    } else {
      renderUnsupportedPlayer(item, bodyEl);
    }
  } catch (err) {
    console.error("Error iniciando actividad interactiva:", err);
    bodyEl.innerHTML = `
      <div class="mg-error-state">
        <span class="mg-error-icon">⚠️</span>
        <h3>No se pudo cargar la actividad</h3>
        <p>${esc(String(err))}</p>
        <button class="mg-retry-btn" id="mg-btn-retry">Reintentar</button>
      </div>
    `;
    document.getElementById("mg-btn-retry")?.addEventListener("click", () => openMinigameModal(item));
  }
}

export function closeMinigameModal() {
  const modalEl = document.getElementById("minigame-modal");
  if (modalEl) {
    modalEl.classList.add("hidden");
    modalEl.innerHTML = "";
  }

  if (activePlayerInstance) {
    try {
      if (typeof activePlayerInstance.pause === "function") {
        activePlayerInstance.pause();
      }
      if (typeof activePlayerInstance.remove === "function") {
        activePlayerInstance.remove();
      }
    } catch (_) {}
    activePlayerInstance = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
    } catch (_) {}
    activeAudioEl = null;
  }

  if (escHandler) {
    window.removeEventListener("keydown", escHandler);
    escHandler = null;
  }
}

/**
 * Comprueba si los bytes corresponden a una cabecera SWF válida ('FWS', 'CWS' o 'ZWS').
 */
function isSwfMagicBytes(bytes: Uint8Array | number[] | null): boolean {
  if (!bytes || bytes.length < 3) return false;
  const b0 = bytes[0];
  const b1 = bytes[1];
  const b2 = bytes[2];
  return (b0 === 0x46 || b0 === 0x43 || b0 === 0x5a) && b1 === 0x57 && b2 === 0x53;
}

/**
 * Detecta el tipo MIME si los bytes corresponden a una imagen (JPEG, PNG, GIF, WebP).
 */
function detectImageMime(bytes: Uint8Array | number[] | null): string | null {
  if (!bytes || bytes.length < 4) return null;
  // JPEG: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  // GIF: 47 49 46 38
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
  // WebP: RIFF ... WEBP
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes.length >= 12 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Reproduce un archivo .SWF usando Ruffle WebAssembly alimentado DIRECTAMENTE en memoria
 * con Uint8Array (evita el error de 'protocolo archivo' de Ruffle).
 */
async function renderSwfPlayer(item: MinigameItem, container: HTMLElement) {
  let bytes: number[];
  try {
    bytes = await api.getMinigameBytes(item.filename);
  } catch (_err) {
    container.innerHTML = `
      <div class="mg-missing-swf-card">
        <span class="mg-missing-icon">⚡</span>
        <h3 class="mg-missing-title">${esc(item.title)}</h3>
        <p class="mg-missing-desc">${esc(item.caption || "Esta animación interactiva requiere un recurso Flash no disponible en el paquete local.")}</p>
        <div class="mg-missing-note">
          <span>ℹ️ Archivo no encontrado: <code>${esc(item.filename)}</code></span>
        </div>
      </div>
    `;
    return;
  }

  // Validación de cabecera mágica antes de invocar Ruffle para evitar 'Invalid SWF'
  if (!isSwfMagicBytes(bytes)) {
    const imgMime = detectImageMime(bytes);
    if (imgMime) {
      const blob = new Blob([new Uint8Array(bytes)], { type: imgMime });
      const blobUrl = URL.createObjectURL(blob);
      container.innerHTML = `
        <div class="mg-static-viewer-wrap" style="display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%; min-height:450px;">
          <img src="${blobUrl}" alt="${esc(item.title)}" style="max-width:100%; max-height:480px; object-fit:contain; border-radius:8px;" />
          <p style="margin-top:0.75rem; color:#eceff1; font-size:0.95rem;">${esc(item.title)}</p>
        </div>
      `;
      return;
    }
    const text = new TextDecoder().decode(new Uint8Array(bytes));
    if (text.includes("<iai") || text.includes("<?xml")) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(text, "text/xml");
      const baseType = doc.querySelector("iai")?.getAttribute("basecontroltype") || "";
      if (baseType) {
        await renderIaxPlayer(item, container);
        return;
      }
    }
  }

  container.innerHTML = `<div class="ruffle-container panorama-stage" id="ruffle-container" style="width:100%; height:460px; min-height:460px;"></div>`;
  const ruffleBox = document.getElementById("ruffle-container")!;

  const ruffleFactory = (window as any).RufflePlayer?.newest?.();
  if (!ruffleFactory) {
    throw new Error("El motor Ruffle WebAssembly no está inicializado en la página.");
  }

  const player = ruffleFactory.createPlayer();
  player.style.width = "100%";
  player.style.height = "100%";
  ruffleBox.appendChild(player);
  activePlayerInstance = player;

  const actId = item.filename.replace(/\.[^/.]+$/, "").split("/").pop() || "";
  const u8 = new Uint8Array(bytes);
  await player.load({
    data: u8,
    base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
    autoplay: "on",
    backgroundColor: "#111111",
    letterbox: "on",
  });

  document.getElementById("mg-btn-restart")?.addEventListener("click", async () => {
    try {
      if (typeof player.reload === "function") {
        await player.reload();
      } else {
        await openMinigameModal(item);
      }
    } catch (_) {
      await openMinigameModal(item);
    }
  });
}

/** Enrutador principal de los 6 motores de archivos .IAX */
async function renderIaxPlayer(item: MinigameItem, container: HTMLElement) {
  const xmlContent = await api.getIaxContent(item.filename);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlContent, "application/xml");

  const iai = doc.querySelector("iai");
  const baseType = iai?.getAttribute("basecontroltype") || "Generic";
  const friendlyName = iai?.getAttribute("friendlyname") || item.title;

  const titleEl = document.getElementById("mg-modal-title");
  if (titleEl && item.title && !item.title.includes("(")) {
    titleEl.textContent = item.title;
  }

  switch (baseType) {
    case "SlideShowControl":
      await renderSlideShowOrVr(doc, friendlyName, container, item);
      break;
    case "DragDrop":
      await renderDragDropGame(doc, friendlyName, container, item);
      break;
    case "MatchGame":
      renderNativeMatchGame(doc, friendlyName, container, item);
      break;
    case "BGAControl":
      renderBoardGame(doc, friendlyName, container, item);
      break;
    case "CrossFadeControl":
      renderCrossFadeTimeline(doc, friendlyName, container, item);
      break;
    case "ZFLControl":
      await renderZflFlash(doc, friendlyName, container, item);
      break;
    default:
      await renderGenericIax(doc, baseType, friendlyName, container, item);
      break;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. MOTOR SLIDESHOW & PANORAMAS VR (SlideShowControl)
// ─────────────────────────────────────────────────────────────────────────────

interface SlideHotspot {
  id: string;
  title: string;
  body: string;
  x: number;
  y: number;
  audio?: string;
  image?: string;
}

interface SlideInfo {
  index: number;
  title: string;
  body: string;
  image: string;
  swfCandidate: string;
  stageW: number;
  stageH: number;
  isVr: boolean;
  fov?: string;
  audio?: string;
  hotspots: SlideHotspot[];
}

function renderHotspotsHtml(hotspots: SlideHotspot[], stageW: number, stageH: number): string {
  if (hotspots.length === 0) return "";
  return `
    <div class="slide-labels-layer" id="slide-labels-layer">
      ${hotspots
        .map((h) => {
          // Coordenadas con límites seguros (clamp) para evitar desbordes y cortes en bordes
          const leftPct = Math.max(3, Math.min(95, (h.x / stageW) * 100));
          const topPct = Math.max(8, Math.min(92, (h.y / stageH) * 100));
          return `
            <button class="slide-hotspot-pin"
                    style="left: ${leftPct}%; top: ${topPct}%;"
                    data-hid="${h.id}"
                    title="${esc(h.title)}">
              <span class="hotspot-pin-dot"></span>
              <span>${esc(h.title)}</span>
            </button>`;
        })
        .join("")}
    </div>
  `;
}

function attachHotspotsEvents(
  container: HTMLElement,
  hotspots: SlideHotspot[],
  actId: string
) {
  const layer = container.querySelector("#slide-labels-layer");
  if (!layer || hotspots.length === 0) return;

  const detailPanel = container.querySelector("#hotspot-detail-panel") as HTMLElement | null;
  const pins = container.querySelectorAll<HTMLElement>(".slide-hotspot-pin");

  pins.forEach((pin) => {
    pin.addEventListener("click", (e) => {
      e.stopPropagation();
      const hid = pin.dataset.hid;
      const h = hotspots.find((item) => item.id === hid);
      if (!h || !detailPanel) return;

      pins.forEach((p) => p.classList.remove("active"));
      pin.classList.add("active");

      // Reproducir audio inmediatamente si el punto interactivo posee sonido
      if (h.audio) {
        playAudioFile(h.audio, actId);
      }

      // Mostrar tarjeta explicativa en el panel inferior para no tapar la ilustración
      detailPanel.innerHTML = `
        <div class="hotspot-detail-card">
          <div class="hotspot-detail-header">
            <span class="hotspot-detail-badge">📍 Detalle del punto seleccionado</span>
            <button class="hotspot-detail-close" id="btn-close-hotspot" title="Cerrar detalle">✕</button>
          </div>
          <h4 class="hotspot-detail-title">${esc(h.title)}</h4>
          ${h.body ? `<p class="hotspot-detail-body">${esc(h.body)}</p>` : ""}
          ${h.audio ? `<button class="hotspot-audio-btn" id="btn-hotspot-audio" title="Escuchar audio">🔊 Escuchar audio explicativo</button>` : ""}
        </div>
      `;
      detailPanel.classList.remove("hidden");
      detailPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });

      document.getElementById("btn-close-hotspot")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        detailPanel.classList.add("hidden");
        pins.forEach((p) => p.classList.remove("active"));
      });

      if (h.audio) {
        document.getElementById("btn-hotspot-audio")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          playAudioFile(h.audio!, actId);
        });
      }
    });
  });

  const toggleBtn = container.querySelector(".ss-toggle-labels-btn");
  toggleBtn?.addEventListener("click", () => {
    layer.classList.toggle("hidden");
    const isHidden = layer.classList.contains("hidden");
    toggleBtn.textContent = isHidden ? `👁️ Mostrar puntos (${hotspots.length})` : `👁️ Ocultar puntos (${hotspots.length})`;
    if (isHidden && detailPanel) {
      detailPanel.classList.add("hidden");
      pins.forEach((p) => p.classList.remove("active"));
    }
  });
}

async function renderSlideShowOrVr(
  doc: Document,
  friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const iaiEl = doc.querySelector("iai");
  const stageW = parseInt(iaiEl?.getAttribute("width") || "574", 10) || 574;
  const stageH = parseInt(iaiEl?.getAttribute("height") || "411", 10) || 411;
  const actId = item.filename.replace(/\.[^/.]+$/, "").split("/").pop() || "";

  // Extraer todas las diapositivas
  const slideNodes = doc.querySelectorAll("slide");
  const slides: SlideInfo[] = [];

  slideNodes.forEach((sNode, idx) => {
    const imgNodes = Array.from(sNode.querySelectorAll("standardslide image, slide image"));
    const validImg = imgNodes.find((el) => el.parentElement?.tagName.toLowerCase() !== "caption");
    const image = validImg?.textContent?.trim() || "";

    // Dimensiones reales del lienzo original (<imagewidth>, <imageheight> o stagewidth/stageheight)
    const imageW = parseInt(sNode.querySelector("imagewidth")?.textContent || sNode.querySelector("standardslide")?.getAttribute("stagewidth") || "0", 10);
    const imageH = parseInt(sNode.querySelector("imageheight")?.textContent || sNode.querySelector("standardslide")?.getAttribute("stageheight") || "0", 10);
    const slideStageW = imageW > 0 ? imageW : stageW;
    const slideStageH = imageH > 0 ? imageH : stageH;

    // Detectar si la diapositiva tiene un SWF animado asociado
    let swfCandidate = "";
    for (const imgEl of sNode.querySelectorAll("image")) {
      const val = imgEl.textContent?.trim() || "";
      if (val.toLowerCase().endsWith(".swf")) {
        swfCandidate = val;
        break;
      }
    }
    if (!swfCandidate && idx === 0) {
      swfCandidate = `${actId}.swf`;
    }

    const rawTitle = sNode.querySelector("caption title")?.textContent || "";
    let cleanTitle = cleanHtmlTags(rawTitle);
    if (!cleanTitle || cleanTitle.toLowerCase() === "slide caption title") {
      cleanTitle = item.title && !item.title.includes("(") ? item.title : cleanFriendly(friendlyName);
    }

    const rawBody = sNode.querySelector("caption body")?.textContent || "";
    let cleanBody = cleanHtmlTags(rawBody);
    if (!cleanBody && item.caption) {
      cleanBody = item.caption;
    }

    const vrData = sNode.querySelector("vrdata scene");
    const isVr = !!vrData || sNode.querySelector("standardslide")?.getAttribute("vrslide") === "1";
    const fov = vrData?.getAttribute("fov") || "80";
    const slideAudio = sNode.querySelector("audiofile")?.textContent?.trim() ||
                       sNode.querySelector("sound")?.textContent?.trim() ||
                       "";

    // Extraer etiquetas interactivas (hotspots)
    const hotspots: SlideHotspot[] = [];
    sNode.querySelectorAll("labels label").forEach((lbl, lIdx) => {
      // Priorizar origin (el punto objetivo exacto en la ilustración) sobre pos (la caja de texto)
      const origEl = lbl.querySelector("origin");
      const origX = origEl?.querySelector("x")?.textContent || origEl?.getAttribute("x");
      const origY = origEl?.querySelector("y")?.textContent || origEl?.getAttribute("y");
      const posEl = lbl.querySelector("pos");
      const bgrctEl = lbl.querySelector("bgrct");
      const rawX = origX || posEl?.getAttribute("x") || bgrctEl?.getAttribute("x") || "0";
      const rawY = origY || posEl?.getAttribute("y") || bgrctEl?.getAttribute("y") || "0";
      const x = parseInt(rawX, 10);
      const y = parseInt(rawY, 10);

      const rawCapTitle = cleanHtmlTags(lbl.querySelector("caption title")?.textContent || "");
      const rawLabelText = cleanHtmlTags(lbl.querySelector("labeltext")?.textContent || "");
      const hBody = cleanHtmlTags(lbl.querySelector("caption body")?.textContent || "");
      const audio = lbl.querySelector("audiofile")?.textContent?.trim() || "";
      const img = lbl.querySelector("caption image")?.textContent?.trim() || "";

      // Filtrar títulos plantilla del editor original ("New Caption", "Slide caption title")
      let hTitle = rawCapTitle;
      const isPlaceholder = !hTitle || 
                            hTitle.toLowerCase() === "new caption" || 
                            hTitle.toLowerCase() === "slide caption title";
      if (isPlaceholder) {
        hTitle = rawLabelText;
      }

      // Descartar automáticamente hotspots sin contenido real o que siguen siendo placeholder
      const isStillPlaceholder = !hTitle || 
                                 hTitle.toLowerCase() === "new caption" || 
                                 hTitle.toLowerCase() === "slide caption title";
      if (isStillPlaceholder && !hBody) {
        return; // Hotspot descartado
      }

      // Si la acción es estática y no posee explicación ni audio, es solo una flecha o marca técnica
      const action = lbl.getAttribute("action") || "";
      if (action === "static" && !hBody && !audio) {
        return;
      }

      hotspots.push({
        id: lbl.getAttribute("labelid") || String(lIdx),
        title: hTitle || `Punto ${lIdx + 1}`,
        body: hBody,
        x: Math.max(0, Math.min(x, slideStageW)),
        y: Math.max(0, Math.min(y, slideStageH)),
        audio,
        image: img,
      });
    });

    slides.push({
      index: idx,
      title: cleanTitle,
      body: cleanBody,
      image,
      swfCandidate,
      stageW: slideStageW,
      stageH: slideStageH,
      isVr,
      fov,
      audio: slideAudio || undefined,
      hotspots,
    });
  });

  if (slides.length === 0) {
    slides.push({
      index: 0,
      title: item.title,
      body: item.caption || "",
      image: "",
      swfCandidate: `${actId}.swf`,
      stageW,
      stageH,
      isVr: false,
      hotspots: [],
    });
  }

  // CASO A & B: Diapositiva única (priorizar animación Flash .SWF real en Ruffle; fallback a imagen estática)
  if (slides.length === 1) {
    const slide = slides[0];
    const sW = slide.stageW;
    const sH = slide.stageH;

    let swfBytes: number[] | null = null;
    const candidate = slide.swfCandidate || (slide.image.toLowerCase().endsWith(".swf") ? slide.image : "");
    if (candidate) {
      try {
        swfBytes = await api.getMinigameBytes(candidate);
      } catch (_e) {
        try {
          swfBytes = await api.getMinigameBytes(`${actId}/${candidate}`);
        } catch (_) {
          swfBytes = null;
        }
      }
    }

    const isSwf = !!(swfBytes && swfBytes.length > 0 && isSwfMagicBytes(swfBytes));
    let detectedBlobUrl: string | null = null;
    if (swfBytes && swfBytes.length > 0 && !isSwf) {
      const mime = detectImageMime(swfBytes);
      if (mime) {
        const blob = new Blob([new Uint8Array(swfBytes)], { type: mime });
        detectedBlobUrl = URL.createObjectURL(blob);
      }
    }

    if (isSwf) {
      const badgeText = slide.isVr ? "🌐 Recorrido Panorámico 360° Encarta" : "🎨 Ilustración Interactiva Encarta";
      container.innerHTML = `
        <div class="mg-pano-layout">
          <div class="mg-pano-viewer-wrap panorama-stage" style="position:relative; width:100%; height:460px; min-height:460px; margin:0 auto;">
            <div class="ruffle-container panorama-stage" id="ruffle-pano-container" style="width:100%; height:100%; min-height:460px;"></div>
            <div class="mg-pano-overlay-badge">${badgeText}</div>
            ${renderHotspotsHtml(slide.hotspots, sW, sH)}
          </div>
          <div class="mg-pano-footer">
            <div class="mg-pano-footer-header">
              <h3 class="mg-pano-title">${esc(slide.title)}</h3>
              <div style="display:flex; gap:0.5rem; align-items:center;">
                ${
                  slide.audio
                    ? `<button class="ss-nav-btn ss-slide-audio-btn" id="pano-slide-audio">🔊 Escuchar narración</button>`
                    : ""
                }
                ${
                  slide.hotspots.length > 0
                    ? `<button class="ss-nav-btn ss-toggle-labels-btn" id="pano-toggle-labels">👁️ Ocultar puntos (${slide.hotspots.length})</button>`
                    : ""
                }
                <span class="mg-pano-file-tag">Animación: <code>${esc(candidate)}</code></span>
              </div>
            </div>
            ${slide.body ? `<p class="mg-pano-desc">${esc(slide.body)}</p>` : ""}
            <div class="hotspot-detail-panel hidden" id="hotspot-detail-panel"></div>
            ${
              slide.isVr
                ? `<div class="mg-pano-instructions">
                     <span>💡 <strong>Controles:</strong> Arrastra con el ratón dentro del marco para rotar la escena 360°. Haz clic en los puntos 📍 para descubrir detalles.</span>
                   </div>`
                : `<div class="mg-pano-instructions">
                     <span>💡 Haz clic en los puntos interactivos 📍 sobre la lámina para descubrir información detallada.</span>
                   </div>`
            }
          </div>
        </div>
      `;

      const ruffleBox = document.getElementById("ruffle-pano-container")!;
      const ruffleFactory = (window as any).RufflePlayer?.newest?.();
      if (ruffleBox && ruffleFactory) {
        const player = ruffleFactory.createPlayer();
        player.style.width = "100%";
        player.style.height = "100%";
        ruffleBox.appendChild(player);
        activePlayerInstance = player;

        await player.load({
          data: new Uint8Array(swfBytes!),
          base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
          autoplay: "on",
          backgroundColor: null,
          wmode: "transparent",
          letterbox: "on",
        });
      }

      if (slide.audio) {
        document.getElementById("pano-slide-audio")?.addEventListener("click", () => {
          playAudioFile(slide.audio!, actId);
        });
      }

      attachHotspotsEvents(container, slide.hotspots, actId);
      return;
    } else {
      // Fallback a imagen estática o miniatura del catálogo
      const imgUrl = detectedBlobUrl || `inti://localhost/minigames/${slide.image}`;
      const fallbackThumb = item.thumb_path ? assetUrl(item.thumb_path) : "";

      container.innerHTML = `
        <div class="mg-pano-layout">
          <div class="mg-pano-viewer-wrap panorama-stage" style="position:relative; width:100%; height:460px; min-height:460px; margin:0 auto;">
            <img src="${imgUrl}" alt="${esc(slide.title)}" class="mg-static-slide-img" style="width:100%; height:100%; object-fit:contain;" onerror="if (!this.dataset.retry1) { this.dataset.retry1='1'; this.src='inti://localhost/media/images/${esc(slide.image)}'; } else if (!this.dataset.retry2) { this.dataset.retry2='1'; this.src='inti://localhost/minigames/${esc(slide.image)}'; } else if (fallbackThumb) { this.src='${fallbackThumb}'; } else { this.style.display='none'; }" />
            <div class="mg-pano-overlay-badge">🎨 Ilustración Interactiva Encarta</div>
            ${renderHotspotsHtml(slide.hotspots, sW, sH)}
          </div>
          <div class="mg-pano-footer">
            <div class="mg-pano-footer-header">
              <h3 class="mg-pano-title">${esc(slide.title)}</h3>
              <div style="display:flex; gap:0.5rem; align-items:center;">
                ${
                  slide.audio
                    ? `<button class="ss-nav-btn ss-slide-audio-btn" id="pano-slide-audio">🔊 Escuchar narración</button>`
                    : ""
                }
                ${
                  slide.hotspots.length > 0
                    ? `<button class="ss-nav-btn ss-toggle-labels-btn" id="pano-toggle-labels">👁️ Ocultar puntos (${slide.hotspots.length})</button>`
                    : ""
                }
                <span class="mg-pano-file-tag">Imagen: <code>${esc(slide.image || item.filename)}</code></span>
              </div>
            </div>
            ${slide.body ? `<p class="mg-pano-desc">${esc(slide.body)}</p>` : ""}
            <div class="hotspot-detail-panel hidden" id="hotspot-detail-panel"></div>
          </div>
        </div>
      `;

      if (slide.audio) {
        document.getElementById("pano-slide-audio")?.addEventListener("click", () => {
          playAudioFile(slide.audio!, actId);
        });
      }

      attachHotspotsEvents(container, slide.hotspots, actId);
      return;
    }
  }

  // CASO C: Serie de Diapositivas Interactivas con Navegador
  let currentIdx = 0;

  async function renderSlide(idx: number) {
    const s = slides[idx];
    const sW = s.stageW;
    const sH = s.stageH;
    const thumbImg = item.thumb_path ? assetUrl(item.thumb_path) : "";
    const candidate = s.swfCandidate || (s.image.toLowerCase().endsWith(".swf") ? s.image : "");

    let swfBytes: number[] | null = null;
    if (candidate) {
      try {
        swfBytes = await api.getMinigameBytes(candidate);
      } catch (_) {
        try {
          swfBytes = await api.getMinigameBytes(`${actId}/${candidate}`);
        } catch (_) {
          swfBytes = null;
        }
      }
    }
    const isSwf = !!(swfBytes && swfBytes.length > 0 && isSwfMagicBytes(swfBytes));
    let slideBlobUrl: string | null = null;
    if (swfBytes && swfBytes.length > 0 && !isSwf) {
      const mime = detectImageMime(swfBytes);
      if (mime) {
        const blob = new Blob([new Uint8Array(swfBytes)], { type: mime });
        slideBlobUrl = URL.createObjectURL(blob);
      }
    }
    const hasSwf = isSwf;
    const hasStaticImg = isStaticImage(s.image) || !!slideBlobUrl;

    container.innerHTML = `
      <div class="slideshow-layout">
        <div class="slideshow-toolbar">
          <div class="slideshow-counter">
            Diapositiva <strong>${idx + 1}</strong> de ${slides.length}
          </div>
          <div class="slideshow-pills">
            ${slides
              .map(
                (_, i) => `
              <button class="slide-dot ${i === idx ? "active" : ""}" data-idx="${i}" title="Ir a diapositiva ${i + 1}">
                ${i + 1}
              </button>`
              )
              .join("")}
          </div>
          <div class="slideshow-nav-btns">
            ${
              s.audio
                ? `<button class="ss-nav-btn ss-slide-audio-btn" id="ss-slide-audio">🔊 Narración</button>`
                : ""
            }
            ${
              s.hotspots.length > 0
                ? `<button class="ss-nav-btn ss-toggle-labels-btn" id="ss-toggle-labels">👁️ Puntos (${s.hotspots.length})</button>`
                : ""
            }
            <button class="ss-nav-btn" id="ss-btn-prev" ${idx === 0 ? "disabled" : ""}>◀ Anterior</button>
            <button class="ss-nav-btn ss-nav-btn-next" id="ss-btn-next" ${idx === slides.length - 1 ? "disabled" : ""}>Siguiente ▶</button>
          </div>
        </div>

        <div class="slideshow-stage ${hasSwf ? "swf-stage-mode" : ""}">
          ${
            hasSwf
              ? `<div class="slideshow-swf-wrapper panorama-stage" style="position:relative; width:100%; height:460px; min-height:460px; margin:0 auto;">
                   <div class="ruffle-container panorama-stage" id="ruffle-slide-container" style="width: 100%; height: 100%; min-height: 460px;"></div>
                   ${renderHotspotsHtml(s.hotspots, sW, sH)}
                 </div>`
              : `
            <div class="slide-visual-card panorama-stage" style="position:relative; width:100%; height:460px; min-height:460px; margin:0 auto;">
              ${
                slideBlobUrl
                  ? `<img src="${slideBlobUrl}" alt="${esc(s.title)}" class="slide-visual-thumb" style="width:100%; height:100%; object-fit:contain;" />`
                  : hasStaticImg
                  ? `<img src="inti://localhost/minigames/${esc(s.image)}" alt="${esc(s.title)}" class="slide-visual-thumb" style="width:100%; height:100%; object-fit:contain;" onerror="if (!this.dataset.retry1) { this.dataset.retry1='1'; this.src='inti://localhost/media/images/${esc(s.image)}'; } else if (!this.dataset.retry2) { this.dataset.retry2='1'; this.src='inti://localhost/minigames/${esc(s.image)}'; } else if (thumbImg) { this.src='${thumbImg}'; } else { this.style.display='none'; }" />`
                  : thumbImg
                  ? `<img src="${thumbImg}" alt="${esc(s.title)}" class="slide-visual-thumb" style="width:100%; height:100%; object-fit:contain;" />`
                  : `<span class="slide-visual-icon">🪐</span>`
              }
              ${renderHotspotsHtml(s.hotspots, sW, sH)}
              <div class="slide-tag-row">
                <span class="slide-badge">Paso ${idx + 1}</span>
                ${s.image ? `<span class="slide-file-badge">${esc(s.image)}</span>` : ""}
              </div>
            </div>`
          }

          <div class="slide-content-card">
            <h3 class="slide-heading">${esc(s.title)}</h3>
            <div class="slide-narrative">
              <p>${esc(s.body || "Explora los detalles de esta sección interactiva de Encarta.")}</p>
            </div>
            <div class="hotspot-detail-panel hidden" id="hotspot-detail-panel"></div>
          </div>
        </div>
      </div>
    `;

    if (hasSwf) {
      if (activePlayerInstance) {
        try {
          activePlayerInstance.remove();
        } catch (_) {}
        activePlayerInstance = null;
      }
      const ruffleBox = document.getElementById("ruffle-slide-container");
      const ruffleFactory = (window as any).RufflePlayer?.newest?.();
      if (ruffleBox && ruffleFactory) {
        const player = ruffleFactory.createPlayer();
        player.style.width = "100%";
        player.style.height = "100%";
        ruffleBox.appendChild(player);
        activePlayerInstance = player;

        await player.load({
          data: new Uint8Array(swfBytes!),
          base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
          autoplay: "on",
          backgroundColor: null,
          wmode: "transparent",
          letterbox: "on",
        });
      }
    }

    if (s.audio) {
      document.getElementById("ss-slide-audio")?.addEventListener("click", () => {
        playAudioFile(s.audio!, actId);
      });
    }

    attachHotspotsEvents(container, s.hotspots, actId);

    document.getElementById("ss-btn-prev")?.addEventListener("click", () => {
      if (currentIdx > 0) {
        currentIdx--;
        renderSlide(currentIdx);
      }
    });

    document.getElementById("ss-btn-next")?.addEventListener("click", () => {
      if (currentIdx < slides.length - 1) {
        currentIdx++;
        renderSlide(currentIdx);
      }
    });

    container.querySelectorAll(".slide-dot").forEach((dot) => {
      dot.addEventListener("click", (e) => {
        const targetIdx = parseInt((e.currentTarget as HTMLElement).dataset.idx || "0", 10);
        currentIdx = targetIdx;
        renderSlide(currentIdx);
      });
    });
  }

  await renderSlide(0);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. MOTOR DRAG & DROP NATIVO (DragDrop)
// ─────────────────────────────────────────────────────────────────────────────

interface DDTarget {
  id: string;
  groupId?: string;
  img: string;
  label: string;
  solvedText: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isSolved: boolean;
}

interface DDToken {
  id: string;
  targetId: string;
  groupId?: string;
  label: string;
  img: string;
  audio?: string;
  isPlaced: boolean;
}

async function renderDragDropGame(
  doc: Document,
  friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const actId = item.filename.replace(/\.[^/.]+$/, "").split("/").pop() || "";
  const stageImg = doc.querySelector("standardslide image")?.textContent?.trim() || "";
  const iaiEl = doc.querySelector("iai");
  const iaiGameEl = doc.querySelector("iaigame");
  const stageWidth = parseInt(iaiGameEl?.getAttribute("stagewidth") || iaiEl?.getAttribute("width") || "538", 10) || 538;
  const stageHeight = parseInt(iaiGameEl?.getAttribute("stageheight") || iaiEl?.getAttribute("height") || "230", 10) || 230;

  const topTextEl = doc.querySelector("toptext text") || doc.querySelector("standardslide caption body");
  const rawInstruction = topTextEl?.textContent || "Arrastra o selecciona cada ficha y colócala en su casilla correcta sobre el tablero.";
  const instruction = cleanHtmlTags(rawInstruction);

  const title = item.title && !item.title.includes("(") ? item.title : cleanFriendly(friendlyName);
  const rewardText = cleanHtmlTags(doc.querySelector("rewards reward text")?.textContent || "¡Enhorabuena, excelente puntuación!");

  function cleanTokenLabel(imgName: string, toolText: string, idx: number): string {
    const trimmed = toolText ? cleanHtmlTags(toolText).trim() : "";
    if (trimmed && !trimmed.toLowerCase().includes("elemento") && trimmed.length < 60) {
      if (trimmed.includes(",")) {
        const parts = trimmed.split(",");
        if (parts[0].trim().length > 1) {
          return parts[0].trim();
        }
      }
      return trimmed;
    }
    let clean = imgName.replace(/\.(swf|jpg|jpeg|png|webp|gif|bmp)$/i, "").trim();
    clean = clean.replace(/^[0-9a-fA-F]{8}_/i, "");
    clean = clean.replace(/^\d+[\s_-]+/i, "");
    clean = clean.replace(/_/g, " ").trim();
    if (clean.length > 0 && !/^\d+$/.test(clean)) {
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    }
    return `Ficha ${idx + 1}`;
  }

  // Pre-calcular clusters de hotareas para actividades de clasificación por grupo/categoría
  interface ItemBBox {
    itemId: string;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    area: number;
    explicitGroup?: string;
  }
  const itemBBoxes: ItemBBox[] = [];

  const itemNodes = doc.querySelectorAll("items item");
  itemNodes.forEach((it, idx) => {
    const itemId = it.getAttribute("id") || String(idx);
    const explicitGroup =
      it.getAttribute("category") ||
      it.getAttribute("group") ||
      it.getAttribute("zone") ||
      it.getAttribute("bucket") ||
      undefined;

    const hotPoints = it.querySelectorAll("hotarea point");
    if (hotPoints.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      hotPoints.forEach((p) => {
        const px = parseInt(p.querySelector("x")?.textContent || "0", 10);
        const py = parseInt(p.querySelector("y")?.textContent || "0", 10);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      });
      if (minX !== Infinity && maxX > minX) {
        const area = (maxX - minX) * (maxY - minY);
        itemBBoxes.push({
          itemId,
          minX,
          minY,
          maxX,
          maxY,
          area,
          explicitGroup,
        });
      }
    } else if (explicitGroup) {
      itemBBoxes.push({
        itemId,
        minX: 0,
        minY: 0,
        maxX: 0,
        maxY: 0,
        area: 0,
        explicitGroup,
      });
    }
  });

  function calculateBBoxIoU(b1: ItemBBox, b2: ItemBBox): number {
    const ix1 = Math.max(b1.minX, b2.minX);
    const iy1 = Math.max(b1.minY, b2.minY);
    const ix2 = Math.min(b1.maxX, b2.maxX);
    const iy2 = Math.min(b1.maxY, b2.maxY);
    if (ix2 <= ix1 || iy2 <= iy1) return 0;
    const inter = (ix2 - ix1) * (iy2 - iy1);
    const union = b1.area + b2.area - inter;
    return union > 0 ? inter / union : 0;
  }

  const itemGroupMap = new Map<string, string>();
  const clusters: ItemBBox[][] = [];

  itemBBoxes.forEach((bbox) => {
    let foundCluster = clusters.find((cluster) =>
      cluster.some((other) => {
        if (bbox.explicitGroup && other.explicitGroup) {
          return bbox.explicitGroup === other.explicitGroup;
        }
        // Solo agrupar si son zonas grandes (corrales de clasificación > 15000px²) con solapamiento casi total (IoU >= 0.75)
        if (bbox.area >= 15000 && other.area >= 15000) {
          return calculateBBoxIoU(bbox, other) >= 0.75;
        }
        return false;
      })
    );
    if (!foundCluster) {
      foundCluster = [];
      clusters.push(foundCluster);
    }
    foundCluster.push(bbox);
  });

  clusters.forEach((cluster, clusterIdx) => {
    if (cluster.length > 1) {
      const gId = cluster[0].explicitGroup || `group_${clusterIdx}`;
      cluster.forEach((b) => itemGroupMap.set(b.itemId, gId));
    }
  });

  const targets: DDTarget[] = [];
  const tokens: DDToken[] = [];

  itemNodes.forEach((it, idx) => {
    const itemId = it.getAttribute("id") || String(idx);
    const groupId = itemGroupMap.get(itemId);
    const imgEl = it.querySelector("image");
    const imgName = imgEl?.textContent?.trim() || "";
    const tooltext = cleanHtmlTags(it.querySelector("tooltext")?.textContent || "");
    const solvedtooltext = cleanHtmlTags(it.querySelector("solvedtooltext")?.textContent || "");
    // Usar exclusivamente el nombre corto (tooltext o imgName limpio); nunca solvedtooltext
    const label = cleanTokenLabel(imgName, tooltext, idx);

    let ox = parseInt(imgEl?.getAttribute("onstagex") || "0", 10);
    let oy = parseInt(imgEl?.getAttribute("onstagey") || "0", 10);
    let ow = parseInt(imgEl?.getAttribute("onstagewidth") || "36", 10);
    let oh = parseInt(imgEl?.getAttribute("onstageheight") || "25", 10);

    const hotPoints = it.querySelectorAll("hotarea point");
    if (hotPoints.length > 0 && (ox === 0 && oy === 0)) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      hotPoints.forEach((p) => {
        const px = parseInt(p.querySelector("x")?.textContent || "0", 10);
        const py = parseInt(p.querySelector("y")?.textContent || "0", 10);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      });
      if (minX !== Infinity && maxX > minX) {
        ox = minX;
        oy = minY;
        ow = Math.max(maxX - minX, 24);
        oh = Math.max(maxY - minY, 20);
      }
    }

    const isTarget = ox > 0 || oy > 0 || hotPoints.length > 0;
    if (isTarget) {
      targets.push({
        id: itemId,
        groupId,
        img: imgName,
        label,
        solvedText: solvedtooltext || `¡Correcto! ${label} colocado en su posición.`,
        x: ox,
        y: oy,
        w: ow,
        h: oh,
        isSolved: false,
      });
    }

    const itemAudio = cleanHtmlTags(
      it.querySelector("audiofile")?.textContent ||
      it.querySelector("sound")?.textContent ||
      it.querySelector("audio")?.textContent ||
      ""
    );

    if (label || imgName) {
      tokens.push({
        id: `token_${idx}`,
        targetId: isTarget ? itemId : "",
        groupId,
        label,
        img: imgName,
        audio: itemAudio || undefined,
        isPlaced: false,
      });
    }
  });

  // Intentar cargar bytes del fondo/tablero SWF
  let stageBytes: number[] | null = null;
  if (stageImg.toLowerCase().endsWith(".swf")) {
    try {
      stageBytes = await api.getMinigameBytes(stageImg);
    } catch (_) {
      try {
        stageBytes = await api.getMinigameBytes(`${actId}/${stageImg}`);
      } catch (_) {
        stageBytes = null;
      }
    }
  }

  // Barajar fichas para la bandeja
  const shuffledTokens = [...tokens].sort(() => Math.random() - 0.5);

  container.innerHTML = `
    <div class="dd-game-container">
      <div class="dd-header-bar">
        <div class="dd-title-info">
          <span class="dd-title-icon">🧩</span>
          <div>
            <h3 class="dd-title">${esc(title)}</h3>
            <p class="dd-instruction">${esc(instruction)}</p>
          </div>
        </div>
        <div class="dd-score-board">
          <div class="dd-stat">
            <span class="dd-stat-label">Aciertos</span>
            <span class="dd-stat-val dd-stat-matches" id="dd-score-matches">0 / ${targets.length}</span>
          </div>
          <div class="dd-stat">
            <span class="dd-stat-label">Intentos</span>
            <span class="dd-stat-val" id="dd-score-tries">0</span>
          </div>
          <button class="dd-reset-btn" id="dd-btn-reset" title="Reiniciar actividad">🔄</button>
        </div>
      </div>

      <div class="dd-stage-wrapper">
        <div class="dd-stage-board" style="aspect-ratio: ${stageWidth} / ${stageHeight}; max-width: ${stageWidth}px;">
          <div class="dd-stage-bg" id="dd-stage-bg">
            ${
              !stageBytes
                ? `<div class="dd-stage-fallback-grid">
                     <span class="dd-fallback-icon">📐</span>
                     <p>Tablero Interactivo de Operaciones</p>
                   </div>`
                : ""
            }
          </div>
          <div class="dd-stage-targets-layer" id="dd-targets-layer">
            ${targets
              .map(
                (t) => `
              <div class="dd-target-slot"
                   id="target-${t.id}"
                   data-target-id="${t.id}"
                   data-expected-label="${esc(t.label)}"
                   style="left: ${(t.x / stageWidth) * 100}%; top: ${(t.y / stageHeight) * 100}%; width: ${(t.w / stageWidth) * 100}%; height: ${(t.h / stageHeight) * 100}%;"
                   title="Casilla para colocar la ficha correcta">
                <span class="dd-slot-placeholder">?</span>
                <span class="dd-slot-label hidden"></span>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="dd-tray-section">
        <div class="dd-tray-header">
          <span class="dd-tray-title">🏷️ Fichas para colocar (haz clic en una ficha y luego en su casilla):</span>
          <span class="dd-tray-hint" id="dd-tray-feedback">Selecciona una ficha para empezar...</span>
        </div>
        <div class="dd-tray-items" id="dd-tray-items">
          ${shuffledTokens
            .map(
              (t) => `
            <button class="dd-token-btn"
                    id="${t.id}"
                    data-token-id="${t.id}"
                    data-target-id="${t.targetId}"
                    data-label="${esc(t.label)}"
                    draggable="true">
              ${
                t.img && isStaticImage(t.img)
                  ? `<img src="inti://localhost/minigames/${encodeURIComponent(actId)}/${esc(t.img)}" alt="" class="dd-token-thumb" onerror="if (!this.dataset.retry1) { this.dataset.retry1='1'; this.src='inti://localhost/media/images/${esc(t.img)}'; } else if (!this.dataset.retry2) { this.dataset.retry2='1'; this.src='inti://localhost/minigames/${esc(t.img)}'; } else { this.style.display='none'; }" />`
                  : t.img && t.img.toLowerCase().endsWith(".swf")
                  ? `<div class="dd-token-swf-preview" data-swf="${esc(t.img)}" title="${esc(t.label)}"></div>`
                  : ""
              }
              <span class="dd-token-text">${t.audio ? '<span class="dd-token-audio-icon">🔊</span> ' : ""}${esc(t.label)}</span>
            </button>`
            )
            .join("")}
        </div>
      </div>

      <div class="match-celebration hidden" id="dd-celebration">
        <div class="match-celeb-content">
          <span class="celeb-icon">🏆</span>
          <h3>${esc(rewardText)}</h3>
          <p>Has resuelto correctamente todas las casillas del tablero interactivo.</p>
          <button class="mg-play-again-btn" id="dd-btn-replay">Volver a jugar</button>
        </div>
      </div>
    </div>
  `;

  const ruffleFactory = (window as any).RufflePlayer?.newest?.();

  if (stageBytes && stageBytes.length > 0) {
    const bgBox = document.getElementById("dd-stage-bg");
    if (bgBox && ruffleFactory) {
      if (activePlayerInstance) {
        try {
          activePlayerInstance.remove();
        } catch (_) {}
        activePlayerInstance = null;
      }
      const player = ruffleFactory.createPlayer();
      player.style.width = "100%";
      player.style.height = "100%";
      bgBox.appendChild(player);
      activePlayerInstance = player;

      await player.load({
        data: new Uint8Array(stageBytes),
        base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
        autoplay: "on",
        backgroundColor: "#263238",
        letterbox: "on",
      });
    }
  }

  // Previsualizaciones vectoriales de fichas SWF si existen
  if (ruffleFactory) {
    const swfPreviews = container.querySelectorAll<HTMLElement>(".dd-token-swf-preview");
    swfPreviews.forEach(async (preview) => {
      const swfFile = preview.dataset.swf;
      if (!swfFile) return;
      try {
        let bytes: number[] | null = null;
        try {
          bytes = await api.getMinigameBytes(`${actId}/${swfFile}`);
        } catch (_) {
          try {
            bytes = await api.getMinigameBytes(swfFile);
          } catch (_) {
            bytes = null;
          }
        }
        if (bytes && bytes.length > 0) {
          const miniPlayer = ruffleFactory.createPlayer();
          miniPlayer.style.width = "100%";
          miniPlayer.style.height = "100%";
          miniPlayer.style.pointerEvents = "none";
          preview.appendChild(miniPlayer);
          await miniPlayer.load({
            data: new Uint8Array(bytes),
            base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
            autoplay: "on",
            backgroundColor: null,
            letterbox: "off",
          });
          const parentBtn = preview.closest(".dd-token-btn");
          const textEl = parentBtn?.querySelector(".dd-token-text") as HTMLElement | null;
          if (textEl && (textEl.textContent?.startsWith("Ficha ") || /^\d+$/.test(textEl.textContent || ""))) {
            textEl.style.display = "none";
          }
        }
      } catch (err) {
        console.warn("No se pudo previsualizar token SWF:", swfFile, err);
      }
    });
  }

  // Interacción de juego (Clic y Arrastre)
  let selectedTokenData: DDToken | null = null;
  let matches = 0;
  let tries = 0;

  const matchesEl = document.getElementById("dd-score-matches");
  const triesEl = document.getElementById("dd-score-tries");
  const feedbackEl = document.getElementById("dd-tray-feedback");
  const celebEl = document.getElementById("dd-celebration");

  const tokenBtns = container.querySelectorAll<HTMLButtonElement>(".dd-token-btn");
  const targetSlots = container.querySelectorAll<HTMLElement>(".dd-target-slot");

  tokenBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.classList.contains("placed")) return;
      tokenBtns.forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");

      const tokenId = btn.dataset.tokenId;
      selectedTokenData = shuffledTokens.find((t) => t.id === tokenId) || null;
      if (selectedTokenData?.audio) {
        playAudioFile(selectedTokenData.audio, actId);
      }
      if (selectedTokenData && feedbackEl) {
        feedbackEl.textContent = `Ficha seleccionada: "${selectedTokenData.label}". Ahora haz clic en su casilla del tablero.`;
      }
    });

    btn.addEventListener("dragstart", (e) => {
      const tokenId = btn.dataset.tokenId;
      selectedTokenData = shuffledTokens.find((t) => t.id === tokenId) || null;
      e.dataTransfer?.setData("text/plain", tokenId || "");
    });
  });

  const checkPlacement = (slot: HTMLElement) => {
    if (!selectedTokenData) {
      if (feedbackEl) feedbackEl.textContent = "¡Selecciona primero una ficha de la bandeja inferior!";
      return;
    }
    const targetId = slot.dataset.targetId;
    const initialTargetData = targets.find((t) => t.id === targetId);
    if (!initialTargetData) return;

    // Si la casilla ya está resuelta pero pertenece a un grupo/categoría, redirigir a la siguiente casilla libre del grupo
    let activeTarget = initialTargetData;
    if (activeTarget.isSolved && activeTarget.groupId) {
      const nextUnsolved = targets.find((t) => t.groupId === activeTarget.groupId && !t.isSolved);
      if (nextUnsolved) {
        activeTarget = nextUnsolved;
      }
    }
    if (activeTarget.isSolved) return;

    tries++;
    if (triesEl) triesEl.textContent = String(tries);

    // Validación: 1 a 1 estricta en diagramas/anatomía/mapas; o coincidencia de grupo en clasificación con categorías explícitas
    const isMatch =
      selectedTokenData.targetId === activeTarget.id ||
      selectedTokenData.label.trim().toLowerCase() === activeTarget.label.trim().toLowerCase() ||
      (Boolean(selectedTokenData.groupId) && Boolean(activeTarget.groupId) && selectedTokenData.groupId === activeTarget.groupId);

    if (isMatch) {
      playChime(true);
      if (selectedTokenData.audio) {
        playAudioFile(selectedTokenData.audio, actId);
      }
      matches++;
      activeTarget.isSolved = true;
      if (matchesEl) matchesEl.textContent = `${matches} / ${targets.length}`;

      const targetSlotEl = document.getElementById(`target-${activeTarget.id}`) || slot;
      targetSlotEl.classList.add("solved");
      const placeholder = targetSlotEl.querySelector(".dd-slot-placeholder");
      if (placeholder) placeholder.remove();

      const labelEl = targetSlotEl.querySelector(".dd-slot-label") as HTMLElement;
      if (labelEl) {
        labelEl.textContent = selectedTokenData.label;
        labelEl.classList.remove("hidden");
      }

      if (selectedTokenData.img && isStaticImage(selectedTokenData.img)) {
        const img = document.createElement("img");
        img.className = "dd-slot-placed-thumb";
        img.src = `inti://localhost/minigames/${encodeURIComponent(actId)}/${selectedTokenData.img}`;
        img.onerror = () => {
          if (!img.dataset.retry1) {
            img.dataset.retry1 = "1";
            img.src = `inti://localhost/media/images/${selectedTokenData!.img}`;
          } else if (!img.dataset.retry2) {
            img.dataset.retry2 = "1";
            img.src = `inti://localhost/minigames/${selectedTokenData!.img}`;
          } else {
            img.style.display = "none";
          }
        };
        targetSlotEl.appendChild(img);
      } else if (selectedTokenData.img && selectedTokenData.img.toLowerCase().endsWith(".swf")) {
        const placedSwfWrap = document.createElement("div");
        placedSwfWrap.className = "dd-slot-placed-swf";
        targetSlotEl.appendChild(placedSwfWrap);
        if (ruffleFactory) {
          const currentImg = selectedTokenData.img;
          (async () => {
            try {
              let bytes: number[] | null = null;
              try {
                bytes = await api.getMinigameBytes(`${actId}/${currentImg}`);
              } catch (_) {
                bytes = await api.getMinigameBytes(currentImg);
              }
              if (bytes && bytes.length > 0) {
                const slotPlayer = ruffleFactory.createPlayer();
                slotPlayer.style.width = "100%";
                slotPlayer.style.height = "100%";
                slotPlayer.style.pointerEvents = "none";
                placedSwfWrap.appendChild(slotPlayer);
                await slotPlayer.load({
                  data: new Uint8Array(bytes),
                  base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
                  autoplay: "on",
                  backgroundColor: null,
                  letterbox: "off",
                });
                if (labelEl && (labelEl.textContent?.startsWith("Ficha ") || /^\d+$/.test(labelEl.textContent || ""))) {
                  labelEl.style.display = "none";
                }
              }
            } catch (err) {
              console.warn("Error rendering placed SWF in slot:", err);
            }
          })();
        }
      }

      const placedBtn = document.getElementById(selectedTokenData.id);
      if (placedBtn) {
        placedBtn.classList.remove("selected");
        placedBtn.classList.add("placed");
        placedBtn.setAttribute("disabled", "true");
      }

      if (feedbackEl) {
        feedbackEl.textContent = `¡Correcto! ${activeTarget.solvedText}`;
      }

      selectedTokenData = null;

      if (matches >= targets.length) {
        setTimeout(() => celebEl?.classList.remove("hidden"), 500);
      }
    } else {
      playChime(false);
      slot.classList.add("shake");
      setTimeout(() => slot.classList.remove("shake"), 450);
      if (feedbackEl) {
        feedbackEl.textContent = `La ficha "${selectedTokenData.label}" no corresponde a esta casilla. ¡Prueba en otra!`;
      }
    }
  };

  targetSlots.forEach((slot) => {
    slot.addEventListener("click", () => checkPlacement(slot));

    slot.addEventListener("dragover", (e) => {
      e.preventDefault();
      slot.classList.add("highlight");
    });

    slot.addEventListener("dragleave", () => {
      slot.classList.remove("highlight");
    });

    slot.addEventListener("drop", (e) => {
      e.preventDefault();
      slot.classList.remove("highlight");
      checkPlacement(slot);
    });
  });

  document.getElementById("dd-btn-reset")?.addEventListener("click", () => {
    renderDragDropGame(doc, friendlyName, container, item);
  });
  document.getElementById("dd-btn-replay")?.addEventListener("click", () => {
    renderDragDropGame(doc, friendlyName, container, item);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. MOTOR BOARD GAME ACTIVITY (BGAControl) — JUEGO DE TABLERO CON DADO
// ─────────────────────────────────────────────────────────────────────────────

interface BoardQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

function renderBoardGame(
  doc: Document,
  friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const actId = item.filename.replace(/\.[^/.]+$/, "").split("/").pop() || "";
  const title = item.title && !item.title.includes("(") ? item.title : cleanFriendly(friendlyName);
  const questionsDB: BoardQuestion[] = getThemeQuestions(title, friendlyName);

  // Extraer paradas / destinos reales de <dialogs><dialog>
  const dialogStops: { id: string; title: string; body: string; image: string }[] = [];
  doc.querySelectorAll("dialogs dialog").forEach((d) => {
    const rawTitle = d.querySelector("title")?.textContent || d.getAttribute("fname") || "";
    const rawBody = d.querySelector("body")?.textContent || "";
    const image =
      d.querySelector("imagefile")?.textContent?.trim() ||
      d.querySelector("image")?.textContent?.trim() ||
      d.querySelector("bgimage")?.textContent?.trim() ||
      "";
    const cleanT = cleanHtmlTags(rawTitle);
    const cleanB = cleanHtmlTags(rawBody);
    if (cleanT) {
      dialogStops.push({ id: d.getAttribute("id") || "", title: cleanT, body: cleanB, image });
    }
  });

  const totalSpaces = 16;
  let playerPosition = 1;
  let stars = 0;
  let isRolling = false;

  const spaceConfigs = Array.from({ length: totalSpaces }).map((_, i) => {
    const num = i + 1;
    let label = `${num}`;
    let typeClass = "normal";
    let icon = "⚪";
    let stopData: { title: string; body: string; image: string } | null = null;

    if (num === 1) {
      label = "Salida";
      typeClass = "start";
      icon = "🏁";
    } else if (num === totalSpaces) {
      label = "Meta";
      typeClass = "finish";
      icon = "🏆";
    } else if (num % 5 === 0) {
      label = "Bonus";
      typeClass = "bonus";
      icon = "⭐";
    } else if (dialogStops.length > 0) {
      const stopIdx = (num - 2) % dialogStops.length;
      stopData = dialogStops[stopIdx];
      label = stopData.title;
      typeClass = "trivia";
      icon = "🗺️";
    } else if (num % 3 === 0) {
      label = "Reto";
      typeClass = "trivia";
      icon = "❓";
    }

    return { num, label, typeClass, icon, stopData };
  });

  container.innerHTML = `
    <div class="bga-layout">
      <div class="bga-header-bar">
        <div class="bga-title-info">
          <span class="bga-title-icon">🎲</span>
          <div>
            <h3 class="bga-title">${esc(title)}</h3>
            <span class="bga-subtitle">Juego de tablero educativo Encarta</span>
          </div>
        </div>
        <div class="bga-stats-cluster">
          <span class="bga-stat-badge">⭐ Estrellas: <strong id="bga-stars">0</strong></span>
          <span class="bga-stat-badge">📍 Casilla: <strong id="bga-pos">1</strong> / ${totalSpaces}</span>
        </div>
      </div>

      <div class="bga-board-canvas" id="bga-board-canvas">
        <div class="bga-track-grid" id="bga-track-grid">
          ${spaceConfigs
            .map(
              (sc) => `
            <div class="bga-space bga-space-${sc.typeClass} ${sc.num === 1 ? "has-player" : ""}" data-space="${sc.num}" id="space-${sc.num}" title="${esc(sc.label)}">
              ${
                sc.stopData?.image
                  ? `<img src="inti://localhost/minigames/${encodeURIComponent(actId)}/${esc(sc.stopData.image)}"
                          alt=""
                          class="bga-space-thumb"
                          onerror="if (!this.dataset.retry1) { this.dataset.retry1='1'; this.src='inti://localhost/media/images/${esc(sc.stopData.image)}'; } else if (!this.dataset.retry2) { this.dataset.retry2='1'; this.src='inti://localhost/minigames/${esc(sc.stopData.image)}'; } else { this.style.display='none'; }" />`
                  : `<span class="bga-space-icon">${sc.icon}</span>`
              }
              <span class="bga-space-label">${esc(sc.label)}</span>
              ${sc.num === 1 ? `<div class="bga-player-token" id="bga-player-token">🐱</div>` : ""}
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="bga-action-console">
        <div class="bga-dice-station">
          <div class="bga-dice-cube" id="bga-dice-display">🎲</div>
          <button class="bga-btn-roll" id="bga-btn-roll">Tirar el Dado</button>
        </div>
        <div class="bga-event-log" id="bga-event-log">
          <p>¡Bienvenido al juego de tablero! Presiona <strong>"Tirar el Dado"</strong> para avanzar por las casillas.</p>
        </div>
      </div>

      <!-- MODAL DE PREGUNTA / RETO EN CASILLA -->
      <div class="bga-quiz-modal hidden" id="bga-quiz-modal">
        <div class="bga-quiz-card">
          <div class="bga-quiz-badge" id="bga-quiz-badge">❓ Reto de Trivia</div>
          <h4 class="bga-quiz-question" id="bga-q-text">Pregunta</h4>
          <div class="bga-quiz-options" id="bga-q-options"></div>
        </div>
      </div>

      <!-- CELEBRACIÓN FINAL -->
      <div class="match-celebration hidden" id="bga-celebration">
        <div class="match-celeb-content">
          <span class="celeb-icon">🏆</span>
          <h3>¡Felicidades, llegaste a la Meta!</h3>
          <p>Has completado el recorrido por el tablero ganando <strong id="bga-final-stars">0</strong> estrellas.</p>
          <button class="mg-play-again-btn" id="bga-btn-replay">Jugar otra partida</button>
        </div>
      </div>
    </div>
  `;

  const rollBtn = document.getElementById("bga-btn-roll") as HTMLButtonElement | null;
  const diceDisplay = document.getElementById("bga-dice-display");
  const logEl = document.getElementById("bga-event-log");
  const posEl = document.getElementById("bga-pos");
  const starsEl = document.getElementById("bga-stars");
  const quizModal = document.getElementById("bga-quiz-modal");
  const quizBadge = document.getElementById("bga-quiz-badge");
  const qText = document.getElementById("bga-q-text");
  const qOptions = document.getElementById("bga-q-options");
  const celebEl = document.getElementById("bga-celebration");

  const diceFaces = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

  rollBtn?.addEventListener("click", () => {
    if (isRolling) return;
    isRolling = true;
    if (rollBtn) rollBtn.disabled = true;

    playDiceSound();

    let rollTicks = 0;
    const interval = setInterval(() => {
      const tempVal = Math.floor(Math.random() * 6);
      if (diceDisplay) diceDisplay.textContent = diceFaces[tempVal];
      rollTicks++;
      if (rollTicks > 8) {
        clearInterval(interval);
        const rollResult = Math.floor(Math.random() * 4) + 1;
        if (diceDisplay) diceDisplay.textContent = diceFaces[rollResult - 1];
        advancePlayer(rollResult);
      }
    }, 80);
  });

  function advancePlayer(steps: number) {
    const prevPos = playerPosition;
    playerPosition = Math.min(playerPosition + steps, totalSpaces);

    if (posEl) posEl.textContent = String(playerPosition);
    if (logEl) {
      logEl.innerHTML = `<p>🎲 Sacaste un <strong>${steps}</strong>. Avanzas de la casilla ${prevPos} a la <strong>${playerPosition}</strong>.</p>`;
    }

    document.getElementById("bga-player-token")?.remove();
    const newSpace = document.getElementById(`space-${playerPosition}`);
    if (newSpace) {
      const token = document.createElement("div");
      token.className = "bga-player-token jump-anim";
      token.id = "bga-player-token";
      token.textContent = "🐱";
      newSpace.appendChild(token);
    }

    setTimeout(() => {
      handleSpaceLanding(playerPosition);
    }, 600);
  }

  function handleSpaceLanding(pos: number) {
    if (pos === totalSpaces) {
      playChime(true);
      if (document.getElementById("bga-final-stars")) {
        document.getElementById("bga-final-stars")!.textContent = String(stars);
      }
      celebEl?.classList.remove("hidden");
      return;
    }

    const currentConf = spaceConfigs.find((s) => s.num === pos);

    // Si tiene parada temática con texto educativo real del XML
    if (currentConf?.stopData) {
      stars += 1;
      if (starsEl) starsEl.textContent = String(stars);
      playChime(true);
      showDestinationModal(currentConf.stopData);
      return;
    }

    if (pos % 5 === 0) {
      stars += 2;
      if (starsEl) starsEl.textContent = String(stars);
      playChime(true);
      if (logEl) {
        logEl.innerHTML += `<p class="bga-log-success">⭐ ¡Casilla de bonificación! Ganas <strong>+2 estrellas</strong>.</p>`;
      }
      isRolling = false;
      if (rollBtn) rollBtn.disabled = false;
      return;
    }

    const q = questionsDB[Math.floor(Math.random() * questionsDB.length)];
    showQuestionModal(q);
  }

  function showDestinationModal(stop: { title: string; body: string; image: string }) {
    if (!quizModal || !qText || !qOptions || !quizBadge) return;
    quizBadge.textContent = "🗺️ Descubrimiento Cultural";
    qText.textContent = stop.title;
    const destImgHtml = stop.image
      ? `<div style="text-align:center; margin-bottom:0.75rem;">
           <img src="inti://localhost/minigames/${encodeURIComponent(actId)}/${esc(stop.image)}"
                alt=""
                style="max-width:100%; max-height:160px; object-fit:contain; border-radius:8px;"
                onerror="this.onerror=null; this.src='inti://localhost/minigames/${esc(stop.image)}'; this.style.display='none';" />
         </div>`
      : "";
    qOptions.innerHTML = `
      ${destImgHtml}
      <p style="font-size: 0.95rem; line-height: 1.55; color: #37474f;">${esc(stop.body)}</p>
      <button class="bga-quiz-opt-btn correct" id="btn-dest-continue">¡Entendido! Continuar (+1 ⭐)</button>
    `;
    quizModal.classList.remove("hidden");

    document.getElementById("btn-dest-continue")?.addEventListener("click", () => {
      quizModal.classList.add("hidden");
      isRolling = false;
      if (rollBtn) rollBtn.disabled = false;
    });
  }

  function showQuestionModal(q: BoardQuestion) {
    if (!quizModal || !qText || !qOptions || !quizBadge) return;
    quizBadge.textContent = "❓ Reto de Trivia";
    qText.textContent = q.question;
    qOptions.innerHTML = "";

    q.options.forEach((opt, optIdx) => {
      const btn = document.createElement("button");
      btn.className = "bga-quiz-opt-btn";
      btn.textContent = opt;
      btn.addEventListener("click", () => {
        if (optIdx === q.correct) {
          playChime(true);
          btn.classList.add("correct");
          stars += 1;
          if (starsEl) starsEl.textContent = String(stars);
          if (logEl) {
            logEl.innerHTML += `<p class="bga-log-success">¡Correcto! ${esc(q.explanation)}</p>`;
          }
        } else {
          playChime(false);
          btn.classList.add("wrong");
          if (logEl) {
            logEl.innerHTML += `<p class="bga-log-error">No fue correcto. La respuesta era: <strong>${esc(q.options[q.correct])}</strong>.</p>`;
          }
        }

        setTimeout(() => {
          quizModal.classList.add("hidden");
          isRolling = false;
          if (rollBtn) rollBtn.disabled = false;
        }, 1200);
      });
      qOptions.appendChild(btn);
    });

    quizModal.classList.remove("hidden");
  }

  document.getElementById("bga-btn-replay")?.addEventListener("click", () => {
    renderBoardGame(doc, friendlyName, container, item);
  });
}

function getThemeQuestions(title: string, friendly: string): BoardQuestion[] {
  const t = `${title} ${friendly}`.toLowerCase();

  if (t.includes("animal") || t.includes("zoo")) {
    return [
      { question: "¿Cuál es el mamífero terrestre más veloz del planeta?", options: ["El león", "El guepardo o chita", "La cebra"], correct: 1, explanation: "El guepardo alcanza más de 100 km/h en persecución." },
      { question: "¿Cómo regulan su temperatura corporal los perros al tener calor?", options: ["Sudando por todo el pelaje", "Jadeando con la lengua", "Bebiendo agua salada"], correct: 1, explanation: "Los perros no sudan por la piel, jadean para enfriarse." },
      { question: "¿A qué clase pertenecen los animales con plumas y pico?", options: ["Aves", "Mamíferos", "Reptiles"], correct: 0, explanation: "Las plumas son la característica única de las aves." },
      { question: "¿Qué comen principalmente los animales herbívoros?", options: ["Carne de otros animales", "Plantas, hierbas y hojas", "Peces"], correct: 1, explanation: "Los herbívoros se alimentan exclusivamente de vegetales." },
    ];
  }

  if (t.includes("cuerpo") || t.includes("human")) {
    return [
      { question: "¿Cuál es el órgano que bombea la sangre por todo nuestro cuerpo?", options: ["Los pulmones", "El corazón", "El estómago"], correct: 1, explanation: "El corazón late sin detenerse impulsando la sangre." },
      { question: "¿Cuántos huesos tiene aproximadamente el esqueleto humano adulto?", options: ["54 huesos", "206 huesos", "512 huesos"], correct: 1, explanation: "El esqueleto de un adulto está formado por 206 huesos." },
      { question: "¿Qué gas del aire absorben los pulmones al inhalar?", options: ["Oxígeno", "Helio", "Dióxido de carbono"], correct: 0, explanation: "Nuestras células necesitan oxígeno para obtener energía." },
    ];
  }

  if (t.includes("music") || t.includes("música")) {
    return [
      { question: "¿A qué familia de instrumentos pertenece el violín?", options: ["Viento madera", "Cuerda frotada", "Percusión"], correct: 1, explanation: "El violín produce sonido al frotar sus cuerdas con un arco." },
      { question: "¿Quién fue el genial compositor austriaco que componía desde niño?", options: ["Wolfgang Amadeus Mozart", "Ludwig van Beethoven", "Johann Sebastian Bach"], correct: 0, explanation: "Mozart ya componía obras maestras a los cinco años." },
      { question: "¿Qué instrumento de percusión se toca con dos baquetas en la orquesta?", options: ["El timbal", "El clarinete", "El arpa"], correct: 0, explanation: "Los timbales son grandes calderas de cobre con membrana." },
    ];
  }

  if (t.includes("deporte") || t.includes("sport")) {
    return [
      { question: "¿Cada cuántos años se celebran los Juegos Olímpicos de verano?", options: ["Cada 2 años", "Cada 4 años", "Cada 10 años"], correct: 1, explanation: "Los Juegos Olímpicos se celebran tradicionalmente cada cuatro años." },
      { question: "¿Cuántos jugadores por equipo juegan simultáneamente en un partido de fútbol?", options: ["9 jugadores", "11 jugadores", "15 jugadores"], correct: 1, explanation: "Cada equipo alinea a 11 futbolistas en el terreno de juego." },
      { question: "¿En qué deporte se utiliza una canasta elevada a 3.05 metros?", options: ["Baloncesto", "Voleibol", "Tenis"], correct: 0, explanation: "El baloncesto fue inventado por James Naismith en 1891." },
    ];
  }

  return [
    { question: "¿Cuál es el río más largo del continente africano?", options: ["El río Nilo", "El río Amazonas", "El río Danubio"], correct: 0, explanation: "El Nilo recorre más de 6,600 km por el noreste de África." },
    { question: "¿Cuál es el desierto cálido más extenso del planeta?", options: ["El desierto de Atacama", "El desierto del Sáhara", "El desierto de Gobi"], correct: 1, explanation: "El Sáhara abarca más de 9 millones de kilómetros cuadrados." },
    { question: "¿Qué civilización antigua construyó las tres Grandes Pirámides de Guiza?", options: ["Los romanos", "Los antiguos egipcios", "Los vikingos"], correct: 1, explanation: "Fueron construidas por los faraones Keops, Kefrén y Micerino." },
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. MOTOR COMPARADOR CRONOLÓGICO Y CAPAS (CrossFadeControl)
// ─────────────────────────────────────────────────────────────────────────────

function renderCrossFadeTimeline(
  doc: Document,
  friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const slides = Array.from(doc.querySelectorAll("slide")).map((sNode, i) => {
    const rawTitle = sNode.querySelector("caption title")?.textContent || "";
    const rawBody = sNode.querySelector("caption body")?.textContent || "";
    const cleanTitle = cleanHtmlTags(rawTitle) || `Fase ${i + 1}`;
    const cleanBody = cleanHtmlTags(rawBody) || item.caption || "";
    return { title: cleanTitle, body: cleanBody, index: i };
  });

  const title = item.title && !item.title.includes("(") ? item.title : cleanFriendly(friendlyName);
  let currentStep = 0;
  const thumbUrl = item.thumb_path ? assetUrl(item.thumb_path) : "";

  function updateTimelineView(step: number) {
    currentStep = step;
    const cur = slides[step];

    container.innerHTML = `
      <div class="crossfade-layout">
        <div class="cf-header">
          <span class="cf-icon">🔄</span>
          <div>
            <h3 class="cf-title">${esc(title)}</h3>
            <span class="cf-subtitle">Evolución paso a paso • Comparador interactivo</span>
          </div>
        </div>

        <div class="cf-timeline-bar-wrap">
          <input type="range" class="cf-range-slider" id="cf-slider" min="0" max="${slides.length - 1}" value="${step}" />
          <div class="cf-ticks">
            ${slides
              .map(
                (s, i) => `
              <span class="cf-tick ${i === step ? "active" : ""}" data-step="${i}">
                ${esc(s.title.slice(0, 14))}
              </span>`
              )
              .join("")}
          </div>
        </div>

        <div class="cf-stage-card">
          <div class="cf-visual-box">
            ${
              thumbUrl
                ? `<img src="${thumbUrl}" alt="${esc(cur.title)}" class="cf-thumb-img" />`
                : `<div class="cf-visual-placeholder">🗺️</div>`
            }
            <div class="cf-phase-badge">Etapa ${step + 1} de ${slides.length}</div>
          </div>
          <div class="cf-text-box">
            <h4 class="cf-phase-title">${esc(cur.title)}</h4>
            <p class="cf-phase-desc">${esc(cur.body)}</p>
          </div>
        </div>

        <div class="cf-nav-controls">
          <button class="ss-nav-btn" id="cf-btn-prev" ${step === 0 ? "disabled" : ""}>◀ Anterior</button>
          <button class="ss-nav-btn" id="cf-btn-next" ${step === slides.length - 1 ? "disabled" : ""}>Siguiente ▶</button>
        </div>
      </div>
    `;

    document.getElementById("cf-slider")?.addEventListener("input", (e) => {
      const val = parseInt((e.target as HTMLInputElement).value, 10);
      updateTimelineView(val);
    });

    document.getElementById("cf-btn-prev")?.addEventListener("click", () => {
      if (currentStep > 0) updateTimelineView(currentStep - 1);
    });

    document.getElementById("cf-btn-next")?.addEventListener("click", () => {
      if (currentStep < slides.length - 1) updateTimelineView(currentStep + 1);
    });

    container.querySelectorAll(".cf-tick").forEach((tick) => {
      tick.addEventListener("click", (e) => {
        const targetStep = parseInt((e.currentTarget as HTMLElement).dataset.step || "0", 10);
        updateTimelineView(targetStep);
      });
    });
  }

  updateTimelineView(0);
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. MOTOR ZOOM FLASH (ZFLControl)
// ─────────────────────────────────────────────────────────────────────────────

async function renderZflFlash(
  doc: Document,
  _friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const actId = item.filename.replace(/\.[^/.]+$/, "").split("/").pop() || "";
  const swfFile = doc.querySelector("imagefile")?.textContent?.trim() || `${item.filename.split(".")[0]}.swf`;
  const title = item.title && !item.title.includes("(") ? item.title : "Tipos de oraciones (Gramática)";

  let bytes: number[] | null = null;
  try {
    bytes = await api.getMinigameBytes(swfFile);
  } catch (_) {
    try {
      bytes = await api.getMinigameBytes(`${actId}/${swfFile}`);
    } catch (_) {
      bytes = null;
    }
  }

  if (bytes && bytes.length > 0) {
    container.innerHTML = `
      <div class="zfl-layout">
        <div class="zfl-header">
          <h3 class="zfl-title">🔍 ${esc(title)}</h3>
          <span class="zfl-tag">Visor interactivo con capas y zoom</span>
        </div>
        <div class="ruffle-container" id="ruffle-zfl-container"></div>
        <div class="zfl-footer">
          <p>💡 Usa los controles táctiles o de rueda del ratón para ampliar y navegar por las estructuras oracionales.</p>
        </div>
      </div>
    `;

    const ruffleBox = document.getElementById("ruffle-zfl-container")!;
    const ruffleFactory = (window as any).RufflePlayer?.newest?.();
    if (ruffleFactory) {
      const player = ruffleFactory.createPlayer();
      player.style.width = "100%";
      player.style.height = "100%";
      ruffleBox.appendChild(player);
      activePlayerInstance = player;

      await player.load({
        data: new Uint8Array(bytes),
        base: `inti://localhost/minigames/${encodeURIComponent(actId)}/`,
        autoplay: "on",
        backgroundColor: "#111111",
        letterbox: "on",
      });
    }
  } else {
    container.innerHTML = `
      <div class="mg-missing-swf-card">
        <span class="mg-missing-icon">🔍</span>
        <h3 class="mg-missing-title">${esc(title)}</h3>
        <p class="mg-missing-desc">Actividad gramatical para explorar las distintas formas de oraciones en español.</p>
        <div class="mg-missing-note">
          <span>ℹ️ Recurso referenciado: <code>${esc(swfFile)}</code></span>
        </div>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. MOTOR NATIVO MATCHGAME
// ─────────────────────────────────────────────────────────────────────────────

function renderNativeMatchGame(
  doc: Document,
  friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const actId = item.filename.replace(/\.[^/.]+$/, "").split("/").pop() || "";
  const captionEl = doc.querySelector("slide caption body") || doc.querySelector("toptext text");
  const rawInstruction = captionEl?.textContent || "Conecta cada elemento con su pareja correspondiente.";
  const instructions = cleanHtmlTags(rawInstruction);
  const title = item.title && !item.title.includes("(") ? item.title : cleanFriendly(friendlyName);

  interface MatchPair {
    id: string;
    topTitle: string;
    topBody: string;
    topImg: string;
    topAudio: string;
    isTopAudio: boolean;
    botTitle: string;
    botBody: string;
    botImg: string;
    botAudio: string;
    isBotAudio: boolean;
  }

  const pairs: MatchPair[] = [];
  const items = doc.querySelectorAll("items item");

  items.forEach((it, idx) => {
    const id = it.getAttribute("id") || String(idx);
    const topEl = it.querySelector("topbucket");
    const botEl = it.querySelector("bottombucket");

    const topImg = topEl?.querySelector("image")?.textContent?.trim() || "";
    const topAudio = topEl?.querySelector("audiofile")?.textContent?.trim() || it.querySelector("audiofile")?.textContent?.trim() || "";
    const topTitle = cleanHtmlTags(topEl?.querySelector("caption title")?.textContent || "");
    const topBody = cleanHtmlTags(topEl?.querySelector("caption body")?.textContent || "");

    const botImg = botEl?.querySelector("image")?.textContent?.trim() || "";
    const botAudio = botEl?.querySelector("audiofile")?.textContent?.trim() || "";
    const botTitle = cleanHtmlTags(botEl?.querySelector("caption title")?.textContent || "");
    const botBody = cleanHtmlTags(botEl?.querySelector("caption body")?.textContent || "");

    const isTopAudio = !!topAudio && (!topTitle || topTitle.toLowerCase().includes("elemento"));
    const finalTopTitle = isTopAudio
      ? `▶ Escuchar sonido ${idx + 1}`
      : (topTitle || topBody || (topImg ? "" : `Elemento ${idx + 1}`));

    const isBotAudio = !!botAudio && (!botTitle || botTitle.toLowerCase().includes("definición"));
    const finalBotTitle = isBotAudio
      ? `▶ Escuchar sonido ${idx + 1}`
      : (botTitle || botBody || (botImg ? "" : `Definición ${idx + 1}`));

    if (finalTopTitle || topImg || finalBotTitle || botImg || topAudio || botAudio) {
      pairs.push({
        id,
        topTitle: finalTopTitle,
        topBody: topTitle && topBody && !isTopAudio ? topBody : "",
        topImg,
        topAudio,
        isTopAudio,
        botTitle: finalBotTitle,
        botBody: botTitle && botBody && !isBotAudio ? botBody : "",
        botImg,
        botAudio,
        isBotAudio,
      });
    }
  });

  if (pairs.length === 0) {
    container.innerHTML = `
      <div class="mg-info-view">
        <h3>${esc(title)}</h3>
        <p>${esc(instructions)}</p>
      </div>
    `;
    return;
  }

  const shuffledRight = [...pairs].sort(() => Math.random() - 0.5);

  container.innerHTML = `
    <div class="match-game-layout">
      <div class="mg-game-header">
        <p class="mg-instructions">🎯 ${esc(instructions)}</p>
        <div class="mg-score-tracker">
          <span class="mg-score-badge">Aciertos: <strong id="mg-match-score">0</strong> / ${pairs.length}</span>
          <span class="mg-score-badge">Intentos: <strong id="mg-match-tries">0</strong></span>
        </div>
      </div>

      <div class="match-columns-grid">
        <div class="match-col left-col">
          <h4 class="match-col-header">Términos</h4>
          ${pairs
            .map(
              (p) => `
            <div class="match-card match-left" data-pair-id="${esc(p.id)}" data-id="${esc(p.id)}" ${p.topAudio ? `data-audio="${esc(p.topAudio)}"` : ""} tabindex="0">
              ${
                p.topImg
                  ? `<img src="inti://localhost/minigames/${encodeURIComponent(actId)}/${esc(p.topImg)}" alt="" class="match-card-img" onerror="if (!this.dataset.retry1) { this.dataset.retry1='1'; this.src='inti://localhost/media/images/${esc(p.topImg)}'; } else if (!this.dataset.retry2) { this.dataset.retry2='1'; this.src='inti://localhost/minigames/${esc(p.topImg)}'; } else { this.style.display='none'; }" />`
                  : ""
              }
              ${
                p.isTopAudio
                  ? `
                <div class="match-audio-card-content">
                  <button type="button" class="match-audio-prominent-btn" data-audio="${esc(p.topAudio)}" title="Escuchar sonido">
                    <span class="match-audio-icon">🔊</span>
                    <span>${esc(p.topTitle)}</span>
                  </button>
                </div>
              `
                  : `
                <div class="match-card-audio-row">
                  ${p.topTitle ? `<strong class="match-card-title">${esc(p.topTitle)}</strong>` : ""}
                  ${p.topAudio ? `<button class="match-audio-btn" data-audio="${esc(p.topAudio)}" title="Escuchar sonido">🔊</button>` : ""}
                </div>
              `
              }
              ${p.topBody ? `<small class="match-card-hint">${esc(p.topBody)}</small>` : ""}
            </div>
          `
            )
            .join("")}
        </div>

        <div class="match-col right-col">
          <h4 class="match-col-header">Definiciones / Respuestas</h4>
          ${shuffledRight
            .map(
              (p) => `
            <div class="match-card match-right" data-pair-id="${esc(p.id)}" data-id="${esc(p.id)}" ${p.botAudio ? `data-audio="${esc(p.botAudio)}"` : ""} tabindex="0">
              ${
                p.botImg
                  ? `<img src="inti://localhost/minigames/${encodeURIComponent(actId)}/${esc(p.botImg)}" alt="" class="match-card-img" onerror="if (!this.dataset.retry1) { this.dataset.retry1='1'; this.src='inti://localhost/media/images/${esc(p.botImg)}'; } else if (!this.dataset.retry2) { this.dataset.retry2='1'; this.src='inti://localhost/minigames/${esc(p.botImg)}'; } else { this.style.display='none'; }" />`
                  : ""
              }
              ${
                p.isBotAudio
                  ? `
                <div class="match-audio-card-content">
                  <button type="button" class="match-audio-prominent-btn" data-audio="${esc(p.botAudio)}" title="Escuchar sonido">
                    <span class="match-audio-icon">🔊</span>
                    <span>${esc(p.botTitle)}</span>
                  </button>
                </div>
              `
                  : `
                <div class="match-card-audio-row">
                  ${p.botTitle ? `<span class="match-card-desc">${esc(p.botTitle)}</span>` : ""}
                  ${p.botAudio ? `<button class="match-audio-btn" data-audio="${esc(p.botAudio)}" title="Escuchar sonido">🔊</button>` : ""}
                </div>
              `
              }
              ${p.botBody ? `<small class="match-card-hint">${esc(p.botBody)}</small>` : ""}
            </div>
          `
            )
            .join("")}
        </div>
      </div>

      <div class="match-celebration hidden" id="match-celebration">
        <div class="match-celeb-content">
          <span class="celeb-icon">🎉</span>
          <h3>¡Excelente trabajo!</h3>
          <p>Has completado correctamente toda la actividad interactiva.</p>
          <button class="mg-play-again-btn" id="mg-btn-play-again">Volver a jugar</button>
        </div>
      </div>
    </div>
  `;

  // Botones de audio
  container.querySelectorAll<HTMLButtonElement>(".match-audio-btn, .match-audio-prominent-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const audioFile = btn.dataset.audio;
      if (audioFile) {
        playAudioFile(audioFile, actId);
      }
    });
  });

  let selectedLeft: HTMLElement | null = null;
  let matches = 0;
  let tries = 0;

  const scoreEl = document.getElementById("mg-match-score");
  const triesEl = document.getElementById("mg-match-tries");
  const celebEl = document.getElementById("match-celebration");

  const leftCards = container.querySelectorAll<HTMLElement>(".match-left");
  const rightCards = container.querySelectorAll<HTMLElement>(".match-right");

  leftCards.forEach((card) => {
    card.addEventListener("click", () => {
      if (card.classList.contains("matched")) return;
      if (card.dataset.audio) {
        playAudioFile(card.dataset.audio, actId);
      }
      leftCards.forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      selectedLeft = card;
    });
  });

  rightCards.forEach((card) => {
    card.addEventListener("click", () => {
      if (card.classList.contains("matched")) return;
      if (card.dataset.audio) {
        playAudioFile(card.dataset.audio, actId);
      }

      if (!selectedLeft) {
        container.querySelector(".left-col")?.classList.add("col-pulse");
        setTimeout(() => container.querySelector(".left-col")?.classList.remove("col-pulse"), 400);
        return;
      }

      tries++;
      if (triesEl) triesEl.textContent = String(tries);

      const leftPairId = selectedLeft.dataset.pairId || selectedLeft.dataset.id;
      const rightPairId = card.dataset.pairId || card.dataset.id;

      if (leftPairId && rightPairId && leftPairId === rightPairId) {
        playChime(true);
        selectedLeft.classList.remove("selected");
        selectedLeft.classList.add("matched");
        card.classList.add("matched");
        selectedLeft = null;
        matches++;

        if (scoreEl) scoreEl.textContent = String(matches);
        if (matches === pairs.length) {
          setTimeout(() => celebEl?.classList.remove("hidden"), 500);
        }
      } else {
        playChime(false);
        card.classList.add("shake-error");
        selectedLeft.classList.add("shake-error");
        const curLeft = selectedLeft;
        setTimeout(() => {
          card.classList.remove("shake-error");
          curLeft?.classList.remove("shake-error");
          curLeft?.classList.remove("selected");
        }, 500);
        selectedLeft = null;
      }
    });
  });

  document.getElementById("mg-btn-play-again")?.addEventListener("click", () => {
    renderNativeMatchGame(doc, friendlyName, container, item);
  });
}

/** Renderizado genérico */
async function renderGenericIax(
  doc: Document,
  baseType: string,
  friendlyName: string,
  container: HTMLElement,
  item: MinigameItem
) {
  const caption = cleanHtmlTags(doc.querySelector("caption body")?.textContent || doc.querySelector("toptext text")?.textContent || "");
  const swfRef = doc.querySelector("imagefile")?.textContent?.trim() || doc.querySelector("standardslide image")?.textContent?.trim() || "";

  if (swfRef.toLowerCase().endsWith(".swf")) {
    try {
      const bytes = await api.getMinigameBytes(swfRef);
      if (bytes && bytes.length > 0) {
        const swfItem: MinigameItem = { ...item, filename: swfRef, extension: ".swf" };
        await renderSwfPlayer(swfItem, container);
        return;
      }
    } catch (_) {}
  }

  container.innerHTML = `
    <div class="mg-generic-view">
      <div class="mg-generic-header">
        <span class="mg-type-icon">🎮</span>
        <div>
          <h3>${esc(item.title || cleanFriendly(friendlyName))}</h3>
          <span class="mg-type-badge">Control: ${esc(baseType)}</span>
        </div>
      </div>
      ${caption ? `<div class="mg-generic-body"><p>${esc(caption)}</p></div>` : ""}
    </div>
  `;
}

/** Visualizador para Shockwave Director */
function renderUnsupportedPlayer(item: MinigameItem, container: HTMLElement) {
  container.innerHTML = `
    <div class="mg-shockwave-box">
      <span class="mg-sw-icon">🕹️</span>
      <h3>Juego clásico Adobe Director Shockwave</h3>
      <p class="mg-sw-filename"><code>${esc(item.filename)}</code> (${(item.size_bytes / 1024).toFixed(1)} KB)</p>
      <p class="mg-sw-desc">
        Este recurso es un binario compilado para Macromedia/Adobe Shockwave Director (.dcr).
        Se conserva íntegro en tu carpeta local del pack.
      </p>
    </div>
  `;
}

function isStaticImage(filename: string): boolean {
  return /\.(webp|png|jpe?g|gif)$/i.test(filename.trim());
}

function cleanHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function cleanFriendly(s: string): string {
  return s
    .replace(/^(PAN:\s*|Kids:\s*|Kids\s*-\s*)/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
