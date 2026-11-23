// src-tauri/src/commands.rs — Comandos Tauri invocables desde el frontend

use crate::db::*;
use crate::AppState;
use rusqlite::params;
use serde_json::Value;
use std::collections::HashMap;
use tauri::State;

/// Devuelve los 10 mundos temáticos con conteos agregados desde la BD
#[tauri::command]
pub fn get_worlds(state: State<AppState>) -> Result<Vec<World>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;

    // Mundos en el orden oficial de Mi Primera Encarta
    let ordered_worlds = vec![
        "1121538714", // Paisajes y regiones
        "1121538715", // Los seres vivos
        "1121538716", // Ciencia y técnica
        "1121538717", // Matemáticas
        "1121538718", // Deportes
        "1121538719", // Historia
        "1121538720", // Nuestra sociedad
        "1121538721", // Lengua y literatura
        "1121538722", // Las artes
        "1121541368", // Juega y aprende
    ];

    let mut worlds = Vec::new();
    for world_id in &ordered_worlds {
        let result = db.query_row(
            "SELECT world_name, COUNT(*) as art_count FROM articles WHERE world_id = ?1 GROUP BY world_name",
            params![world_id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, i64>(1)?,
                ))
            },
        );

        match result {
            Ok((world_name, article_count)) => {
                let cat_count: i64 = db
                    .query_row(
                        "SELECT COUNT(*) FROM categories WHERE world_id = ?1",
                        params![world_id],
                        |r| r.get(0),
                    )
                    .unwrap_or(0);

                let (icon, color) = world_meta(world_id);
                worlds.push(World {
                    id: world_id.to_string(),
                    name: world_name,
                    article_count,
                    category_count: cat_count,
                    icon: icon.to_string(),
                    color: color.to_string(),
                });
            }
            Err(_) => {
                // Mundo sin artículos (ej: "Juega y aprende") — incluir igual con cuenta 0
                let (icon, color) = world_meta(world_id);
                worlds.push(World {
                    id: world_id.to_string(),
                    name: world_name_fallback(world_id).to_string(),
                    article_count: 0,
                    category_count: 0,
                    icon: icon.to_string(),
                    color: color.to_string(),
                });
            }
        }
    }

    Ok(worlds)
}

fn world_name_fallback(id: &str) -> &'static str {
    match id {
        "1121538714" => "Paisajes y regiones",
        "1121538715" => "Los seres vivos",
        "1121538716" => "Ciencia y técnica",
        "1121538717" => "Matemáticas",
        "1121538718" => "Deportes",
        "1121538719" => "Historia",
        "1121538720" => "Nuestra sociedad",
        "1121538721" => "Lengua y literatura",
        "1121538722" => "Las artes",
        "1121541368" => "Juega y aprende",
        _ => "General",
    }
}

