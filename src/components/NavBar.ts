// src/components/NavBar.ts — Barra de navegación clásica de Mi Primera Encarta
export function renderNavBar(): string {
  return `
    <div class="navbar-inner">
      <div class="navbar-left">
        <a href="#/" id="logo-link" class="nav-3d-btn nav-btn-home" title="Ir a la pantalla principal">
          <span class="btn-bubble-gloss"></span>
          <span class="nav-btn-icon">🏠</span>
          <span class="nav-btn-text">Inicio</span>
        </a>
        <div class="nav-history-cluster">
          <button id="btn-back" class="nav-3d-btn nav-circle-btn" disabled title="Atrás">
            <span class="btn-bubble-gloss"></span>
            <span>◀</span>
          </button>
          <button id="btn-forward" class="nav-3d-btn nav-circle-btn" disabled title="Adelante">
            <span class="btn-bubble-gloss"></span>
            <span>▶</span>
          </button>
        </div>
      </div>

      <div class="navbar-center" id="search-bar-container"></div>

      <div class="navbar-right">
        <div class="encarta-header-badge">
          <img src="inti://localhost/media/ui/icons/15205.webp" class="badge-globe-icon" alt="" onerror="this.onerror=null; this.src='inti://localhost/media/ui/icons/15205.png';" />
          <span class="badge-brand">Mi Primera Encarta</span>
          <span class="badge-star">★</span>
        </div>
      </div>
    </div>
  `;
}
