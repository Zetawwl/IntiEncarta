// src/views/SearchView.ts — Resultados de búsqueda FTS5 con snippets resaltados
import { api, assetUrl } from "../api";

export async function SearchView(query: string): Promise<string> {
  if (!query.trim()) {
    return `<div class="search-view empty-search">
      <p>Escribe algo en el buscador para explorar los artículos.</p>
    </div>`;
  }

  const results = await api.searchArticles(query);

  if (results.length === 0) {
    return `<div class="search-view no-results">
      <h2>Sin resultados para <em>${esc(query)}</em></h2>
      <p>Intenta con otras palabras clave.</p>
    </div>`;
  }

  const cards = results
    .map((r) => {
      const thumb = r.thumb_path ? assetUrl(r.thumb_path) : "";
      const isExpansion = Boolean(r.pack_id && r.pack_id !== "00_encarta_clasico");
      const imgEl = thumb
        ? `<img src="${thumb}" alt="${esc(r.title)}" class="search-thumb" loading="lazy" />`
        : `<div class="search-thumb placeholder">📄</div>`;
      return `
        <a href="#/article/${r.id}" class="search-card">
          ${imgEl}
          <div class="search-card-body">
            <h3 class="search-card-title">${esc(r.title)}</h3>
            <div class="search-card-meta">
              ${esc(r.world_name)} › ${esc(r.category_name)}
              ${isExpansion ? `<span class="expansion-pack-pill">✨ Expansión</span>` : ""}
            </div>
            <p class="search-snippet">${r.snippet}</p>
          </div>
        </a>`;
    })
    .join("");

  return `
    <div class="search-view">
      <h2 class="search-heading">
        ${results.length} resultado${results.length !== 1 ? "s" : ""} para
        <em>"${esc(query)}"</em>
      </h2>
      <div class="search-results">${cards}</div>
    </div>
  `;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
