// src-tauri/src/commands.rs — Comandos Tauri invocables desde el frontend

use crate::db::*;
use crate::AppState;
use rusqlite::{params, Connection};
use serde_json::Value;
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};
use std::sync::Arc;
use tauri::{Emitter, Manager, State};

/// Garantiza que catalog.db tenga todas las tablas base y soporte multipaquete retrocompatible
pub fn ensure_multi_pack_schema(conn: &Connection, packs_dir: &std::path::Path) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            world_id TEXT NOT NULL,
            world_name TEXT NOT NULL,
            article_count INTEGER DEFAULT 0,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        );
        CREATE TABLE IF NOT EXISTS articles (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category_id TEXT NOT NULL,
            category_name TEXT NOT NULL,
            world_id TEXT NOT NULL,
            world_name TEXT NOT NULL,
            preview TEXT,
            word_count INTEGER,
            path TEXT NOT NULL,
            has_images INTEGER DEFAULT 0,
            has_video INTEGER DEFAULT 0,
            has_audio INTEGER DEFAULT 0,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        );
        CREATE TABLE IF NOT EXISTS media (
            id TEXT PRIMARY KEY,
            article_id TEXT,
            media_type TEXT,
            title TEXT,
            caption TEXT,
            credit TEXT,
            file_path TEXT,
            thumb_path TEXT,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        );
        CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(
            id UNINDEXED,
            title,
            preview,
            content,
            tokenize='unicode61'
        );",
    )
    .map_err(|e| format!("Error creando esquema base SQLite: {}", e))?;

    for table in &["articles", "categories", "media"] {
        let mut has_pack_id = false;
        if let Ok(mut stmt) = conn.prepare(&format!("PRAGMA table_info({})", table)) {
            if let Ok(rows) = stmt.query_map([], |row| row.get::<_, String>(1)) {
                for col in rows.flatten() {
                    if col == "pack_id" {
                        has_pack_id = true;
                        break;
                    }
                }
            }
        }
        if !has_pack_id {
            conn.execute(
                &format!("ALTER TABLE {} ADD COLUMN pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'", table),
                [],
            )
            .map_err(|e| format!("Error migrando tabla {}: {}", table, e))?;
        }
    }

    conn.execute_batch(
        "CREATE INDEX IF NOT EXISTS idx_articles_pack ON articles(pack_id);
         CREATE INDEX IF NOT EXISTS idx_categories_pack ON categories(pack_id);
         CREATE TABLE IF NOT EXISTS pack_settings (
             pack_id TEXT PRIMARY KEY,
             enabled INTEGER NOT NULL DEFAULT 1
         );",
    )
    .map_err(|e| format!("Error creando tabla pack_settings: {}", e))?;

    if packs_dir.is_dir() {
        if let Ok(entries) = std::fs::read_dir(packs_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() && p.join("manifest.json").is_file() {
                    if let Some(pid) = p.file_name().and_then(|n| n.to_str()) {
                        let _ = conn.execute(
                            "INSERT OR IGNORE INTO pack_settings (pack_id, enabled) VALUES (?1, 1)",
                            params![pid],
                        );
                    }
                }
            }
        }
    }

    Ok(())
}

fn is_pack_enabled(conn: &Connection, pack_id: &str) -> bool {
    conn.query_row(
        "SELECT enabled FROM pack_settings WHERE pack_id = ?1",
        params![pack_id],
        |r| r.get::<_, i64>(0),
    )
    .map(|v| v != 0)
    .unwrap_or(true)
}

fn resolve_pack_file(packs_dir: &std::path::Path, pack_id: &str, rel: &str) -> String {
    let clean = rel.trim().trim_start_matches('/');
    let p = if clean.starts_with("packs/") {
        packs_dir.join(clean.trim_start_matches("packs/"))
    } else {
        packs_dir.join(pack_id).join(clean)
    };
    p.to_string_lossy().to_string()
}

