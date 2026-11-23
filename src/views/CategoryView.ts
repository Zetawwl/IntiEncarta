// src/views/CategoryView.ts — Lista de artículos de una subcategoría
import { api, assetUrl } from "../api";

export async function CategoryView(categoryId: string): Promise<string> {
  const cleanId = categoryId.trim().replace(/^['"]+|['"]+$/g, "");
  const articles = await api.getArticlesForCategory(cleanId);

  if (articles.length === 0) {
    return `
      <div class="empty-view">
        <nav class="breadcrumb">
          <a href="#/">🏠 Inicio</a>
          <span class="bc-sep">›</span>
          <span>Categoría</span>
        </nav>
        <h2>No hay artículos en esta categoría</h2>
        <p>No se encontraron artículos asociados a este identificador (${esc(cleanId)}).</p>
        <a href="#/" class="btn-back-home">← Volver al inicio</a>
      </div>
    `;
  }

  const { category_name, world_id, world_name } = articles[0];

  const cards = articles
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
            <h3 class="article-card-title">${esc(a.title)}</h3>
            ${a.preview ? `<p class="article-card-preview">${esc(a.preview.slice(0, 120))}…</p>` : ""}
            <div class="article-card-badges">${badges}</div>
          </div>
        </a>`;
    })
    .join("");

  return `
    <div class="category-view">
      <nav class="breadcrumb">
        <a href="#/">🏠 Inicio</a>
        <span class="bc-sep">›</span>
        <a href="#/world/${world_id}">${esc(world_name)}</a>
        <span class="bc-sep">›</span>
        <span>${esc(category_name)}</span>
      </nav>
      <div class="world-header-banner">
        <h1 class="page-title">${esc(category_name)}</h1>
        <span class="world-total-count">${articles.length} artículo${articles.length !== 1 ? "s" : ""}</span>
      </div>
      <div class="articles-grid">${cards}</div>
    </div>
  `;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
