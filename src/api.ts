// src/api.ts — Wrappers tipados sobre invoke() de Tauri para todos los comandos
import { invoke } from "@tauri-apps/api/core";

// ── Tipos que espejean los structs de Rust ──────────────────────────────────

export interface World {
  id: string;
  name: string;
  article_count: number;
  category_count: number;
  icon: string;
  color: string;
}

export interface Category {
  id: string;
  title: string;
  world_id: string;
  world_name: string;
  article_count: number;
}

export interface ArticleSummary {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  world_id: string;
  world_name: string;
  preview: string | null;
  word_count: number | null;
  has_images: boolean;
  has_video: boolean;
  has_audio: boolean;
  thumb_path: string | null;
}

export interface MediaRef {
  id: string;
  group: string | null;
  ticon: string | null;
  title: string;
  caption: string | null;
  credit: string | null;
  file_path: string | null;
  thumb_path: string | null;
}

export interface Article {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  world_id: string;
  world_name: string;
  preview: string | null;
  word_count: number | null;
  html: string;
  media_refs: MediaRef[];
}

export interface SearchResult {
  id: string;
  title: string;
  category_name: string;
  world_name: string;
  snippet: string;
  has_images: boolean;
  thumb_path: string | null;
}

// ── Funciones de API ────────────────────────────────────────────────────────

export const api = {
  getWorlds(): Promise<World[]> {
    return invoke<World[]>("get_worlds");
  },

  getCategories(worldId: string): Promise<Category[]> {
    return invoke<Category[]>("get_categories", { worldId });
  },

  getArticlesForCategory(categoryId: string): Promise<ArticleSummary[]> {
    return invoke<ArticleSummary[]>("get_articles_for_category", { categoryId });
  },

  getArticle(articleId: string): Promise<Article> {
    return invoke<Article>("get_article", { articleId });
  },

  searchArticles(query: string): Promise<SearchResult[]> {
    return invoke<SearchResult[]>("search_articles", { query });
  },

  getRecentArticles(): Promise<ArticleSummary[]> {
    return invoke<ArticleSummary[]>("get_recent_articles");
  },

  resolveMediaPath(relativePath: string): Promise<string> {
    return invoke<string>("resolve_media_path", { relativePath });
  },
};

/** Convierte ruta absoluta en URL para el protocolo asset:// de Tauri v2 */
export function assetUrl(absolutePath: string): string {
  // En Tauri v2: asset://localhost/<ruta-absoluta-codificada>
  return `asset://localhost${absolutePath}`;
}