fn read_pack_manifest(pack_dir: &std::path::Path) -> Option<Value> {
    std::fs::read_to_string(pack_dir.join("manifest.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
}

/// Devuelve los 10 mundos temáticos con conteos agregados de todos los paquetes activos
#[tauri::command]
pub fn get_worlds(state: State<AppState>) -> Result<Vec<World>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;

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

    let classic_enabled = is_pack_enabled(&db, "00_encarta_clasico");
    let mut worlds = Vec::new();
    for world_id in &ordered_worlds {
        let article_count: i64 = db
            .query_row(
                "SELECT COUNT(*) FROM articles a
                 WHERE a.world_id = ?1
                   AND NOT EXISTS (
                     SELECT 1 FROM pack_settings ps
                     WHERE ps.pack_id = COALESCE(a.pack_id, '00_encarta_clasico') AND ps.enabled = 0
                   )",
                params![world_id],
                |r| r.get(0),
            )
            .unwrap_or(0);

        let world_name: String = db
            .query_row(
                "SELECT world_name FROM articles a
                 WHERE a.world_id = ?1
                   AND NOT EXISTS (
                     SELECT 1 FROM pack_settings ps
                     WHERE ps.pack_id = COALESCE(a.pack_id, '00_encarta_clasico') AND ps.enabled = 0
                   )
                 LIMIT 1",
                params![world_id],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| world_name_fallback(world_id).to_string());

        let cat_count: i64 = db
            .query_row(
                "SELECT COUNT(*) FROM categories c
                 WHERE c.world_id = ?1
                   AND NOT EXISTS (
                     SELECT 1 FROM pack_settings ps
                     WHERE ps.pack_id = COALESCE(c.pack_id, '00_encarta_clasico') AND ps.enabled = 0
                   )",
                params![world_id],
                |r| r.get(0),
            )
            .unwrap_or(0);

        let final_art_count = if *world_id == "1121541368" {
            let mg_count = if classic_enabled {
                count_minigames(&state.pack_dir)
            } else {
                0
            };
            article_count + mg_count
        } else {
            article_count
        };

        let (icon, color) = world_meta(world_id);
        worlds.push(World {
            id: world_id.to_string(),
            name: world_name,
            article_count: final_art_count,
            category_count: cat_count,
            icon: icon.to_string(),
            color: color.to_string(),
        });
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

/// Devuelve todas las subcategorías de un mundo concreto (de los paquetes activos)
#[tauri::command]
pub fn get_categories(world_id: String, state: State<AppState>) -> Result<Vec<Category>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let clean_id = world_id.trim().trim_matches('\'').trim_matches('"');
    let mut stmt = db
        .prepare(
            "SELECT c.id, c.title, c.world_id, c.world_name,
                    CASE WHEN c.article_count > 0 THEN c.article_count ELSE
                      (SELECT COUNT(*) FROM articles a
                       WHERE a.category_id = c.id
                         AND NOT EXISTS (
                           SELECT 1 FROM pack_settings ps
                           WHERE ps.pack_id = COALESCE(a.pack_id, '00_encarta_clasico') AND ps.enabled = 0
                         ))
                    END as art_count,
                    COALESCE(c.pack_id, '00_encarta_clasico') as pack_id
             FROM categories c
             WHERE c.world_id = ?1
               AND NOT EXISTS (
                 SELECT 1 FROM pack_settings ps
                 WHERE ps.pack_id = COALESCE(c.pack_id, '00_encarta_clasico') AND ps.enabled = 0
               )
             ORDER BY c.title",
        )
        .map_err(|e| e.to_string())?;

    let cats = stmt
        .query_map(params![clean_id], |row| {
            Ok(Category {
                id: row.get(0)?,
                title: row.get(1)?,
                world_id: row.get(2)?,
                world_name: row.get(3)?,
                article_count: row.get(4)?,
                pack_id: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(cats)
}

fn count_minigames(pack_dir: &std::path::Path) -> i64 {
    let inv_path = pack_dir.join("minigames/inventory.json");
    if let Ok(content) = std::fs::read_to_string(&inv_path) {
        if let Ok(v) = serde_json::from_str::<Vec<Value>>(&content) {
            return v.len() as i64;
        }
    }
    if pack_dir.file_name().and_then(|n| n.to_str()) == Some("00_encarta_clasico") {
        1011
    } else {
        0
    }
}

/// Devuelve resúmenes de artículos para una subcategoría o un mundo temático (multipaquetes)
#[tauri::command]
pub fn get_articles_for_category(
    category_id: String,
    state: State<AppState>,
) -> Result<Vec<ArticleSummary>, String> {
    let clean_id = category_id.trim().trim_matches('\'').trim_matches('"');

    if clean_id == "1121541368" {
        return get_minigames_as_articles(&state);
    }

    let db = state.db.lock().map_err(|e| e.to_string())?;
    let packs_dir = &state.packs_dir;

    let mut stmt = db
        .prepare(
            "SELECT a.id, a.title, a.category_id, a.category_name, a.world_id, a.world_name,
                    a.preview, a.word_count, a.has_images, a.has_video, a.has_audio,
                    m.thumb_path, COALESCE(a.pack_id, '00_encarta_clasico') as pack_id
             FROM articles a
             LEFT JOIN media m ON m.article_id = a.id AND m.thumb_path IS NOT NULL
             WHERE (a.category_id = ?1 OR a.world_id = ?1)
               AND NOT EXISTS (
                 SELECT 1 FROM pack_settings ps
                 WHERE ps.pack_id = COALESCE(a.pack_id, '00_encarta_clasico') AND ps.enabled = 0
               )
             GROUP BY a.id
             ORDER BY a.title",
        )
        .map_err(|e| e.to_string())?;

    let articles: Vec<ArticleSummary> = stmt
        .query_map(params![clean_id], |row| {
            let thumb_rel: Option<String> = row.get(11)?;
            let pack_id: String = row.get(12)?;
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
                thumb_path: thumb_rel.map(|p| resolve_pack_file(packs_dir, &pack_id, &p)),
                pack_id,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    if articles.is_empty() && clean_id == "1121541368" {
        return get_minigames_as_articles(&state);
    }

    Ok(articles)
}

/// Devuelve todos los artículos de un mundo temático
#[tauri::command]
pub fn get_articles_for_world(
    world_id: String,
    state: State<AppState>,
) -> Result<Vec<ArticleSummary>, String> {
    get_articles_for_category(world_id, state)
}

/// Extrae la primera imagen válida (.jpg, .png, .webp, .bmp, .gif) referenciada en un manifiesto .iax
pub fn extract_first_image_from_iax(pack_dir: &std::path::Path, filename: &str) -> Option<String> {
    let path = resolve_minigame_file(pack_dir, filename)?;
    let content = std::fs::read_to_string(&path).ok()?;
    let act_id = filename.split('.').next().unwrap_or(filename);

    for tag in &["<image>", "<bgimage>", "<thumb>", "<picture>"] {
        let mut cur = &content[..];
        while let Some(start) = cur.find(tag) {
            let after = &cur[start + tag.len()..];
            let close_tag = match *tag {
                "<image>" => "</image>",
                "<bgimage>" => "</bgimage>",
                "<thumb>" => "</thumb>",
                _ => "</picture>",
            };
            if let Some(end) = after.find(close_tag) {
                let img_val = after[..end].trim();
                let lower = img_val.to_lowercase();
                if lower.ends_with(".jpg")
                    || lower.ends_with(".jpeg")
                    || lower.ends_with(".png")
                    || lower.ends_with(".webp")
                    || lower.ends_with(".bmp")
                    || lower.ends_with(".gif")
                {
                    if let Some(resolved) = resolve_minigame_file(pack_dir, &format!("{}/{}", act_id, img_val))
                        .or_else(|| resolve_minigame_file(pack_dir, img_val))
                    {
                        if let Ok(rel) = resolved.strip_prefix(pack_dir) {
                            return Some(rel.to_string_lossy().to_string());
                        }
                    }
                }
            }
            cur = after;
        }
    }
    None
}

/// Devuelve las 1,011 actividades interactivas y minijuegos desde inventory.json
#[tauri::command]
pub fn get_minigames(state: State<AppState>) -> Result<Vec<MinigameItem>, String> {
    let pack_dir = &state.pack_dir;
    let inv_path = pack_dir.join("minigames/inventory.json");

    if !inv_path.exists() {
        return Ok(vec![]);
    }

    let content = std::fs::read_to_string(&inv_path)
        .map_err(|e| format!("Error leyendo inventory.json: {}", e))?;

    let items: Vec<Value> = serde_json::from_str(&content)
        .map_err(|e| format!("Error parseando inventory.json: {}", e))?;

    let mut media_info: std::collections::HashMap<
        String,
        (String, Option<String>, Option<String>, Option<String>, Option<String>),
    > = std::collections::HashMap::new();

    if let Ok(db) = state.db.lock() {
        if let Ok(mut stmt) = db.prepare(
            "SELECT m.file_path, m.title, m.caption, m.thumb_path, m.article_id, a.title
             FROM media m
             LEFT JOIN articles a ON a.id = m.article_id
             WHERE m.file_path LIKE 'minigames/%'",
        ) {
            if let Ok(rows) = stmt.query_map([], |row| {
                let path: String = row.get(0)?;
                let title: String = row.get(1)?;
                let caption: Option<String> = row.get(2)?;
                let thumb: Option<String> = row.get(3)?;
                let article_id: Option<String> = row.get(4)?;
                let article_title: Option<String> = row.get(5)?;
                let filename = path.trim_start_matches("minigames/").to_lowercase();
                Ok((filename, (title, caption, thumb, article_id, article_title)))
            }) {
                for r in rows.flatten() {
                    media_info.insert(r.0, r.1);
                }
            }
        }
    }

    let minigames = items
        .into_iter()
        .map(|v| {
            let filename = v["filename"].as_str().unwrap_or("").to_string();
            let extension = v["extension"].as_str().unwrap_or("").to_string();
            let size_bytes = v["size_bytes"].as_i64().unwrap_or(0);
            let item_type = v["type"].as_str().unwrap_or("").to_string();
            let source_package = v["source_package"].as_str().unwrap_or("").to_string();
            let file_path = format!("minigames/{}", filename);

            let (title, caption, thumb_path, related_article_id, related_article_title) =
                if let Some((t, c, th, aid, atitle)) = media_info.get(&filename.to_lowercase()) {
                    let cap = c.as_ref().filter(|s| !s.trim().is_empty()).cloned();
                    (t.clone(), cap, th.clone(), aid.clone(), atitle.clone())
                } else {
                    let friendly_title = match extension.as_str() {
                        ".swf" => format!("Animación interactiva Flash ({})", filename),
                        ".iax" => format!("Actividad interactiva Encarta ({})", filename),
                        ".dcr" | ".cct" => format!("Juego Shockwave ({})", filename),
                        _ => format!("Recurso interactivo ({})", filename),
                    };
                    (friendly_title, None, None, None, None)
                };

            // Si no tiene thumb_path en la BD, verificar si existe en disco _thumb.webp o en su XML .iax
            let final_thumb = thumb_path.or_else(|| {
                let stem = filename.split('.').next().unwrap_or(&filename);
                let check_rel = format!("media/images/{}_thumb.webp", stem);
                if pack_dir.join(&check_rel).exists() {
                    Some(check_rel)
                } else if extension == ".iax" {
                    extract_first_image_from_iax(pack_dir, &filename)
                } else {
                    None
                }
            });

            MinigameItem {
                filename,
                title,
                extension,
                size_bytes,
                item_type,
                source_package,
                file_path,
                caption,
                thumb_path: final_thumb,
                related_article_id,
                related_article_title,
            }
        })
        .collect();

    Ok(minigames)
}

/// Busca un único minijuego/actividad por nombre de archivo (insensible a mayúsculas)
#[tauri::command]
pub fn get_minigame_by_filename(
    filename: String,
    state: State<AppState>,
) -> Result<MinigameItem, String> {
    let target = filename.trim().trim_start_matches("minigames/").to_lowercase();
    let list = get_minigames(state.clone())?;
    if let Some(found) = list
        .into_iter()
        .find(|m| m.filename.to_lowercase() == target || m.file_path.to_lowercase() == format!("minigames/{}", target))
    {
        return Ok(found);
    }

    // Fallback: si no está en inventory.json, intentar resolverlo en disco (ej. sub-recursos de artículos)
    if let Some(resolved) = resolve_minigame_file(&state.pack_dir, &target) {
        let size_bytes = std::fs::metadata(&resolved).map(|m| m.len() as i64).unwrap_or(0);
        let ext = resolved
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| format!(".{}", e.to_lowercase()))
            .unwrap_or_default();
        let fname = resolved
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&target)
            .to_string();

        // Buscar título y artículo relacionado en BD si existe
        let mut title = format!("Actividad interactiva ({})", fname);
        let mut caption = None;
        let mut thumb_path = None;
        let mut related_article_id = None;
        let mut related_article_title = None;

        if let Ok(db) = state.db.lock() {
            let like_pat = format!("%/{}", fname.to_lowercase());
            if let Ok(row) = db.query_row(
                "SELECT m.title, m.caption, m.thumb_path, m.article_id, a.title
                 FROM media m
                 LEFT JOIN articles a ON a.id = m.article_id
                 WHERE LOWER(m.file_path) = LOWER(?1) OR LOWER(m.file_path) LIKE ?2
                 LIMIT 1",
                params![format!("minigames/{}", target), like_pat],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, Option<String>>(1)?,
                        r.get::<_, Option<String>>(2)?,
                        r.get::<_, Option<String>>(3)?,
                        r.get::<_, Option<String>>(4)?,
                    ))
                },
            ) {
                title = row.0;
                caption = row.1;
                thumb_path = row.2;
                related_article_id = row.3;
                related_article_title = row.4;
            }
        }

        return Ok(MinigameItem {
            filename: fname.clone(),
            title,
            extension: ext.clone(),
            size_bytes,
            item_type: ext.trim_start_matches('.').to_string(),
            source_package: "Encarta".to_string(),
            file_path: format!("minigames/{}", fname),
            caption,
            thumb_path,
            related_article_id,
            related_article_title,
        });
    }

    Err(format!("Actividad no encontrada: {}", filename))
}

fn get_minigames_as_articles(state: &State<AppState>) -> Result<Vec<ArticleSummary>, String> {
    let minigames = get_minigames(state.clone())?;
    let summaries = minigames
        .into_iter()
        .map(|m| ArticleSummary {
            id: m.filename.clone(),
            title: m.title.clone(),
            category_id: "1121541368".to_string(),
            category_name: "Juega y aprende".to_string(),
            world_id: "1121541368".to_string(),
            world_name: "Juega y aprende".to_string(),
            preview: m.caption.or_else(|| {
                Some(format!(
                    "Actividad {} • Tamaño: {:.1} KB",
                    m.extension.trim_start_matches('.').to_uppercase(),
                    m.size_bytes as f64 / 1024.0
                ))
            }),
            word_count: Some(m.size_bytes),
            has_images: true,
            has_video: false,
            has_audio: false,
            thumb_path: None,
            pack_id: "00_encarta_clasico".to_string(),
        })
        .collect();
    Ok(summaries)
}

/// Resuelve el archivo JSON de un artículo en cualquier paquete instalado dentro de packs_dir
fn find_article_json_path(
    packs_dir: &std::path::Path,
    clean_id: &str,
    db_row: Option<(String, String)>,
) -> Option<(std::path::PathBuf, String)> {
    if let Some((db_path, pack_id)) = db_row {
        let p_rel = db_path.trim().trim_start_matches('/');
        let direct = if p_rel.starts_with("packs/") {
            packs_dir.join(p_rel.trim_start_matches("packs/"))
        } else {
            packs_dir.join(&pack_id).join(p_rel)
        };
        if direct.is_file() {
            return Some((direct, pack_id));
        }
        let fallback = packs_dir.join(&pack_id).join(format!("articles/{}.json", clean_id));
        if fallback.is_file() {
            return Some((fallback, pack_id));
        }
    }

    let classic = packs_dir.join(format!("00_encarta_clasico/articles/{}.json", clean_id));
    if classic.is_file() {
        return Some((classic, "00_encarta_clasico".to_string()));
    }

    if let Ok(entries) = std::fs::read_dir(packs_dir) {
        for entry in entries.flatten() {
            let p_dir = entry.path();
            if !p_dir.is_dir() {
                continue;
            }
            let cand = p_dir.join(format!("articles/{}.json", clean_id));
            if cand.is_file() {
                let pid = p_dir
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("00_encarta_clasico")
                    .to_string();
                return Some((cand, pid));
            }
        }
    }
    None
}

/// Carga el artículo completo desde su JSON en disco (multipaquetes)
#[tauri::command]
pub fn get_article(article_id: String, state: State<AppState>) -> Result<Article, String> {
    let packs_dir = &state.packs_dir;
    let clean_id = article_id.trim().trim_matches('\'').trim_matches('"');

    let db_row = if let Ok(db) = state.db.lock() {
        db.query_row(
            "SELECT path, COALESCE(pack_id, '00_encarta_clasico') FROM articles WHERE id = ?1 LIMIT 1",
            params![clean_id],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .ok()
    } else {
        None
    };

    let (article_file, resolved_pack_id) = find_article_json_path(packs_dir, clean_id, db_row)
        .ok_or_else(|| format!("Artículo no encontrado: {}", clean_id))?;

    let content = std::fs::read_to_string(&article_file)
        .map_err(|e| format!("Error leyendo artículo: {}", e))?;

    let v: Value = serde_json::from_str(&content)
        .map_err(|e| format!("Error parseando JSON: {}", e))?;

    let pack_id = v["pack_id"]
        .as_str()
        .map(|s| s.to_string())
        .unwrap_or(resolved_pack_id);
    let pack_dir = packs_dir.join(&pack_id);
    let pack_name = read_pack_manifest(&pack_dir)
        .and_then(|m| m["name"].as_str().map(|s| s.to_string()));

    let media_refs = v["media_refs"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .map(|m| {
                    let file_rel = m["file_path"].as_str();
                    let thumb_rel = m["thumb_path"].as_str();
                    MediaRef {
                        id: m["id"].as_str().unwrap_or("").to_string(),
                        group: m["group"].as_str().map(|s| s.to_string()),
                        ticon: m["ticon"].as_str().map(|s| s.to_string()),
                        title: m["title"].as_str().unwrap_or("").to_string(),
                        caption: m["caption"].as_str().map(|s| s.to_string()),
                        credit: m["credit"].as_str().map(|s| s.to_string()),
                        file_path: file_rel.map(|p| resolve_pack_file(packs_dir, &pack_id, p)),
                        thumb_path: thumb_rel.map(|p| resolve_pack_file(packs_dir, &pack_id, p)),
                    }
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(Article {
        id: v["id"].as_str().unwrap_or(clean_id).to_string(),
        title: v["title"].as_str().unwrap_or("").to_string(),
        category_id: v["category_id"].as_str().unwrap_or("").to_string(),
        category_name: v["category_name"].as_str().unwrap_or("").to_string(),
        world_id: v["world_id"].as_str().unwrap_or("").to_string(),
        world_name: v["world_name"].as_str().unwrap_or("").to_string(),
        preview: v["preview"].as_str().map(|s| s.to_string()),
        word_count: v["word_count"].as_i64(),
        html: v["html"].as_str().unwrap_or("").to_string(),
        media_refs,
        pack_id,
        pack_name,
    })
}

/// Búsqueda de texto completo FTS5 multipaquete con snippets resaltados
#[tauri::command]
pub fn search_articles(
    query: String,
    state: State<AppState>,
) -> Result<Vec<SearchResult>, String> {
    if query.trim().is_empty() {
        return Ok(vec![]);
    }

    let db = state.db.lock().map_err(|e| e.to_string())?;
    let packs_dir = &state.packs_dir;

    let fts_query = sanitize_fts_query(&query);

    let mut stmt = db.prepare(
        "SELECT
            f.id,
            a.title,
            a.category_name,
            a.world_name,
            snippet(articles_fts, 3, '<mark>', '</mark>', '…', 20) as snippet,
            a.has_images,
            m.thumb_path,
            COALESCE(a.pack_id, '00_encarta_clasico') as pack_id
         FROM articles_fts f
         JOIN articles a ON a.id = f.id
         LEFT JOIN media m ON m.article_id = f.id AND m.thumb_path IS NOT NULL
         WHERE articles_fts MATCH ?1
           AND NOT EXISTS (
             SELECT 1 FROM pack_settings ps
             WHERE ps.pack_id = COALESCE(a.pack_id, '00_encarta_clasico') AND ps.enabled = 0
           )
         GROUP BY f.id
         ORDER BY rank
         LIMIT 50",
    ).map_err(|e| e.to_string())?;

    let results = stmt
        .query_map(params![fts_query], |row| {
            let thumb_rel: Option<String> = row.get(6)?;
            let pack_id: String = row.get(7)?;
            Ok(SearchResult {
                id: row.get(0)?,
                title: row.get(1)?,
                category_name: row.get(2)?,
                world_name: row.get(3)?,
                snippet: row.get(4)?,
                has_images: row.get::<_, i64>(5).unwrap_or(0) == 1,
                thumb_path: thumb_rel.map(|p| resolve_pack_file(packs_dir, &pack_id, &p)),
                pack_id,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(results)
}

fn sanitize_fts_query(q: &str) -> String {
    let clean: String = q
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace() || *c == 'á' || *c == 'é'
            || *c == 'í' || *c == 'ó' || *c == 'ú' || *c == 'ñ' || *c == 'ü'
            || *c == 'Á' || *c == 'É' || *c == 'Í' || *c == 'Ó' || *c == 'Ú' || *c == 'Ñ')
        .collect();
    let words: Vec<String> = clean
        .split_whitespace()
        .map(|w| format!("{}*", w))
        .collect();
    words.join(" ")
}

/// Resuelve una ruta relativa de paquete a ruta absoluta en disco
#[tauri::command]
pub fn resolve_media_path(relative_path: String, state: State<AppState>) -> Result<String, String> {
    let clean = relative_path.trim().trim_start_matches('/');
    if clean.starts_with("packs/") {
        let abs = state.packs_dir.join(clean.trim_start_matches("packs/"));
        if abs.exists() {
            return Ok(abs.to_string_lossy().to_string());
        }
    }
    let abs_classic = state.pack_dir.join(clean);
    if abs_classic.exists() {
        return Ok(abs_classic.to_string_lossy().to_string());
    }
    if let Ok(entries) = std::fs::read_dir(&state.packs_dir) {
        for entry in entries.flatten() {
            let cand = entry.path().join(clean);
            if cand.exists() {
                return Ok(cand.to_string_lossy().to_string());
            }
        }
    }
    Err(format!("Archivo multimedia no encontrado: {}", relative_path))
}

/// Devuelve artículos variados de los paquetes activos
#[tauri::command]
pub fn get_recent_articles(state: State<AppState>) -> Result<Vec<ArticleSummary>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let packs_dir = &state.packs_dir;

    let mut stmt = db.prepare(
        "SELECT a.id, a.title, a.category_id, a.category_name, a.world_id, a.world_name,
                a.preview, a.word_count, a.has_images, a.has_video, a.has_audio,
                m.thumb_path, COALESCE(a.pack_id, '00_encarta_clasico') as pack_id
         FROM articles a
         LEFT JOIN media m ON m.article_id = a.id AND m.thumb_path IS NOT NULL
         WHERE a.has_images = 1
           AND NOT EXISTS (
             SELECT 1 FROM pack_settings ps
             WHERE ps.pack_id = COALESCE(a.pack_id, '00_encarta_clasico') AND ps.enabled = 0
           )
         GROUP BY a.world_id
         ORDER BY RANDOM()
         LIMIT 10",
    ).map_err(|e| e.to_string())?;

    let articles = stmt
        .query_map([], |row| {
            let thumb_rel: Option<String> = row.get(11)?;
            let pack_id: String = row.get(12)?;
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
                thumb_path: thumb_rel.map(|p| resolve_pack_file(packs_dir, &pack_id, &p)),
                pack_id,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(articles)
}

fn find_in_dir(
    dir: &std::path::Path,
    target_exact: &str,
    target_lower: &str,
    target_stem: &str,
    ext_variants: &[&str],
) -> Option<std::path::PathBuf> {
    // 1. Chequeo directo exacto (salvo que sea audio legacy y exista .ogg en ext_variants)
    let prefer_ogg = ext_variants.first().copied() == Some("ogg");
    let exact = dir.join(target_exact);
    if exact.is_file() && (!prefer_ogg || target_lower.ends_with(".ogg")) {
        return Some(exact);
    }

    // 2. Variantes de extensión directas (ej. .ogg para .mp3 o .webp para .jpg)
    for ext in ext_variants {
        let variant = dir.join(format!("{}.{}", target_stem, ext));
        if variant.is_file() {
            return Some(variant);
        }
    }

    // 3. Lectura insensible a mayúsculas y tolerante a extensiones compatibles
    if let Ok(entries) = std::fs::read_dir(dir) {
        let mut fallback_match: Option<std::path::PathBuf> = None;
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let fname = entry.file_name().to_string_lossy().to_string();
            let fname_lower = fname.to_lowercase();
            let fname_clean = fname_lower.trim();

            if !prefer_ogg && (fname_clean == target_lower || fname_clean == target_exact.to_lowercase()) {
                return Some(p);
            }

            // Priorizar la primera variante de extensión coincidente (ej. .ogg para audio o .webp para imagen)
            if let Some(first_ext) = ext_variants.first() {
                if fname_clean == format!("{}.{}", target_stem, first_ext) {
                    return Some(p);
                }
            }

            // Coincidencia con variantes de extensión de forma insensible a mayúsculas
            for ext in ext_variants {
                if fname_clean == format!("{}.{}", target_stem, ext) {
                    if fallback_match.is_none() {
                        fallback_match = Some(p.clone());
                    }
                }
            }

            // Chequeo por stem: asegurar que la extensión del archivo encontrado sea compatible
            let stem = std::path::Path::new(&fname)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or(&fname)
                .trim()
                .to_lowercase();

            let fext = std::path::Path::new(&fname)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .trim()
                .to_lowercase();

            if stem == target_stem && (ext_variants.is_empty() || ext_variants.contains(&fext.as_str())) {
                if !prefer_ogg || fext == "ogg" {
                    return Some(p);
                } else if fallback_match.is_none() {
                    fallback_match = Some(p.clone());
                }
            }

            // Chequeo tolerante a prefijos numerados (ej. "4 Europe.swf" para "Europe.swf")
            if (fname_clean.ends_with(target_lower) || fname_clean.ends_with(&format!(" {}", target_lower)))
                && (ext_variants.is_empty() || ext_variants.contains(&fext.as_str()))
            {
                if fallback_match.is_none() {
                    fallback_match = Some(p);
                }
            }
        }
        if fallback_match.is_some() {
            return fallback_match;
        }
    }

    if exact.is_file() {
        return Some(exact);
    }

    None
}

/// Resuelve una ruta de archivo de minijuego o multimedia de forma universal,
/// probando variantes de extensión (.webp, .png, .jpg, .ogg, .mp3) y subdirectorios de actividades.
pub fn resolve_minigame_file(pack_dir: &std::path::Path, filename: &str) -> Option<std::path::PathBuf> {
    let clean = filename
        .trim()
        .trim_start_matches("minigames/")
        .trim_start_matches("media/images/")
        .trim_start_matches("media/audio/")
        .trim_start_matches("media/")
        .trim_start_matches('/');

    if clean.is_empty() {
        return None;
    }

    // Si clean ya incluye un subdirectorio (ej. "00160493/108.swf"), separar activity_id y file
    let (act_sub, base_name) = if let Some(idx) = clean.find('/') {
        (Some(&clean[..idx]), &clean[idx + 1..])
    } else {
        (None, clean)
    };

    let base_lower = base_name.to_lowercase();
    let base_stem = std::path::Path::new(base_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(base_name)
        .trim()
        .to_lowercase();

    // Generar extensiones alternativas a probar
    let current_ext = std::path::Path::new(base_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let mut ext_variants: Vec<&str> = Vec::new();
    match current_ext.as_str() {
        "jpg" | "jpeg" => {
            ext_variants.extend_from_slice(&["webp", "jpg", "jpeg", "png", "gif", "bmp"]);
        }
        "png" => {
            ext_variants.extend_from_slice(&["webp", "png", "jpg", "jpeg", "gif", "bmp"]);
        }
        "webp" => {
            ext_variants.extend_from_slice(&["webp", "png", "jpg", "jpeg", "gif", "bmp"]);
        }
        "gif" => {
            ext_variants.extend_from_slice(&["webp", "gif", "png", "jpg", "bmp"]);
        }
        "bmp" => {
            ext_variants.extend_from_slice(&["webp", "png", "jpg", "gif", "bmp"]);
        }
        "wav" | "wma" | "mp3" | "ogg" => {
            ext_variants.extend_from_slice(&["ogg", "mp3", "wav"]);
        }
        "" => {
            ext_variants.extend_from_slice(&["ogg", "mp3", "wav", "webp", "png", "jpg", "gif", "swf"]);
        }
        _ => {
            ext_variants.push(&current_ext);
        }
    }
    ext_variants.dedup();

    let is_audio = matches!(current_ext.as_str(), "ogg" | "mp3" | "wav" | "wma");
    let is_image = matches!(current_ext.as_str(), "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp");

    let minigames_dir = pack_dir.join("minigames");

    // 1. Si se especificó actividad (ej. minigames/<act>/<file>), buscar prioritariamente ahí (insensible a mayúsculas)
    if let Some(act) = act_sub {
        for cand in [act.to_string(), act.to_lowercase()] {
            let act_dir = minigames_dir.join(&cand);
            if act_dir.is_dir() {
                if let Some(found) = find_in_dir(&act_dir, base_name, &base_lower, &base_stem, &ext_variants) {
                    return Some(found);
                }
            }
        }
    }

    // 2. Si es audio, buscar en media/audio/
    if is_audio {
        let media_audio = pack_dir.join("media/audio");
        if media_audio.is_dir() {
            if let Some(found) = find_in_dir(&media_audio, base_name, &base_lower, &base_stem, &ext_variants) {
                return Some(found);
            }
        }
    }

    // 3. Si es imagen, buscar en media/images/
    if is_image {
        let media_images = pack_dir.join("media/images");
        if media_images.is_dir() {
            if let Some(found) = find_in_dir(&media_images, base_name, &base_lower, &base_stem, &ext_variants) {
                return Some(found);
            }
        }
    }

    // 2. Probar directo en minigames/
    if let Some(found) = find_in_dir(&minigames_dir, base_name, &base_lower, &base_stem, &ext_variants) {
        return Some(found);
    }

    // 3. Probar en todas las subcarpetas de minigames/<activity_id>/
    if let Ok(entries) = std::fs::read_dir(&minigames_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                if let Some(found) = find_in_dir(&p, base_name, &base_lower, &base_stem, &ext_variants) {
                    return Some(found);
                }
            }
        }
    }

    // 4. Probar en media/images/, media/audio/ y media/
    for sub in &["media/images", "media/audio", "media"] {
        let mdir = pack_dir.join(sub);
        if mdir.is_dir() {
            if let Some(found) = find_in_dir(&mdir, base_name, &base_lower, &base_stem, &ext_variants) {
                return Some(found);
            }
        }
    }

    // 5. Probar en root pack_dir
    if let Some(found) = find_in_dir(pack_dir, base_name, &base_lower, &base_stem, &ext_variants) {
        return Some(found);
    }

    None
}

/// Devuelve el contenido de texto (XML) de un archivo .iax del pack
#[tauri::command]
pub fn get_iax_content(filename: String, state: State<AppState>) -> Result<String, String> {
    let path = resolve_minigame_file(&state.pack_dir, &filename)
        .ok_or_else(|| format!("Archivo IAX no encontrado: {}", filename))?;
    std::fs::read_to_string(&path).map_err(|e| format!("Error leyendo {}: {}", filename, e))
}

/// Devuelve los bytes binarios de un archivo de minijuego (.swf, etc.)
#[tauri::command]
pub fn get_minigame_bytes(filename: String, state: State<AppState>) -> Result<Vec<u8>, String> {
    let path = resolve_minigame_file(&state.pack_dir, &filename)
        .ok_or_else(|| format!("Archivo de minijuego no encontrado: {}", filename))?;
    std::fs::read(&path).map_err(|e| format!("Error leyendo bytes de {}: {}", filename, e))
}

#[derive(serde::Serialize)]
pub struct AppInfo {
    pub app_name: String,
    pub version: String,
    pub platform: String,
    pub stack: String,
    pub pack_id: String,
    pub pack_name: String,
    pub pack_version: String,
    pub pack_installed: bool,
    pub total_articles: i64,
    pub total_categories: i64,
    pub total_minigames: i64,
    pub pack_path: String,
    pub packs_count: i64,
    pub active_packs_count: i64,
}

fn collect_installed_packs(conn: &Connection, packs_dir: &std::path::Path) -> Vec<PackInfo> {
    let mut packs = Vec::new();
    if !packs_dir.is_dir() {
        return packs;
    }

    if let Ok(entries) = std::fs::read_dir(packs_dir) {
        for entry in entries.flatten() {
            let p_dir = entry.path();
            if !p_dir.is_dir() {
                continue;
            }
            let manifest_path = p_dir.join("manifest.json");
            if !manifest_path.is_file() {
                continue;
            }
            let folder_name = p_dir
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_string();
            let manifest = read_pack_manifest(&p_dir);
            let m_ref = manifest.as_ref();

            let pack_id = m_ref
                .and_then(|v| v["pack_id"].as_str())
                .unwrap_or(&folder_name)
                .to_string();
            let raw_name = m_ref
                .and_then(|v| v["name"].as_str())
                .unwrap_or(&pack_id);
            let name = if pack_id == "00_encarta_clasico" {
                "IntiEncarta Clásico".to_string()
            } else {
                raw_name.to_string()
            };
            let version = m_ref
                .and_then(|v| v["version"].as_str())
                .unwrap_or("1.0.0")
                .to_string();
            let language = m_ref
                .and_then(|v| v["language"].as_str())
                .unwrap_or("es-ES")
                .to_string();
            let description = m_ref
                .and_then(|v| v["description"].as_str())
                .unwrap_or("")
                .to_string();
            let author = m_ref
                .and_then(|v| v["author"].as_str())
                .unwrap_or("Comunidad IntiEncarta")
                .to_string();

            let enabled = is_pack_enabled(conn, &pack_id);

            let db_articles: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM articles WHERE COALESCE(pack_id, '00_encarta_clasico') = ?1",
                    params![&pack_id],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            let db_categories: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM categories WHERE COALESCE(pack_id, '00_encarta_clasico') = ?1",
                    params![&pack_id],
                    |r| r.get(0),
                )
                .unwrap_or(0);

            let stat_articles = m_ref
                .and_then(|v| v["stats"]["total_articles_indexed"].as_i64())
                .unwrap_or(0);
            let stat_categories = m_ref
                .and_then(|v| v["stats"]["total_categories"].as_i64())
                .unwrap_or(0);

            let total_minigames = count_minigames(&p_dir);

            packs.push(PackInfo {
                is_builtin_classic: pack_id == "00_encarta_clasico",
                pack_id,
                name,
                version,
                language,
                description,
                author,
                enabled,
                total_articles: if db_articles > 0 { db_articles } else { stat_articles },
                total_categories: if db_categories > 0 { db_categories } else { stat_categories },
                total_minigames,
            });
        }
    }

    packs.sort_by(|a, b| a.pack_id.cmp(&b.pack_id));
    packs
}

/// Lista todos los paquetes de contenido instalados en packs/ con su estado activo
#[tauri::command]
pub fn get_packs(state: State<AppState>) -> Result<Vec<PackInfo>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    Ok(collect_installed_packs(&db, &state.packs_dir))
}

/// Activa o desactiva un paquete de contenido y persiste el estado en catalog.db
#[tauri::command]
pub fn toggle_pack(
    pack_id: String,
    enabled: bool,
    state: State<AppState>,
) -> Result<Vec<PackInfo>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let val = if enabled { 1_i64 } else { 0_i64 };
    db.execute(
        "INSERT INTO pack_settings (pack_id, enabled) VALUES (?1, ?2)
         ON CONFLICT(pack_id) DO UPDATE SET enabled = excluded.enabled",
        params![pack_id.trim(), val],
    )
    .map_err(|e| format!("Error actualizando estado de paquete: {}", e))?;

    Ok(collect_installed_packs(&db, &state.packs_dir))
}

/// Devuelve información de versión de la aplicación, stack nativo y estado agregado de paquetes
#[tauri::command]
pub fn get_app_info(state: State<AppState>) -> Result<AppInfo, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let packs = collect_installed_packs(&db, &state.packs_dir);

    let packs_count = packs.len() as i64;
    let active_packs: Vec<&PackInfo> = packs.iter().filter(|p| p.enabled).collect();
    let active_packs_count = active_packs.len() as i64;

    let total_articles: i64 = active_packs.iter().map(|p| p.total_articles).sum();
    let total_categories: i64 = active_packs.iter().map(|p| p.total_categories).sum();
    let total_minigames: i64 = active_packs.iter().map(|p| p.total_minigames).sum();

    let primary = packs
        .iter()
        .find(|p| p.pack_id == "00_encarta_clasico")
        .or_else(|| packs.first());

    Ok(AppInfo {
        app_name: "IntiEncarta".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH),
        stack: "Tauri v2 · Rust + TypeScript + SQLite FTS5 + Ruffle WASM".to_string(),
        pack_id: primary.map(|p| p.pack_id.clone()).unwrap_or_else(|| "00_encarta_clasico".to_string()),
        pack_name: primary.map(|p| p.name.clone()).unwrap_or_else(|| "IntiEncarta Clásico".to_string()),
        pack_version: primary.map(|p| p.version.clone()).unwrap_or_else(|| "1.0.0".to_string()),
        pack_installed: !packs.is_empty(),
        total_articles,
        total_categories,
        total_minigames,
        pack_path: state.packs_dir.to_string_lossy().to_string(),
        packs_count,
        active_packs_count,
    })
}

#[derive(serde::Serialize, Clone)]
pub struct IsoProgressPayload {
    pub percent: Option<u32>,
    pub stage: Option<String>,
    pub log_line: Option<String>,
    pub finished: bool,
    pub success: bool,
    pub error: Option<String>,
}

fn find_suggested_iso() -> String {
    let mut candidates = Vec::new();
    if let Some(home) = dirs::home_dir() {
        candidates.push(home.join("Descargas/encarta/Encarta.iso"));
        candidates.push(home.join("Descargas/Encarta.iso"));
        candidates.push(home.join("Downloads/encarta/Encarta.iso"));
        candidates.push(home.join("Downloads/Encarta.iso"));
    }
    for cand in candidates {
        if cand.is_file() {
            return cand.to_string_lossy().to_string();
        }
    }
    String::new()
}

/// Localiza recursos o scripts tanto en modo desarrollo como en paquetes instalados (AppImage, /usr/share, Flatpak)
pub fn resolve_bundled_path(app: Option<&tauri::AppHandle>, rel: &str) -> Option<std::path::PathBuf> {
    let clean_rel = rel.trim_start_matches('/');
    let mut candidates: Vec<std::path::PathBuf> = Vec::new();

    if let Some(handle) = app {
        if let Ok(res_dir) = handle.path().resource_dir() {
            candidates.push(res_dir.join(clean_rel));
            candidates.push(res_dir.join("_up_").join(clean_rel));
        }
    }

    candidates.push(std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join(clean_rel));
    candidates.push(std::path::PathBuf::from(clean_rel));
    candidates.push(std::path::PathBuf::from("/usr/share/inti-encarta").join(clean_rel));
    candidates.push(std::path::PathBuf::from("/usr/local/share/inti-encarta").join(clean_rel));
    candidates.push(std::path::PathBuf::from("/usr/lib/inti-encarta").join(clean_rel));
    candidates.push(std::path::PathBuf::from("/app/share/inti-encarta").join(clean_rel));

    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.join(clean_rel));
            candidates.push(parent.join("..").join(clean_rel));
            candidates.push(parent.join("../share/inti-encarta").join(clean_rel));
            candidates.push(parent.join("../lib/inti-encarta").join(clean_rel));
            candidates.push(parent.join("../Resources").join(clean_rel));
        }
    }

    for cand in candidates {
        if cand.exists() {
            return Some(std::fs::canonicalize(&cand).unwrap_or(cand));
        }
    }
    None
}

fn copy_dir_recursive(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        let to = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_recursive(&entry.path(), &to)?;
        } else {
            std::fs::copy(entry.path(), to)?;
        }
    }
    Ok(())
}