/// Devuelve todas las subcategorías de un mundo concreto
#[tauri::command]
pub fn get_categories(world_id: String, state: State<AppState>) -> Result<Vec<Category>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = db
        .prepare(
            "SELECT id, title, world_id, world_name, article_count
             FROM categories
             WHERE world_id = ?1
             ORDER BY title",
        )
        .map_err(|e| e.to_string())?;

    let cats = stmt
        .query_map(params![world_id], |row| {
            Ok(Category {
                id: row.get(0)?,
                title: row.get(1)?,
                world_id: row.get(2)?,
                world_name: row.get(3)?,
                article_count: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(cats)
}

/// Devuelve resúmenes de artículos para una subcategoría
#[tauri::command]
pub fn get_articles_for_category(
    category_id: String,
    state: State<AppState>,
) -> Result<Vec<ArticleSummary>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let pack_dir = &state.pack_dir;

    let mut stmt = db
        .prepare(
            "SELECT a.id, a.title, a.category_id, a.category_name, a.world_id, a.world_name,
                    a.preview, a.word_count, a.has_images, a.has_video, a.has_audio,
                    m.thumb_path
             FROM articles a
             LEFT JOIN media m ON m.article_id = a.id AND m.thumb_path IS NOT NULL
             WHERE a.category_id = ?1
             GROUP BY a.id
             ORDER BY a.title",
        )
        .map_err(|e| e.to_string())?;

    let articles = stmt
        .query_map(params![category_id], |row| {
            let thumb_rel: Option<String> = row.get(11)?;
            Ok(ArticleSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                category_id: row.get(2)?,
                category_name: row.get(3)?,
                world_id: row.get(4)?,
                world_name: row.get(5)?,
                preview: row.get(6)?,
                word_count: row.get(7)?,
                has_images: row.get::<_, i64>(8).unwrap_or(0) == 1,
                has_video: row.get::<_, i64>(9).unwrap_or(0) == 1,
                has_audio: row.get::<_, i64>(10).unwrap_or(0) == 1,
                thumb_path: thumb_rel.map(|p| {
                    pack_dir.join(p).to_string_lossy().to_string()
                }),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(articles)
}

/// Carga el artículo completo en JSON + media_refs con rutas absolutas resueltas
#[tauri::command]
pub fn get_article(article_id: String, state: State<AppState>) -> Result<Article, String> {
    let pack_dir = state.pack_dir.clone();
    let article_path = pack_dir.join("articles").join(format!("{}.json", article_id));

    if !article_path.exists() {
        return Err(format!("Artículo {} no encontrado en disco.", article_id));
    }

    let content = std::fs::read_to_string(&article_path)
        .map_err(|e| format!("Error leyendo artículo {}: {}", article_id, e))?;
    let mut v: Value = serde_json::from_str(&content)
        .map_err(|e| format!("Error parseando JSON de {}: {}", article_id, e))?;

    // Resolver rutas relativas de media a rutas absolutas en el sistema de archivos
    if let Some(refs) = v.get_mut("media_refs").and_then(|r| r.as_array_mut()) {
        for media in refs.iter_mut() {
            for key in &["file_path", "thumb_path"] {
                if let Some(rel) = media.get(*key).and_then(|p| p.as_str()) {
                    let abs = pack_dir.join(rel);
                    if abs.exists() {
                        media[key] = Value::String(abs.to_string_lossy().to_string());
                    }
                }
            }
        }
    }

    // Deserializar al struct tipado
    let media_refs: Vec<MediaRef> = v
        .get("media_refs")
        .and_then(|r| serde_json::from_value(r.clone()).ok())
        .unwrap_or_default();

    Ok(Article {
        id: v["id"].as_str().unwrap_or("").to_string(),
        title: v["title"].as_str().unwrap_or("").to_string(),
        category_id: v["category_id"].as_str().unwrap_or("").to_string(),
        category_name: v["category_name"].as_str().unwrap_or("").to_string(),
        world_id: v["world_id"].as_str().unwrap_or("").to_string(),
        world_name: v["world_name"].as_str().unwrap_or("").to_string(),
        preview: v["preview"].as_str().map(|s| s.to_string()),
        word_count: v["word_count"].as_i64(),
        html: v["html"].as_str().unwrap_or("").to_string(),
        media_refs,
    })
}

/// Búsqueda de texto completo FTS5 con snippets resaltados
#[tauri::command]
pub fn search_articles(
    query: String,
    state: State<AppState>,
) -> Result<Vec<SearchResult>, String> {
    if query.trim().is_empty() {
        return Ok(vec![]);
    }

    let db = state.db.lock().map_err(|e| e.to_string())?;
    let pack_dir = &state.pack_dir;

    // Sanitizar la query para FTS5 (añadir * para búsqueda de prefijo)
    let fts_query = sanitize_fts_query(&query);

    let mut stmt = db.prepare(
        "SELECT
            f.id,
            a.title,
            a.category_name,
            a.world_name,
            snippet(articles_fts, 3, '<mark>', '</mark>', '…', 20) as snippet,
            a.has_images,
            m.thumb_path
         FROM articles_fts f
         JOIN articles a ON a.id = f.id
         LEFT JOIN media m ON m.article_id = f.id AND m.thumb_path IS NOT NULL
         WHERE articles_fts MATCH ?1
         GROUP BY f.id
         ORDER BY rank
         LIMIT 50",
    ).map_err(|e| e.to_string())?;

    let results = stmt
        .query_map(params![fts_query], |row| {
            let thumb_rel: Option<String> = row.get(6)?;
            Ok(SearchResult {
                id: row.get(0)?,
                title: row.get(1)?,
                category_name: row.get(2)?,
                world_name: row.get(3)?,
                snippet: row.get(4)?,
                has_images: row.get::<_, i64>(5).unwrap_or(0) == 1,
                thumb_path: thumb_rel.map(|p| {
                    pack_dir.join(p).to_string_lossy().to_string()
                }),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(results)
}

fn sanitize_fts_query(q: &str) -> String {
    // Escapar caracteres especiales de FTS5 y añadir búsqueda de prefijo
    let clean: String = q
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace() || *c == 'á' || *c == 'é'
            || *c == 'í' || *c == 'ó' || *c == 'ú' || *c == 'ñ' || *c == 'ü'
            || *c == 'Á' || *c == 'É' || *c == 'Í' || *c == 'Ó' || *c == 'Ú' || *c == 'Ñ')
        .collect();
    // Cada palabra como prefijo para autocompletado
    let words: Vec<String> = clean
        .split_whitespace()
        .map(|w| format!("{}*", w))
        .collect();
    words.join(" ")
}

/// Resuelve una ruta relativa del paquete a ruta absoluta (para audio/video)
#[tauri::command]
pub fn resolve_media_path(relative_path: String, state: State<AppState>) -> Result<String, String> {
    let abs = state.pack_dir.join(&relative_path);
    if abs.exists() {
        Ok(abs.to_string_lossy().to_string())
    } else {
        Err(format!("Archivo multimedia no encontrado: {}", relative_path))
    }
}

/// Devuelve los últimos artículos visitados (almacenados en memoria de sesión)
#[tauri::command]
pub fn get_recent_articles(state: State<AppState>) -> Result<Vec<ArticleSummary>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let pack_dir = &state.pack_dir;

    // Muestra artículos variados de diferentes mundos como "inicio"
    let mut stmt = db.prepare(
        "SELECT a.id, a.title, a.category_id, a.category_name, a.world_id, a.world_name,
                a.preview, a.word_count, a.has_images, a.has_video, a.has_audio,
                m.thumb_path
         FROM articles a
         LEFT JOIN media m ON m.article_id = a.id AND m.thumb_path IS NOT NULL
         WHERE a.has_images = 1
         GROUP BY a.world_id
         ORDER BY RANDOM()
         LIMIT 10",
    ).map_err(|e| e.to_string())?;

    let articles = stmt
        .query_map([], |row| {
            let thumb_rel: Option<String> = row.get(11)?;
            Ok(ArticleSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                category_id: row.get(2)?,
                category_name: row.get(3)?,
                world_id: row.get(4)?,
                world_name: row.get(5)?,
                preview: row.get(6)?,
                word_count: row.get(7)?,
                has_images: row.get::<_, i64>(8).unwrap_or(0) == 1,
                has_video: row.get::<_, i64>(9).unwrap_or(0) == 1,
                has_audio: row.get::<_, i64>(10).unwrap_or(0) == 1,
                thumb_path: thumb_rel.map(|p| {
                    pack_dir.join(p).to_string_lossy().to_string()
                }),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(articles)
}
