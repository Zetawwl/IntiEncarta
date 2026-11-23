// src/views/HomeView.ts — Pantalla principal: 10 mundos + artículos destacados
import { api, assetUrl } from "../api";

export async function HomeView(): Promise<string> {
  const [worlds, featured] = await Promise.all([
    api.getWorlds(),
    api.getRecentArticles(),
  ]);

  const worldCards = worlds
    .map(
      (w) => `
      <a href="#/world/${w.id}" class="world-card" style="--world-color:${w.color}">
        <div class="world-icon">${w.icon}</div>
        <div class="world-info">
          <h3 class="world-name">${w.name}</h3>
          <span class="world-stats">${w.article_count} artículos · ${w.category_count} categorías</span>
        </div>
      </a>`
    )
    .join("");

  const featuredCards = featured
    .map((a) => {
      const thumb = a.thumb_path ? assetUrl(a.thumb_path) : "";
      const imgEl = thumb
        ? `<img src="${thumb}" alt="${esc(a.title)}" class="featured-thumb" loading="lazy" />`
        : `<div class="featured-thumb placeholder">${a.world_name[0] ?? "📄"}</div>`;
      return `
        <a href="#/article/${a.id}" class="featured-card">
          ${imgEl}
          <div class="featured-meta">
            <span class="featured-category">${esc(a.category_name)}</span>
            <h4 class="featured-title">${esc(a.title)}</h4>
            ${a.preview ? `<p class="featured-preview">${esc(a.preview.slice(0, 100))}…</p>` : ""}
          </div>
        </a>`;
    })
    .join("");

  return `
    <div class="home-view">
      <header class="home-header">
        <h1 class="home-title">Mi Primera Encarta</h1>
        <p class="home-subtitle">Explora el conocimiento en 10 mundos temáticos</p>
      </header>

      <section class="worlds-section">
        <h2 class="section-title">Los 10 Mundos</h2>
        <div class="worlds-grid">${worldCards}</div>
      </section>

      ${
        featured.length > 0
          ? `<section class="featured-section">
              <h2 class="section-title">Artículos destacados</h2>
              <div class="featured-grid">${featuredCards}</div>
            </section>`
          : ""
      }
    </div>
  `;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
