// src/views/WorldView.ts — Cuadrícula de subcategorías de un mundo
import { api } from "../api";

export async function WorldView(worldId: string): Promise<string> {
  const categories = await api.getCategories(worldId);

  if (categories.length === 0) {
    return `<div class="empty-view">
      <p>Este mundo aún no tiene subcategorías disponibles.</p>
      <a href="#/" class="btn-back-home">← Volver al inicio</a>
    </div>`;
  }

  const { world_name } = categories[0];
  const cards = categories
    .map(
      (c) => `
      <a href="#/category/${c.id}?world=${c.world_id}" class="category-card">
        <div class="category-title">${esc(c.title)}</div>
        <div class="category-count">${c.article_count} artículo${c.article_count !== 1 ? "s" : ""}</div>
      </a>`
    )
    .join("");

  return `
    <div class="world-view">
      <nav class="breadcrumb">
        <a href="#/">Inicio</a>
        <span class="bc-sep">›</span>
        <span>${esc(world_name)}</span>
      </nav>
      <h1 class="page-title">${esc(world_name)}</h1>
      <div class="categories-grid">${cards}</div>
    </div>
  `;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
