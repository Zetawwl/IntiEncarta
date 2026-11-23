// src/views/HomeView.ts — Pantalla de inicio clásica de Mi Primera Encarta
import { api, assetUrl } from "../api";
import type { World } from "../api";

export async function HomeView(): Promise<string> {
  const [worlds, featured] = await Promise.all([
    api.getWorlds(),
    api.getRecentArticles(),
  ]);

  const worldMap = new Map<string, World>();
  for (const w of worlds) {
    worldMap.set(w.id, w);
  }

  // 5 mundos columna izquierda (icono a la izquierda)
  const leftIds = [
    "1121538714", // Paisajes y regiones
    "1121538715", // Los seres vivos
    "1121538716", // Ciencia y técnica
    "1121538717", // Matemáticas
    "1121538718", // Deportes
  ];

  // 5 mundos columna derecha (icono a la derecha)
  const rightIds = [
    "1121538719", // Historia
    "1121538720", // Nuestra sociedad
    "1121538721", // Lengua y literatura
    "1121538722", // Las artes
    "1121541368", // Juega y aprende
  ];

  const renderCard = (id: string, isRightCol: boolean) => {
    const w = worldMap.get(id) || {
      id,
      name: fallbackName(id),
      article_count: 0,
      category_count: 0,
      icon: fallbackIcon(id),
      color: "#43a012",
    };

    const sideClass = isRightCol ? "card-right-side" : "card-left-side";

    return `
      <a href="#/world/${w.id}" class="encarta-world-card ${sideClass}" title="Explorar ${esc(w.name)}">
        <div class="world-card-icon-badge">
          <span class="world-card-emoji">${w.icon}</span>
        </div>
        <div class="world-card-text">
          <h3 class="world-card-title">${esc(w.name)}</h3>
          <span class="world-card-count">${w.article_count} artículos</span>
        </div>
      </a>
    `;
  };

  const leftCardsHtml = leftIds.map((id) => renderCard(id, false)).join("");
  const rightCardsHtml = rightIds.map((id) => renderCard(id, true)).join("");

  const featuredCardsHtml = featured
    .slice(0, 6)
    .map((a) => {
      const thumb = a.thumb_path ? assetUrl(a.thumb_path) : "";
      const imgEl = thumb
        ? `<img src="${thumb}" alt="${esc(a.title)}" class="featured-thumb" loading="lazy" />`
        : `<div class="featured-thumb placeholder">${a.world_name ? a.world_name[0] : "📄"}</div>`;
      return `
        <a href="#/article/${a.id}" class="featured-card">
          ${imgEl}
          <div class="featured-meta">
            <span class="featured-category">${esc(a.category_name)}</span>
            <h4 class="featured-title">${esc(a.title)}</h4>
            ${a.preview ? `<p class="featured-preview">${esc(a.preview.slice(0, 85))}…</p>` : ""}
          </div>
        </a>`;
    })
    .join("");

  return `
    <div class="encarta-home-container">
      <div class="home-main-layout">
        <!-- Columna Izquierda: 5 mundos -->
        <div class="worlds-column worlds-left">
          ${leftCardsHtml}
        </div>

        <!-- Centro: Título grande y globo clásico de Mi Primera Encarta -->
        <div class="home-center-stage">
          <div class="center-emblem">
            <div class="globe-stage">
              <span class="globe-icon-large">🌍</span>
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

      ${
        featured.length > 0
          ? `
        <section class="home-featured-tray">
          <div class="featured-tray-header">
            <span class="tray-icon">💡</span>
            <h2 class="tray-title">Artículos para descubrir</h2>
          </div>
          <div class="featured-cards-row">
            ${featuredCardsHtml}
          </div>
        </section>
        `
          : ""
      }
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
    case "1121538714": return "🌍";
    case "1121538715": return "🌿";
    case "1121538716": return "🔬";
    case "1121538717": return "🔢";
    case "1121538718": return "⚽";
    case "1121538719": return "🏛️";
    case "1121538720": return "🏘️";
    case "1121538721": return "📖";
    case "1121538722": return "🎨";
    case "1121541368": return "🎮";
    default: return "📚";
  }
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
