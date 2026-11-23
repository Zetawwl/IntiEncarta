// src/views/WorldView.ts — Cuadrícula de subcategorías y lista de artículos del mundo
import { api, assetUrl } from "../api";

export async function WorldView(worldId: string): Promise<string> {
  const cleanId = worldId.trim().replace(/^['"]+|['"]+$/g, "");
  const [categories, articles] = await Promise.all([
    api.getCategories(cleanId),
    api.getArticlesForCategory(cleanId),
  ]);

  const worldName = categories[0]?.world_name ?? articles[0]?.world_name ?? "Mundo temático";

  const categoryCards = categories
    .map(
      (c) => `
      <a href="#/category/${c.id}?world=${c.world_id}" class="category-pill-card">
        <span class="cat-pill-title">${esc(c.title)}</span>
        <span class="cat-pill-count">${c.article_count}</span>
      </a>`
    )
    .join("");

  const articleCards = articles
    .map((a) => {
      const thumb = a.thumb_path ? assetUrl(a.thumb_path) : "";
      const imgEl = thumb
        ? `<img src="${thumb}" alt="${esc(a.title)}" class="article-thumb" loading="lazy" />`
        : `<div class="article-thumb placeholder">📄</div>`;
      const badges = [
        a.has_images ? `<span class="badge badge-img" title="Tiene imágenes">🖼</span>` : "",
        a.has_video ? `<span class="badge badge-vid" title="Tiene video">▶</span>` : "",
        a.has_audio ? `<span class="badge badge-aud" title="Tiene audio">🔊</span>` : "",
      ].join("");
      return `
        <a href="#/article/${a.id}" class="article-card">
          ${imgEl}
          <div class="article-card-body">
            <span class="article-subcat-badge">${esc(a.category_name)}</span>
            <h3 class="article-card-title">${esc(a.title)}</h3>
            ${a.preview ? `<p class="article-card-preview">${esc(a.preview.slice(0, 110))}…</p>` : ""}
            <div class="article-card-badges">${badges}</div>
          </div>
        </a>`;
    })
    .join("");

  return `
    <div class="world-view">
      <nav class="breadcrumb">
        <a href="#/">🏠 Inicio</a>
        <span class="bc-sep">›</span>
        <span>${esc(worldName)}</span>
      </nav>

      <div class="world-header-banner">
        <h1 class="page-title">${esc(worldName)}</h1>
        <span class="world-total-count">${articles.length} artículo${articles.length !== 1 ? "s" : ""}</span>
      </div>

      ${
        categories.length > 0
          ? `
        <section class="subcategories-section">
          <h2 class="section-subtitle">Categorías de este mundo:</h2>
          <div class="category-pills-wrap">${categoryCards}</div>
        </section>
        `
          : ""
      }

      <section class="world-articles-section">
        <h2 class="section-subtitle">Artículos disponibles:</h2>
        ${
          articles.length > 0
            ? `<div class="articles-grid">${articleCards}</div>`
            : `<div class="empty-view"><p>Este mundo no contiene artículos directamente.</p></div>`
        }
      </section>
    </div>
  `;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
