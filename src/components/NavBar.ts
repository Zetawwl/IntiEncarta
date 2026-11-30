// src/components/NavBar.ts — Barra de navegación clásica de IntiEncarta
import { renderIntiEmblemSvg } from "../utils/intiLogo";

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
