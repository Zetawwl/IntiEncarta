// src/views/ArticleView.ts — Visor clásico de artículo (columna de medios 2-col + lectura limpia)
import { api, assetUrl } from "../api";
import type { Article, MediaRef } from "../api";

export async function ArticleView(articleId: string): Promise<string> {
  const article: Article = await api.getArticle(articleId);

  const interactives = article.media_refs.filter(
    (m) => m.file_path && /minigames\/.*\.(iax|swf|dcr)$/i.test(m.file_path)
  );
  const images = article.media_refs.filter(
    (m) => m.file_path && /\.(webp|png|jpg|jpeg|gif)$/i.test(m.file_path)
  );
  const videos = article.media_refs.filter(
    (m) => m.file_path && /\.webm$/i.test(m.file_path)
  );
  const audios = article.media_refs.filter(
    (m) => m.file_path && /\.ogg$/i.test(m.file_path)
  );

  const hasMediaRail = interactives.length > 0 || images.length > 0;
  const leftRailHtml = hasMediaRail ? renderLeftMediaRail(interactives, images, article.id) : "";
  const videoHtml = renderVideos(videos);
  const audioHtml = renderAudios(audios);

  return `
    <div class="article-view classic-article-page">
      <header class="classic-article-header">
        <div class="classic-article-title-wrap">
          <nav class="article-mini-crumb">
            <a href="#/world/${article.world_id}">${esc(article.world_name)}</a>
            <span>›</span>
            <a href="#/category/${article.category_id}?world=${article.world_id}">${esc(article.category_name)}</a>
            ${
              article.pack_id && article.pack_id !== "00_encarta_clasico"
                ? `<span class="expansion-pack-pill">✨ ${esc(article.pack_name || article.pack_id)}</span>`
                : ""
            }
          </nav>
          <h1 class="classic-orange-title">${esc(article.title)}</h1>
        </div>
        ${
          images.length > 0
            ? `<button type="button" class="encarta-orange-action-btn" id="btn-view-images" title="Ver galería de imágenes">
                 <img src="inti://localhost/media/ui/icons/15218.png" class="action-btn-icon" alt="" onerror="this.style.display='none'" />
                 <span>Contempla<br/>las imágenes</span>
               </button>`
            : ""
        }
      </header>

      <div class="classic-article-layout ${hasMediaRail ? "classic-article-has-rail" : "classic-article-no-rail"}">
        ${
          hasMediaRail
            ? `<aside class="article-media-rail">${leftRailHtml}</aside>`
            : ""
        }

        <article class="article-content classic-article-body-col">
          <div class="article-body">${article.html}</div>
          ${videoHtml}
          ${audioHtml}
          <footer class="article-footer">
            <span class="article-meta">
              ${article.word_count ? `${article.word_count} palabras` : ""}
              · <a href="#/category/${article.category_id}?world=${article.world_id}">${esc(article.category_name)}</a>
            </span>
          </footer>
        </article>
      </div>
    </div>
  `;
}

function renderLeftMediaRail(interactives: MediaRef[], images: MediaRef[], articleId: string): string {
  const interactiveCards = interactives.map((m) => {
    const thumb = m.thumb_path ? assetUrl(m.thumb_path) : "";
    const mgFile = extractMinigameFilename(m.file_path || "");
    const href = `#/minigame/${encodeURIComponent(mgFile)}?article=${encodeURIComponent(articleId)}`;
    return `
      <a href="${href}" class="rail-media-card rail-interactive-card" title="${esc(m.caption || m.title)}">
        <div class="rail-thumb-wrap">
          ${
            thumb
              ? `<img src="${thumb}" alt="${esc(m.title)}" class="rail-thumb-img" loading="lazy" />`
              : `<div class="rail-thumb-placeholder">🎮</div>`
          }
          <span class="rail-badge rail-badge-hand" title="Actividad interactiva">👆</span>
        </div>
        <span class="rail-media-caption">${esc(m.title)}</span>
      </a>`;
  });

  const imageCards = images.map((img) => {
    const full = img.file_path ? assetUrl(img.file_path) : "";
    const thumb = img.thumb_path ? assetUrl(img.thumb_path) : full;
    if (!full) return "";
    return `
      <div class="rail-media-card rail-image-card gallery-thumb"
           role="button"
           tabindex="0"
           data-full="${full}"
           data-caption="${esc(img.caption ?? img.title)}"
           title="${esc(img.caption ?? img.title)}">
        <div class="rail-thumb-wrap">
          <img src="${thumb}" alt="${esc(img.title)}" class="rail-thumb-img" loading="lazy" />
          <span class="rail-badge rail-badge-plus" title="Ampliar imagen">+</span>
        </div>
        <span class="rail-media-caption">${esc(img.title)}</span>
      </div>`;
  });

  return `<div class="rail-media-grid">${interactiveCards.join("")}${imageCards.join("")}</div>`;
}

function extractMinigameFilename(filePath: string): string {
  const idx = filePath.indexOf("minigames/");
  return idx !== -1 ? filePath.slice(idx + "minigames/".length) : filePath;
}

function renderVideos(videos: MediaRef[]): string {
  if (videos.length === 0) return "";
  const els = videos
    .map((v) => {
      if (!v.file_path) return "";
      return `
        <div class="media-block">
          <h4 class="media-label">🎬 ${esc(v.title)}</h4>
          <video controls preload="metadata" class="article-video">
            <source src="${assetUrl(v.file_path)}" type="video/webm" />
          </video>
          ${v.caption ? `<p class="media-caption">${esc(v.caption)}</p>` : ""}
        </div>`;
    })
    .join("");
  return `<section class="videos-section">${els}</section>`;
}

function renderAudios(audios: MediaRef[]): string {
  if (audios.length === 0) return "";
  const els = audios
    .map((a) => {
      if (!a.file_path) return "";
      return `
        <div class="media-block audio-block">
          <span class="media-label">🔊 ${esc(a.title)}</span>
          <audio controls preload="none" class="article-audio">
            <source src="${assetUrl(a.file_path)}" type="audio/ogg" />
          </audio>
        </div>`;
    })
    .join("");
  return `<section class="audios-section">${els}</section>`;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
