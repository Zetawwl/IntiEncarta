// src/components/NavBar.ts — Barra de navegación superior fija
export function renderNavBar(): string {
  return `
    <div class="navbar-inner">
      <div class="navbar-left">
        <button id="btn-back" class="nav-btn" disabled title="Atrás">◀</button>
        <button id="btn-forward" class="nav-btn" disabled title="Adelante">▶</button>
        <a href="#/" id="logo-link" class="logo-link">
          <span class="logo-icon">📚</span>
          <span class="logo-text">IntiEncarta</span>
        </a>
      </div>
      <div class="navbar-center" id="search-bar-container"></div>
      <div class="navbar-right">
        <span class="version-badge">Mi Primera Encarta</span>
      </div>
    </div>
  `;
}