fn index_compiled_pack_into_db(
    conn: &Connection,
    pack_dir: &std::path::Path,
    pack_id: &str,
) -> Result<(), String> {
    let cats_path = pack_dir.join("categories.json");
    if cats_path.is_file() {
        if let Ok(raw) = std::fs::read_to_string(&cats_path) {
            if let Ok(cats) = serde_json::from_str::<Vec<Value>>(&raw) {
                for c in cats {
                    let cid = c["id"].as_str().unwrap_or("");
                    let title = c["title"].as_str().unwrap_or("");
                    let wid = c["world_id"].as_str().unwrap_or("");
                    let wname = c["world_name"].as_str().unwrap_or("");
                    let cnt = c["article_count"].as_i64().unwrap_or(0);
                    if !cid.is_empty() {
                        let _ = conn.execute(
                            "INSERT OR REPLACE INTO categories (id, title, world_id, world_name, article_count, pack_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                            params![cid, title, wid, wname, cnt, pack_id],
                        );
                    }
                }
            }
        }
    }

    let articles_dir = pack_dir.join("articles");
    if articles_dir.is_dir() {
        if let Ok(entries) = std::fs::read_dir(&articles_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.extension().and_then(|e| e.to_str()) != Some("json") {
                    continue;
                }
                let Ok(raw) = std::fs::read_to_string(&p) else { continue };
                let Ok(a) = serde_json::from_str::<Value>(&raw) else { continue };
                let aid = a["id"].as_str().unwrap_or("");
                if aid.is_empty() {
                    continue;
                }
                let title = a["title"].as_str().unwrap_or("");
                let cid = a["category_id"].as_str().unwrap_or("");
                let cname = a["category_name"].as_str().unwrap_or("");
                let wid = a["world_id"].as_str().unwrap_or("");
                let wname = a["world_name"].as_str().unwrap_or("");
                let preview = a["preview"].as_str().unwrap_or("");
                let plain = a["plain_text"].as_str().unwrap_or("");
                let words = a["word_count"].as_i64().unwrap_or(0);
                let rel_json = format!("packs/{}/articles/{}.json", pack_id, aid);

                let mrefs = a["media_refs"].as_array().cloned().unwrap_or_default();
                let has_img = mrefs.iter().any(|m| m["group"].as_str() == Some("image")) as i64;
                let has_vid = mrefs.iter().any(|m| m["group"].as_str() == Some("video")) as i64;
                let has_aud = mrefs.iter().any(|m| m["group"].as_str() == Some("audio")) as i64;

                let _ = conn.execute(
                    "DELETE FROM articles_fts WHERE id = ?1",
                    params![aid],
                );
                let _ = conn.execute(
                    "INSERT OR REPLACE INTO articles (id, title, category_id, category_name, world_id, world_name, preview, word_count, path, has_images, has_video, has_audio, pack_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                    params![aid, title, cid, cname, wid, wname, preview, words, rel_json, has_img, has_vid, has_aud, pack_id],
                );
                let _ = conn.execute(
                    "INSERT INTO articles_fts (id, title, preview, content) VALUES (?1, ?2, ?3, ?4)",
                    params![aid, title, preview, plain],
                );
                for m in mrefs {
                    let mid = m["id"].as_str().unwrap_or("");
                    if mid.is_empty() {
                        continue;
                    }
                    let mtype = m["group"].as_str().unwrap_or("image");
                    let mtitle = m["title"].as_str().unwrap_or("");
                    let mcap = m["caption"].as_str().unwrap_or("");
                    let mcred = m["credit"].as_str().unwrap_or("");
                    let mfile = m["file_path"].as_str().unwrap_or("");
                    let mthumb = m["thumb_path"].as_str().unwrap_or("");
                    let _ = conn.execute(
                        "INSERT OR REPLACE INTO media (id, article_id, media_type, title, caption, credit, file_path, thumb_path, pack_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                        params![mid, aid, mtype, mtitle, mcap, mcred, mfile, mthumb, pack_id],
                    );
                }
            }
        }
    }

    let _ = conn.execute(
        "INSERT OR IGNORE INTO pack_settings (pack_id, enabled) VALUES (?1, 1)",
        params![pack_id],
    );
    Ok(())
}

