// src-tauri/src/db.rs — Tipos de datos y structs compartidos entre backend y frontend

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct World {
    pub id: String,
    pub name: String,
    pub article_count: i64,
    pub category_count: i64,
    /// Emoji/icono temático asignado por ID de mundo
    pub icon: String,
    /// Color de acento HEX para la tarjeta de mundo
    pub color: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Category {
    pub id: String,
    pub title: String,
    pub world_id: String,
    pub world_name: String,
    pub article_count: i64,
    pub pack_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ArticleSummary {
    pub id: String,
    pub title: String,
    pub category_id: String,
    pub category_name: String,
    pub world_id: String,
    pub world_name: String,
    pub preview: Option<String>,
    pub word_count: Option<i64>,
    pub has_images: bool,
    pub has_video: bool,
    pub has_audio: bool,
    pub thumb_path: Option<String>,
    pub pack_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MediaRef {
    pub id: String,
    pub group: Option<String>,
    pub ticon: Option<String>,
    pub title: String,
    pub caption: Option<String>,
    pub credit: Option<String>,
    pub file_path: Option<String>,
    pub thumb_path: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Article {
    pub id: String,
    pub title: String,
    pub category_id: String,
    pub category_name: String,
    pub world_id: String,
    pub world_name: String,
    pub preview: Option<String>,
    pub word_count: Option<i64>,
    pub html: String,
    pub media_refs: Vec<MediaRef>,
    pub pack_id: String,
    pub pack_name: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SearchResult {
    pub id: String,
    pub title: String,
    pub category_name: String,
    pub world_name: String,
    pub snippet: String,
    pub has_images: bool,
    pub thumb_path: Option<String>,
    pub pack_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PackInfo {
    pub pack_id: String,
    pub name: String,
    pub version: String,
    pub language: String,
    pub description: String,
    pub author: String,
    pub enabled: bool,
    pub total_articles: i64,
    pub total_categories: i64,
    pub total_minigames: i64,
    pub is_builtin_classic: bool,
}

/// Mapa de colores e iconos para los 10 mundos temáticos
pub fn world_meta(id: &str) -> (&'static str, &'static str) {
    match id {
        "1121538714" => ("🌍", "#2e7d32"), // Paisajes y regiones — Tierra / Paisaje
        "1121538715" => ("🐯", "#e65100"), // Los seres vivos — Tigre clásico Encarta
        "1121538716" => ("🔬", "#1565c0"), // Ciencia y técnica — Microscopio / Ciencia
        "1121538717" => ("🧮", "#6a1b9a"), // Matemáticas — Ábaco clásico Encarta
        "1121538718" => ("⚽", "#d84315"), // Deportes — Pelota fútbol
        "1121538719" => ("🏛️", "#bf360c"), // Historia — Faraón / Templo clásico
        "1121538720" => ("🏘️", "#0277bd"), // Nuestra sociedad — Casas / Sociedad
        "1121538721" => ("📖", "#4a148c"), // Lengua y literatura — Libro abierto
        "1121538722" => ("🎨", "#c62828"), // Las artes — Paleta de pintor clásico
        "1121541368" => ("🎮", "#00838f"), // Juega y aprende — Juegos interactivos
        _             => ("📚", "#546e7a"), // Fallback
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MinigameItem {
    pub filename: String,
    pub title: String,
    pub extension: String,
    pub size_bytes: i64,
    pub item_type: String,
    pub source_package: String,
    pub file_path: String,
    pub caption: Option<String>,
    pub thumb_path: Option<String>,
    pub related_article_id: Option<String>,
    pub related_article_title: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SetupStatus {
    pub db_exists: bool,
    pub has_any_pack: bool,
    pub has_classic_pack: bool,
    pub active_packs: Vec<String>,
    pub total_articles: i64,
    pub default_output_dir: String,
    pub suggested_iso_path: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct IsoValidation {
    pub valid: bool,
    pub message: String,
    pub found_contkdc: bool,
    pub found_msencdat: bool,
    pub size_mb: u64,
}
