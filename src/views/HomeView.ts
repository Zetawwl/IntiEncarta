// src/views/HomeView.ts — Pantalla de inicio clásica de Mi Primera Encarta (100vh sin scroll)
import { api } from "../api";
import type { World } from "../api";

export async function HomeView(): Promise<string> {
  const worlds = await api.getWorlds();

  const worldMap = new Map<string, World>();
  for (const w of worlds) {
    worldMap.set(w.id, w);
  }

  // 5 mundos columna izquierda (icono a la izquierda)
  const leftIds = [
    "1121538714", // Paisajes y regiones
    "1121538715", // Los seres vivos (Tigre)
    "1121538716", // Ciencia y técnica
    "1121538717", // Matemáticas (Ábaco)
    "1121538718", // Deportes
  ];

  // 5 mundos columna derecha (icono a la derecha)
  const rightIds = [
    "1121538719", // Historia (Faraón / Templo)
    "1121538720", // Nuestra sociedad
    "1121538721", // Lengua y literatura
    "1121538722", // Las artes (Paleta)
    "1121541368", // Juega y aprende
  ];

  const renderCard = (id: string, isRightCol: boolean) => {
    const w = worldMap.get(id) || {
      id,
      name: fallbackName(id),
      article_count: id === "1121541368" ? 1011 : 0,
      category_count: 0,
      icon: fallbackIcon(id),
      color: "#76c800",
    };

    const countLabel =
      id === "1121541368"
        ? `${w.article_count || 1011} actividades`
        : `${w.article_count} artículos`;

    const sideClass = isRightCol ? "card-right-side" : "card-left-side";

    return `
      <a href="#/world/${w.id}" class="encarta-world-card ${sideClass}" title="Explorar ${esc(w.name)}" data-world-id="${w.id}">
        <div class="world-card-icon-badge">
          <img src="inti://localhost/media/ui/worlds/${w.id}.webp"
               data-anim="inti://localhost/media/ui/worlds/${w.id}_anim.webp"
               data-static="inti://localhost/media/ui/worlds/${w.id}.webp"
               class="world-card-hero-img"
               alt="${esc(w.name)}"
               onerror="this.onerror=null; this.src='inti://localhost/media/ui/worlds/${w.id}.png';"
               loading="eager" />
        </div>
        <div class="world-card-text">
          <h3 class="world-card-title">${esc(w.name)}</h3>
          <span class="world-card-count">${countLabel}</span>
        </div>
      </a>
    `;
  };

  const leftCardsHtml = leftIds.map((id) => renderCard(id, false)).join("");
  const rightCardsHtml = rightIds.map((id) => renderCard(id, true)).join("");

  return `
    <div class="home-view encarta-home-container">
      <!-- Ondas curvas naranja/dorado intenso de fondo decorativas -->
      <div class="home-curved-waves" aria-hidden="true">
        <svg class="wave wave-top" viewBox="0 0 1440 320" preserveAspectRatio="none">
          <path fill="rgba(255, 238, 88, 0.45)" d="M0,160L48,176C96,192,192,224,288,213.3C384,203,480,149,576,149.3C672,149,768,203,864,218.7C960,235,1056,213,1152,186.7C1248,160,1344,128,1392,112L1440,96L1440,0L1392,0C1344,0,1248,0,1152,0C1056,0,960,0,864,0C768,0,672,0,576,0C480,0,384,0,288,0C192,0,96,0,48,0L0,0Z"></path>
        </svg>
        <svg class="wave wave-mid" viewBox="0 0 1440 320" preserveAspectRatio="none">
          <path fill="rgba(255, 167, 38, 0.35)" d="M0,96L60,112C120,128,240,160,360,181.3C480,203,600,213,720,197.3C840,181,960,139,1080,133.3C1200,128,1320,160,1380,176L1440,192L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"></path>
        </svg>
        <svg class="wave wave-bottom" viewBox="0 0 1440 320" preserveAspectRatio="none">
          <path fill="rgba(230, 81, 0, 0.32)" d="M0,224L48,208C96,192,192,160,288,165.3C384,171,480,213,576,218.7C672,224,768,192,864,170.7C960,149,1056,139,1152,149.3C1248,160,1344,192,1392,208L1440,224L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"></path>
        </svg>
      </div>

      <div class="home-main-layout">
        <!-- Columna Izquierda: 5 mundos -->
        <div class="worlds-column worlds-left">
          ${leftCardsHtml}
        </div>

        <!-- Centro: Título grande y globo clásico de Mi Primera Encarta -->
        <div class="home-center-stage">
          <div class="center-emblem">
            <div class="globe-stage">
              <img src="inti://localhost/media/ui/worlds/1121538714.webp"
                   class="globe-icon-large-img"
                   alt="Mi Primera Encarta"
                   onerror="this.onerror=null; this.src='inti://localhost/media/ui/icons/15205.webp';" />
              <div class="globe-stars">
                <span class="star-float star-1">✨</span>
                <span class="star-float star-2">⭐</span>
                <span class="star-float star-3">🚀</span>
              </div>
            </div>
            <h1 class="main-encarta-title">IntiEncarta</h1>
            <div class="title-ribbon">
              <span>★ Mi Primera Encarta ★</span>
            </div>
            <p class="center-invite">¡Haz clic en un mundo para explorar!</p>
          </div>
        </div>

        <!-- Columna Derecha: 5 mundos -->
        <div class="worlds-column worlds-right">
          ${rightCardsHtml}
        </div>
      </div>
    </div>
  `;
}

function fallbackName(id: string): string {
  switch (id) {
    case "1121538714": return "Paisajes y regiones";
    case "1121538715": return "Los seres vivos";
    case "1121538716": return "Ciencia y técnica";
    case "1121538717": return "Matemáticas";
    case "1121538718": return "Deportes";
    case "1121538719": return "Historia";
    case "1121538720": return "Nuestra sociedad";
    case "1121538721": return "Lengua y literatura";
    case "1121538722": return "Las artes";
    case "1121541368": return "Juega y aprende";
    default: return "Mundo";
  }
}

function fallbackIcon(id: string): string {
  switch (id) {
    case "1121538714": return "🌍"; // Paisajes y regiones
    case "1121538715": return "🐯"; // Los seres vivos — Tigre clásico
    case "1121538716": return "🔬"; // Ciencia y técnica
    case "1121538717": return "🧮"; // Matemáticas — Ábaco clásico
    case "1121538718": return "⚽"; // Deportes
    case "1121538719": return "🏛️"; // Historia — Faraón / Templo
    case "1121538720": return "🏘️"; // Nuestra sociedad
    case "1121538721": return "📖"; // Lengua y literatura
    case "1121538722": return "🎨"; // Las artes — Paleta clásica
    case "1121541368": return "🎮"; // Juega y aprende
    default: return "📚";
  }
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Activa los efectos interactivos de la portada (hover animado clásico) */
export function initHomeEvents(): void {
  document.querySelectorAll<HTMLElement>(".encarta-world-card").forEach((card) => {
    const img = card.querySelector<HTMLImageElement>(".world-card-hero-img");
    if (!img) return;
    const animSrc = img.dataset.anim;
    const staticSrc = img.dataset.static;
    if (!animSrc || !staticSrc) return;

    card.addEventListener("mouseenter", () => {
      img.src = animSrc;
    });
    card.addEventListener("mouseleave", () => {
      img.src = staticSrc;
    });
  });
}