/// Inicializa automáticamente el paquete libre incluido si el usuario arranca en limpio
pub fn bootstrap_default_pack(
    app: &tauri::AppHandle,
    conn: &Connection,
    data_dir: &std::path::Path,
    packs_dir: &std::path::Path,
) {
    let default_pack_id = "01_expansion_ciencia_moderna";
    let target_pack = packs_dir.join(default_pack_id);
    if target_pack.join("manifest.json").is_file() {
        return;
    }

    // 1. Si el paquete precompilado está empaquetado en /usr/share o resource_dir, copiarlo e indexarlo rápido
    if let Some(prebuilt) = resolve_bundled_path(Some(app), &format!("packs/{}", default_pack_id)) {
        if prebuilt.join("manifest.json").is_file() {
            if copy_dir_recursive(&prebuilt, &target_pack).is_ok() {
                if let Err(err) = index_compiled_pack_into_db(conn, &target_pack, default_pack_id) {
                    log::warn!("No se pudo indexar paquete precompilado {}: {}", default_pack_id, err);
                } else {
                    log::info!("Paquete educativo base '{}' instalado automáticamente.", default_pack_id);
                }
            }
            return;
        }
    }

    // 2. En AppImage o árbol fuente con content_sources/, compilar con pack_builder.py si está disponible
    if let (Some(builder), Some(src_dir)) = (
        resolve_bundled_path(Some(app), "scripts/pack_builder.py"),
        resolve_bundled_path(Some(app), &format!("content_sources/{}", default_pack_id)),
    ) {
        if src_dir.is_dir() {
            let status = Command::new("python3")
                .arg(&builder)
                .arg(&src_dir)
                .arg("--output-dir")
                .arg(data_dir)
                .arg("--no-verify")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
            if status.map(|s| s.success()).unwrap_or(false) {
                let _ = ensure_multi_pack_schema(conn, packs_dir);
                log::info!("Paquete educativo '{}' compilado al inicio.", default_pack_id);
            }
        }
    }
}

