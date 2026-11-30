// src/views/CategoryView.ts — Explorador clásico de dos paneles (barra lateral azul + cuadrícula blanca)
import { api, assetUrl, type ArticleSummary, type Category } from "../api";
import { getSubcategoryIconHtml } from "../utils/categoryIcons";

export async function CategoryView(categoryId: string, worldIdHint?: string): Promise<string> {
  const cleanId = categoryId.trim().replace(/^['"]+|['"]+$/g, "");
  const articles = await api.getArticlesForCategory(cleanId);

  const worldId = worldIdHint?.trim() || articles[0]?.world_id || (await findWorldIdForCategory(cleanId));
  const categories = worldId ? await api.getCategories(worldId) : [];
  const activeCat = categories.find((c) => c.id === cleanId);

  const worldName =
    articles[0]?.world_name ??
    activeCat?.world_name ??
    categories[0]?.world_name ??
    "Categoría";

  const categoryName = articles[0]?.category_name ?? activeCat?.title ?? "Artículos";

  return renderClassicCategoryExplorer({
    worldId: worldId || "",
    worldName,
    categories,
    activeCategoryId: cleanId,
    activeCategoryName: categoryName,
    articles,
  });
}

async function findWorldIdForCategory(catId: string): Promise<string> {
  try {
    const worlds = await api.getWorlds();
    for (const w of worlds) {
      const cats = await api.getCategories(w.id);
      if (cats.some((c) => c.id === catId)) return w.id;
    }
  } catch (_) {}
  return "";
}

export function renderClassicCategoryExplorer(opts: {
  worldId: string;
  worldName: string;
  categories: Category[];
  activeCategoryId: string;
  activeCategoryName: string;
  articles: ArticleSummary[];
}): string {
  const { worldId, worldName, categories, activeCategoryId, activeCategoryName, articles } = opts;

  const sidebarItems = categories
    .map((c) => {
      const isActive = c.id === activeCategoryId;
      const isGameSub = c.article_count === 0 && isGameCategoryTitle(c.title);
      const href = isGameSub
        ? `#/world/1121541368?area=${encodeURIComponent(c.title)}`
        : `#/category/${c.id}?world=${encodeURIComponent(c.world_id || worldId)}`;
      return `
        <a href="${href}" class="blue-sidebar-item ${isActive ? "active" : ""}" title="${esc(c.title)}">
          <span class="sidebar-item-icon">${getSubcategoryIconHtml(c.id, c.title)}</span>
          <span class="sidebar-item-label">${esc(c.title)}</span>
        </a>`;
    })
    .join("");

  const gridTiles = articles
    .map((a) => {
      const thumb = a.thumb_path ? assetUrl(a.thumb_path) : "";
      const isExpansion = Boolean(a.pack_id && a.pack_id !== "00_encarta_clasico");
      const imgEl = thumb
        ? `<img src="${thumb}" alt="${esc(a.title)}" class="encarta-tile-img" loading="lazy" />`
        : `<div class="encarta-tile-placeholder">📄</div>`;
      return `
        <a href="#/article/${a.id}" class="encarta-grid-tile ${isExpansion ? "tile-expansion-pack" : ""}" title="${esc(a.title)}">
          <div class="encarta-tile-thumb-box">
            ${imgEl}
            ${isExpansion ? `<span class="tile-pack-badge" title="Paquete de expansión">✨</span>` : ""}
          </div>
          <span class="encarta-tile-label">${esc(a.title)}</span>
        </a>`;
    })
    .join("");

  return `
    <div class="classic-explorer-page">
      <header class="classic-page-header">
        <h1 class="classic-orange-title">${esc(worldName)}</h1>
        <span class="classic-count-pill">${esc(activeCategoryName)} · ${articles.length} artículo${articles.length !== 1 ? "s" : ""}</span>
      </header>

      <div class="classic-explorer-body">
        <aside class="encarta-blue-sidebar">
          <nav class="blue-sidebar-list">
            ${sidebarItems}
          </nav>
        </aside>

        <section class="classic-explorer-content">
          ${
            articles.length > 0
              ? `<div class="encarta-thumb-grid">${gridTiles}</div>`
              : `<div class="empty-view">
                   <p>No hay artículos directos en <strong>${esc(activeCategoryName)}</strong>.</p>
                   <a href="#/world/1121541368?area=${encodeURIComponent(activeCategoryName)}" class="btn-back-home">Ver actividades de esta sección →</a>
                 </div>`
          }
        </section>
      </div>
    </div>
  `;
}

function isGameCategoryTitle(title: string): boolean {
  const t = title.toLowerCase();
  return (
    t.includes("juega") ||
    t.includes("juego") ||
    t.includes("explora") ||
    t.includes("naturaleza en") ||
    t.includes("deporte en") ||
    t.includes("arte en imágenes") ||
    t.includes("rincón del juego") ||
    t.includes("área de estudio")
  );
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
