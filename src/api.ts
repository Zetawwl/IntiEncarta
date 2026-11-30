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
  pack_id?: string;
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
  pack_id?: string;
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
  pack_id?: string;
  pack_name?: string | null;
}

export interface SearchResult {
  id: string;
  title: string;
  category_name: string;
  world_name: string;
  snippet: string;
  has_images: boolean;
  thumb_path: string | null;
  pack_id?: string;
}

export interface PackInfo {
  pack_id: string;
  name: string;
  version: string;
  language: string;
  description: string;
  author: string;
  enabled: boolean;
  total_articles: number;
  total_categories: number;
  total_minigames: number;
  is_builtin_classic: boolean;
}

export interface MinigameItem {
  filename: string;
  title: string;
  extension: string;
  size_bytes: number;
  item_type: string;
  source_package: string;
  file_path: string;
  caption: string | null;
  thumb_path: string | null;
  related_article_id?: string | null;
  related_article_title?: string | null;
}

export interface AppInfo {
  app_name: string;
  version: string;
  platform: string;
  stack: string;
  pack_id: string;
  pack_name: string;
  pack_version: string;
  pack_installed: boolean;
  total_articles: number;
  total_categories: number;
  total_minigames: number;
  pack_path: string;
  packs_count?: number;
  active_packs_count?: number;
}

export interface SetupStatus {
  db_exists: boolean;
  has_any_pack: boolean;
  has_classic_pack: boolean;
  active_packs: string[];
  total_articles: number;
  default_output_dir: string;
  suggested_iso_path: string;
}

export interface IsoValidation {
  valid: boolean;
  message: string;
  found_contkdc: boolean;
  found_msencdat: boolean;
  size_mb: number;
}

export interface IsoProgressEvent {
  percent: number | null;
  stage: string | null;
  log_line: string | null;
  finished: boolean;
  success: boolean;
  error: string | null;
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

  getArticlesForWorld(worldId: string): Promise<ArticleSummary[]> {
    return invoke<ArticleSummary[]>("get_articles_for_world", { worldId });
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

  getMinigames(): Promise<MinigameItem[]> {
    return invoke<MinigameItem[]>("get_minigames");
  },

  getMinigameByFilename(filename: string): Promise<MinigameItem> {
    return invoke<MinigameItem>("get_minigame_by_filename", { filename });
  },

  getIaxContent(filename: string): Promise<string> {
    return invoke<string>("get_iax_content", { filename });
  },

  getMinigameBytes(filename: string): Promise<number[]> {
    return invoke<number[]>("get_minigame_bytes", { filename });
  },

  getAppInfo(): Promise<AppInfo> {
    return invoke<AppInfo>("get_app_info");
  },

  getPacks(): Promise<PackInfo[]> {
    return invoke<PackInfo[]>("get_packs");
  },

  togglePack(packId: string, enabled: boolean): Promise<PackInfo[]> {
    return invoke<PackInfo[]>("toggle_pack", { packId, enabled });
  },

  checkSetupStatus(): Promise<SetupStatus> {
    return invoke<SetupStatus>("check_setup_status");
  },

  pickIsoFile(): Promise<string | null> {
    return invoke<string | null>("pick_iso_file");
  },

  validateIsoFile(isoPath: string): Promise<IsoValidation> {
    return invoke<IsoValidation>("validate_iso_file", { isoPath });
  },

  startIsoImport(isoPath: string): Promise<void> {
    return invoke<void>("start_iso_import", { isoPath });
  },

  cancelIsoImport(): Promise<boolean> {
    return invoke<boolean>("cancel_iso_import");
  },
};

/**
 * Convierte cualquier ruta multimedia de cualquier pack a URL del protocolo nativo inti://
 * Ejemplo:
 *   "/home/.../packs/01_expansion_ciencia_moderna/media/images/algo.webp"
 *     -> "inti://localhost/packs/01_expansion_ciencia_moderna/media/images/algo.webp"
 *   "media/images/0010224f.webp"
 *     -> "inti://localhost/media/images/0010224f.webp"
 */
export function assetUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("inti://")) return path;

  const packsIdx = path.indexOf("packs/");
  const cleanPath = packsIdx !== -1 ? path.slice(packsIdx) : path.replace(/^\/+/, "");

  return `inti://localhost/${cleanPath}`;
}