fn resolve_extractor_script(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    resolve_bundled_path(Some(app), "scripts/extract_and_convert.py").ok_or_else(|| {
        "No se encontró scripts/extract_and_convert.py ni en el repositorio ni en el directorio de recursos.".to_string()
    })
}

/// Comprueba si catalog.db y al menos un paquete educativo están disponibles al iniciar
#[tauri::command]
pub fn check_setup_status(state: State<AppState>) -> Result<SetupStatus, String> {
    let db_path = state.data_dir.join("catalog.db");
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let packs = collect_installed_packs(&db, &state.packs_dir);
    let active_packs: Vec<String> = packs
        .iter()
        .filter(|p| p.enabled)
        .map(|p| p.pack_id.clone())
        .collect();
    let total_articles: i64 = packs.iter().filter(|p| p.enabled).map(|p| p.total_articles).sum();
    let has_classic_pack = packs.iter().any(|p| p.pack_id == "00_encarta_clasico");
    let has_any_pack = !packs.is_empty() && (total_articles > 0 || has_classic_pack);

    Ok(SetupStatus {
        db_exists: db_path.is_file(),
        has_any_pack,
        has_classic_pack,
        active_packs,
        total_articles,
        default_output_dir: state.data_dir.to_string_lossy().to_string(),
        suggested_iso_path: find_suggested_iso(),
    })
}

