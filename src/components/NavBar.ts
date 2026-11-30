// src/components/NavBar.ts — Barra de navegación clásica de IntiEncarta
import { renderIntiEmblemSvg } from "../utils/intiLogo";
import { loadPreferences, onPreferencesChange, savePreferences } from "../utils/preferences";

export function renderNavBar(): string {
  return `
    <div class="navbar-inner">
      <div class="navbar-left">
        <a href="#/" id="logo-link" class="nav-3d-btn nav-btn-home" title="Ir a la pantalla principal">
          <span class="btn-bubble-gloss"></span>
          <span class="nav-home-house" aria-hidden="true">🏠</span>
        </a>
        <div class="nav-history-cluster">
          <button id="btn-back" class="nav-3d-btn nav-circle-btn nav-btn-back" disabled title="Atrás">
            <span class="btn-bubble-gloss"></span>
            <span class="nav-arrow-glyph">⬅</span>
          </button>
          <button id="btn-forward" class="nav-3d-btn nav-circle-btn nav-btn-fwd" disabled title="Adelante">
            <span class="btn-bubble-gloss"></span>
            <span class="nav-arrow-glyph">➔</span>
          </button>
        </div>
      </div>

      <div class="navbar-center" id="search-bar-container"></div>

      <div class="navbar-right">
        <a href="#/" class="encarta-header-brand" title="IntiEncarta">
          <span class="header-brand-inti">Inti<span class="header-brand-encarta">Encarta</span></span>
          ${renderIntiEmblemSvg("nav", "badge-inti-svg")}
        </a>

        <div class="nav-quick-audio-wrap" id="nav-quick-audio-wrap">
          <button type="button"
                  id="btn-quick-audio"
                  class="nav-3d-btn nav-circle-btn nav-btn-audio"
                  title="Control de volumen"
                  aria-label="Control de volumen">
            <span class="btn-bubble-gloss"></span>
            <span class="nav-audio-glyph" id="nav-audio-glyph" aria-hidden="true">🔊</span>
          </button>

          <div class="quick-audio-popover hidden" id="quick-audio-popover" role="dialog" aria-label="Control rápido de volumen">
            <div class="quick-audio-header">
              <span>🎚️ Volumen</span>
              <button type="button" class="quick-mute-btn" id="quick-btn-mute">Silenciar</button>
            </div>
            <label class="quick-slider-row">
              <div class="quick-slider-label">
                <span>🎬 Multimedia / Artículos</span>
                <strong id="quick-media-val">85%</strong>
              </div>
              <input type="range" id="quick-media-range" min="0" max="100" step="1" value="85" />
            </label>
            <label class="quick-slider-row">
              <div class="quick-slider-label">
                <span>🎮 Juegos y Actividades</span>
                <strong id="quick-games-val">85%</strong>
              </div>
              <input type="range" id="quick-games-range" min="0" max="100" step="1" value="85" />
            </label>
            <div class="quick-audio-footer">
              <button type="button" class="quick-more-settings-btn" id="quick-open-settings">Abrir Configuración →</button>
            </div>
          </div>
        </div>

        <button type="button"
                id="btn-settings"
                class="nav-3d-btn nav-circle-btn nav-btn-settings"
                title="Configuración"
                aria-label="Configuración">
          <span class="btn-bubble-gloss"></span>
          <svg class="nav-settings-gear-svg" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6s3.6 1.62 3.6 3.6s-1.62 3.6-3.6 3.6z"/>
          </svg>
        </button>
      </div>
    </div>
  `;
}

export function initNavBarAudioControls(onOpenSettings: () => void): void {
  const wrap = document.getElementById("nav-quick-audio-wrap");
  const btn = document.getElementById("btn-quick-audio");
  const glyph = document.getElementById("nav-audio-glyph");
  const popover = document.getElementById("quick-audio-popover");
  const muteBtn = document.getElementById("quick-btn-mute");
  const mediaRange = document.getElementById("quick-media-range") as HTMLInputElement | null;
  const gamesRange = document.getElementById("quick-games-range") as HTMLInputElement | null;
  const mediaVal = document.getElementById("quick-media-val");
  const gamesVal = document.getElementById("quick-games-val");
  const moreBtn = document.getElementById("quick-open-settings");

  const syncUi = () => {
    const p = loadPreferences();
    const mPct = Math.round(p.mediaVolume * 100);
    const gPct = Math.round(p.gamesVolume * 100);
    if (mediaRange) mediaRange.value = String(mPct);
    if (gamesRange) gamesRange.value = String(gPct);
    if (mediaVal) mediaVal.textContent = p.muted ? "Silencio" : `${mPct}%`;
    if (gamesVal) gamesVal.textContent = p.muted ? "Silencio" : `${gPct}%`;
    if (muteBtn) {
      muteBtn.textContent = p.muted ? "Reactivar sonido" : "Silenciar todo";
      muteBtn.classList.toggle("is-muted", p.muted);
    }
    if (glyph) {
      glyph.textContent = p.muted || (mPct === 0 && gPct === 0) ? "🔇" : "🔊";
    }
    btn?.classList.toggle("is-muted", p.muted);
  };

  syncUi();
  onPreferencesChange(syncUi);

  btn?.addEventListener("click", (e) => {
    e.stopPropagation();
    popover?.classList.toggle("hidden");
  });

  popover?.addEventListener("click", (e) => e.stopPropagation());

  document.addEventListener("click", (e) => {
    if (wrap && !wrap.contains(e.target as Node)) {
      popover?.classList.add("hidden");
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      popover?.classList.add("hidden");
    }
  });

  mediaRange?.addEventListener("input", () => {
    const val = parseInt(mediaRange.value, 10) / 100;
    savePreferences({ mediaVolume: val, muted: false });
  });

  gamesRange?.addEventListener("input", () => {
    const val = parseInt(gamesRange.value, 10) / 100;
    savePreferences({ gamesVolume: val, muted: false });
  });

  muteBtn?.addEventListener("click", () => {
    const cur = loadPreferences();
    savePreferences({ muted: !cur.muted });
  });

  moreBtn?.addEventListener("click", () => {
    popover?.classList.add("hidden");
    onOpenSettings();
  });
}
