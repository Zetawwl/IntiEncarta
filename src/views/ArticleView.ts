// src/views/ArticleView.ts — Visor de artículo completo con multimedia
import { api, assetUrl } from "../api";
import type { Article, MediaRef } from "../api";

export async function ArticleView(articleId: string): Promise<string> {
  const article: Article = await api.getArticle(articleId);

  const images = article.media_refs.filter(
    (m) => m.file_path && /\.(webp|png|jpg|jpeg|gif)$/i.test(m.file_path)
  );
  const videos = article.media_refs.filter(
    (m) => m.file_path && /\.webm$/i.test(m.file_path)
  );
  const audios = article.media_refs.filter(
    (m) => m.file_path && /\.ogg$/i.test(m.file_path)
  );

  const galleryHtml = renderGallery(images);
  const videoHtml = renderVideos(videos);
  const audioHtml = renderAudios(audios);

  return `
    <div class="article-view">
      <nav class="breadcrumb">
        <a href="#/">Inicio</a>
        <span class="bc-sep">›</span>
        <a href="#/world/${article.world_id}">${esc(article.world_name)}</a>
        <span class="bc-sep">›</span>
        <a href="#/category/${article.category_id}">${esc(article.category_name)}</a>
        <span class="bc-sep">›</span>
        <span>${esc(article.title)}</span>
      </nav>

      <article class="article-content">
        <h1 class="article-title">${esc(article.title)}</h1>

        ${galleryHtml}

        <div class="article-body">${article.html}</div>

        ${videoHtml}
        ${audioHtml}

        <footer class="article-footer">
          <span class="article-meta">
            ${article.word_count ? `${article.word_count} palabras` : ""}
            · <a href="#/category/${article.category_id}">${esc(article.category_name)}</a>
          </span>
        </footer>
      </article>
    </div>
  `;
}

function renderGallery(images: MediaRef[]): string {
  if (images.length === 0) return "";
  const thumbs = images
    .map((img) => {
      const full = img.file_path ? assetUrl(img.file_path) : "";
      const thumb = img.thumb_path ? assetUrl(img.thumb_path) : full;
      if (!full) return "";
      return `
        <figure class="gallery-figure">
          <img
            src="${thumb}"
            data-full="${full}"
            alt="${esc(img.title)}"
            class="gallery-thumb"
            loading="lazy"
            title="${esc(img.caption ?? img.title)}"
          />
          ${img.caption ? `<figcaption>${esc(img.caption)}</figcaption>` : ""}
        </figure>`;
    })
    .join("");

  return `<div class="media-gallery">${thumbs}</div>`;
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