fn run_native_iso_picker(start_dir: &str) -> Result<Option<String>, String> {
    let prefer_kde = std::env::var("XDG_CURRENT_DESKTOP")
        .unwrap_or_default()
        .to_lowercase()
        .contains("kde");

    let has_cmd = |name: &str| {
        Command::new("which")
            .arg(name)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    };

    let pickers: Vec<&str> = if prefer_kde {
        vec!["kdialog", "zenity"]
    } else {
        vec!["zenity", "kdialog"]
    };

    for picker in pickers {
        if !has_cmd(picker) {
            continue;
        }
        let output = if picker == "kdialog" {
            Command::new("kdialog")
                .args([
                    "--getopenfilename",
                    start_dir,
                    "*.iso *.ISO|Imagen ISO de Encarta (*.iso)",
                    "--title",
                    "Seleccionar archivo ISO de Mi Primera Encarta",
                ])
                .output()
        } else {
            Command::new("zenity")
                .args([
                    "--file-selection",
                    "--title=Seleccionar archivo ISO de Mi Primera Encarta",
                    &format!("--filename={}/", start_dir.trim_end_matches('/')),
                    "--file-filter=Imágenes ISO (*.iso) | *.iso *.ISO",
                ])
                .output()
        };

        if let Ok(out) = output {
            if out.status.success() {
                let selected = String::from_utf8_lossy(&out.stdout).trim().to_string();
                return Ok(if selected.is_empty() { None } else { Some(selected) });
            } else {
                // El usuario canceló el selector nativo
                return Ok(None);
            }
        }
    }

    Err("No se detectó 'kdialog' ni 'zenity' en el sistema. Escribe la ruta del archivo .iso manualmente.".to_string())
}

/// Abre el selector gráfico nativo de archivos ISO (kdialog en KDE / zenity en GTK)
#[tauri::command]
pub fn pick_iso_file() -> Result<Option<String>, String> {
    let start_dir = dirs::home_dir()
        .map(|h| {
            let dl = h.join("Descargas");
            if dl.is_dir() {
                dl
            } else {
                h
            }
        })
        .unwrap_or_else(|| std::path::PathBuf::from("/"))
        .to_string_lossy()
        .to_string();

    run_native_iso_picker(&start_dir)
}

fn inspect_iso(iso_path: &std::path::Path) -> Result<IsoValidation, String> {
    if !iso_path.is_file() {
        return Ok(IsoValidation {
            valid: false,
            message: format!("No existe el archivo: {}", iso_path.display()),
            found_contkdc: false,
            found_msencdat: false,
            size_mb: 0,
        });
    }

    let size_bytes = std::fs::metadata(iso_path).map(|m| m.len()).unwrap_or(0);
    let size_mb = size_bytes / (1024 * 1024);

    let out = Command::new("7z")
        .arg("l")
        .arg("--")
        .arg(iso_path)
        .output()
        .map_err(|_| "No se pudo ejecutar '7z'. Instala p7zip para inspeccionar archivos ISO.".to_string())?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Ok(IsoValidation {
            valid: false,
            message: format!("El archivo no es una imagen ISO válida ({}).", stderr),
            found_contkdc: false,
            found_msencdat: false,
            size_mb,
        });
    }

    let listing = String::from_utf8_lossy(&out.stdout)
        .replace('\\', "/")
        .to_uppercase();
    let found_contkdc = listing.contains("EE/KIDS/CONTKDC.AKC");
    let found_msencdat = listing.contains("MSENCDAT.DLL");
    let valid = found_contkdc && found_msencdat;

    let message = if valid {
        format!(
            "ISO válida de Mi Primera Encarta ({} MB): EE/KIDS/CONTKDC.AKC y MSENCDAT.DLL detectados.",
            size_mb
        )
    } else {
        format!(
            "Imagen ISO incompleta ({} MB): falta {}.",
            size_mb,
            if !found_contkdc && !found_msencdat {
                "EE/KIDS/CONTKDC.AKC y MSENCDAT.DLL"
            } else if !found_contkdc {
                "EE/KIDS/CONTKDC.AKC"
            } else {
                "MSENCDAT.DLL"
            }
        )
    };

    Ok(IsoValidation {
        valid,
        message,
        found_contkdc,
        found_msencdat,
        size_mb,
    })
}

/// Valida que la imagen ISO seleccionada contenga EE/KIDS/CONTKDC.AKC y MSENCDAT.DLL
#[tauri::command]
pub fn validate_iso_file(iso_path: String) -> Result<IsoValidation, String> {
    let trimmed = iso_path.trim();
    if trimmed.is_empty() {
        return Err("Ingresa o selecciona la ruta de un archivo .iso.".to_string());
    }
    inspect_iso(std::path::Path::new(trimmed))
}

/// Ejecuta scripts/extract_and_convert.py en segundo plano emitiendo progreso vía eventos Tauri
#[tauri::command]
pub fn start_iso_import(
    iso_path: String,
    app: tauri::AppHandle,
    state: State<AppState>,
) -> Result<(), String> {
    {
        let pid_guard = state.importer_pid.lock().map_err(|e| e.to_string())?;
        if pid_guard.is_some() {
            return Err("Ya hay una importación de ISO en curso.".to_string());
        }
    }

    let iso = std::path::PathBuf::from(iso_path.trim());
    let validation = inspect_iso(&iso)?;
    if !validation.valid {
        return Err(validation.message);
    }

    let script_path = resolve_extractor_script(&app)?;
    let data_dir = state.data_dir.clone();
    let packs_dir = state.packs_dir.clone();
    let build_dir = data_dir.join("build_tmp");

    let mut child = Command::new("python3")
        .arg("-u")
        .arg(&script_path)
        .arg("--iso")
        .arg(&iso)
        .arg("--output-dir")
        .arg(&data_dir)
        .arg("--build-dir")
        .arg(&build_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Error iniciando python3: {}", e))?;

    let child_pid = child.id();
    {
        let mut pid_guard = state.importer_pid.lock().map_err(|e| e.to_string())?;
        *pid_guard = Some(child_pid);
    }

    let pid_slot = Arc::clone(&state.importer_pid);
    let app_handle = app.clone();

    std::thread::spawn(move || {
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let err_handle = std::thread::spawn(move || {
            let mut collected = Vec::new();
            if let Some(se) = stderr {
                for line in BufReader::new(se).lines().map_while(Result::ok) {
                    if !line.trim().is_empty() {
                        collected.push(line);
                    }
                }
            }
            collected
        });

        let _ = app_handle.emit(
            "iso-import-progress",
            IsoProgressPayload {
                percent: Some(2),
                stage: Some("Iniciando asistente de importación ISO...".to_string()),
                log_line: Some(format!("Ejecutando extractor sobre {}", iso.display())),
                finished: false,
                success: false,
                error: None,
            },
        );

        if let Some(so) = stdout {
            for line in BufReader::new(so).lines().map_while(Result::ok) {
                if let Some(rest) = line.strip_prefix("PROGRESS:") {
                    if let Some((pct_str, stage_str)) = rest.split_once(':') {
                        if let Ok(pct) = pct_str.trim().parse::<u32>() {
                            let _ = app_handle.emit(
                                "iso-import-progress",
                                IsoProgressPayload {
                                    percent: Some(pct),
                                    stage: Some(stage_str.trim().to_string()),
                                    log_line: None,
                                    finished: false,
                                    success: false,
                                    error: None,
                                },
                            );
                            continue;
                        }
                    }
                }
                if !line.trim().is_empty() {
                    let _ = app_handle.emit(
                        "iso-import-progress",
                        IsoProgressPayload {
                            percent: None,
                            stage: None,
                            log_line: Some(line),
                            finished: false,
                            success: false,
                            error: None,
                        },
                    );
                }
            }
        }

        let status = child.wait();
        let stderr_lines = err_handle.join().unwrap_or_default();

        if let Ok(mut guard) = pid_slot.lock() {
            *guard = None;
        }

        match status {
            Ok(exit) if exit.success() => {
                let st = app_handle.state::<AppState>();
                if let Ok(conn) = st.db.lock() {
                    let _ = ensure_multi_pack_schema(&conn, &packs_dir);
                }
                let _ = app_handle.emit(
                    "iso-import-progress",
                    IsoProgressPayload {
                        percent: Some(100),
                        stage: Some("Importación completada con éxito".to_string()),
                        log_line: Some("Paquete clásico indexado en catalog.db.".to_string()),
                        finished: true,
                        success: true,
                        error: None,
                    },
                );
            }
            Ok(exit) => {
                let tail_err = if stderr_lines.is_empty() {
                    format!("El proceso finalizó con código {:?}", exit.code())
                } else {
                    stderr_lines
                        .into_iter()
                        .rev()
                        .take(4)
                        .collect::<Vec<_>>()
                        .into_iter()
                        .rev()
                        .collect::<Vec<_>>()
                        .join("\n")
                };
                let _ = app_handle.emit(
                    "iso-import-progress",
                    IsoProgressPayload {
                        percent: None,
                        stage: Some("Importación detenida o fallida".to_string()),
                        log_line: Some(tail_err.clone()),
                        finished: true,
                        success: false,
                        error: Some(tail_err),
                    },
                );
            }
            Err(e) => {
                let msg = format!("Error esperando proceso extractor: {}", e);
                let _ = app_handle.emit(
                    "iso-import-progress",
                    IsoProgressPayload {
                        percent: None,
                        stage: Some("Error de ejecución".to_string()),
                        log_line: Some(msg.clone()),
                        finished: true,
                        success: false,
                        error: Some(msg),
                    },
                );
            }
        }
    });

    Ok(())
}

/// Cancela la importación de ISO en curso enviando SIGTERM al proceso hijo
#[tauri::command]
pub fn cancel_iso_import(state: State<AppState>) -> Result<bool, String> {
    let mut guard = state.importer_pid.lock().map_err(|e| e.to_string())?;
    if let Some(pid) = *guard {
        let _ = Command::new("kill")
            .arg("-TERM")
            .arg(pid.to_string())
            .status();
        *guard = None;
        Ok(true)
    } else {
        Ok(false)
    }
}


