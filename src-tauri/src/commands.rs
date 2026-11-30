// src-tauri/src/commands.rs — Comandos Tauri invocables desde el frontend

use crate::db::*;
use crate::AppState;
use rusqlite::params;
use serde_json::Value;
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
                // Mundo sin artículos directos (ej: "Juega y aprende")
                let cat_count: i64 = db
                    .query_row(
                        "SELECT COUNT(*) FROM categories WHERE world_id = ?1",
                        params![world_id],
                        |r| r.get(0),
                    )
                    .unwrap_or(0);

                let art_count = if *world_id == "1121541368" {
                    count_minigames(&state.pack_dir)
                } else {
                    0
                };

                let (icon, color) = world_meta(world_id);
                worlds.push(World {
                    id: world_id.to_string(),
                    name: world_name_fallback(world_id).to_string(),
                    article_count: art_count,
                    category_count: cat_count,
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
    let clean_id = world_id.trim().trim_matches('\'').trim_matches('"');
    let mut stmt = db
        .prepare(
            "SELECT id, title, world_id, world_name, article_count
             FROM categories
             WHERE world_id = ?1
             ORDER BY title",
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
    1011
}

/// Devuelve resúmenes de artículos para una subcategoría o un mundo temático
#[tauri::command]
pub fn get_articles_for_category(
    category_id: String,
    state: State<AppState>,
) -> Result<Vec<ArticleSummary>, String> {
    let clean_id = category_id.trim().trim_matches('\'').trim_matches('"');

    // Si se consulta el mundo "Juega y aprende" (1121541368), servir directamente los minijuegos
    if clean_id == "1121541368" {
        return get_minigames_as_articles(&state);
    }

    let db = state.db.lock().map_err(|e| e.to_string())?;
    let pack_dir = &state.pack_dir;

    let mut stmt = db
        .prepare(
            "SELECT a.id, a.title, a.category_id, a.category_name, a.world_id, a.world_name,
                    a.preview, a.word_count, a.has_images, a.has_video, a.has_audio,
                    m.thumb_path
             FROM articles a
             LEFT JOIN media m ON m.article_id = a.id AND m.thumb_path IS NOT NULL
             WHERE a.category_id = ?1 OR a.world_id = ?1
             GROUP BY a.id
             ORDER BY a.title",
        )
        .map_err(|e| e.to_string())?;

    let articles: Vec<ArticleSummary> = stmt
        .query_map(params![clean_id], |row| {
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
        })
        .collect();
    Ok(summaries)
}

/// Carga el artículo completo desde su JSON en disco
#[tauri::command]
pub fn get_article(article_id: String, state: State<AppState>) -> Result<Article, String> {
    let pack_dir = &state.pack_dir;
    let clean_id = article_id.trim().trim_matches('\'').trim_matches('"');
    let article_file = pack_dir.join(format!("articles/{}.json", clean_id));

    if !article_file.exists() {
        return Err(format!("Artículo no encontrado: {:?}", article_file));
    }

    let content = std::fs::read_to_string(&article_file)
        .map_err(|e| format!("Error leyendo artículo: {}", e))?;

    let v: Value = serde_json::from_str(&content)
        .map_err(|e| format!("Error parseando JSON: {}", e))?;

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
                        file_path: file_rel.map(|p| {
                            pack_dir.join(p).to_string_lossy().to_string()
                        }),
                        thumb_path: thumb_rel.map(|p| {
                            pack_dir.join(p).to_string_lossy().to_string()
                        }),
                    }
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(Article {
        id: v["id"].as_str().unwrap_or(&clean_id).to_string(),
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

/// Resuelve una ruta relativa del paquete a ruta absoluta
#[tauri::command]
pub fn resolve_media_path(relative_path: String, state: State<AppState>) -> Result<String, String> {
    let abs = state.pack_dir.join(&relative_path);
    if abs.exists() {
        Ok(abs.to_string_lossy().to_string())
    } else {
        Err(format!("Archivo multimedia no encontrado: {}", relative_path))
    }
}

/// Devuelve artículos variados para la pantalla de inicio
#[tauri::command]
pub fn get_recent_articles(state: State<AppState>) -> Result<Vec<ArticleSummary>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let pack_dir = &state.pack_dir;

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
}

/// Devuelve información de versión de la aplicación, stack nativo y estado del paquete instalado
#[tauri::command]
pub fn get_app_info(state: State<AppState>) -> Result<AppInfo, String> {
    let pack_dir = &state.pack_dir;
    let manifest_path = pack_dir.join("manifest.json");
    let manifest: Option<Value> = std::fs::read_to_string(&manifest_path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok());

    let (db_articles, db_categories) = if let Ok(db) = state.db.lock() {
        let arts: i64 = db
            .query_row("SELECT COUNT(*) FROM articles", [], |r| r.get(0))
            .unwrap_or(0);
        let cats: i64 = db
            .query_row("SELECT COUNT(*) FROM categories", [], |r| r.get(0))
            .unwrap_or(0);
        (arts, cats)
    } else {
        (0, 0)
    };

    let m_ref = manifest.as_ref();
    let pack_id = m_ref
        .and_then(|v| v["pack_id"].as_str())
        .unwrap_or("00_encarta_clasico")
        .to_string();
    let pack_name = m_ref
        .and_then(|v| v["name"].as_str())
        .unwrap_or("Paquete clásico")
        .to_string();
    let pack_version = m_ref
        .and_then(|v| v["version"].as_str())
        .unwrap_or("1.0.0")
        .to_string();
    let stat_articles = m_ref
        .and_then(|v| v["stats"]["total_articles_indexed"].as_i64())
        .unwrap_or(0);
    let stat_categories = m_ref
        .and_then(|v| v["stats"]["total_categories"].as_i64())
        .unwrap_or(0);
    let total_minigames = count_minigames(pack_dir);

    Ok(AppInfo {
        app_name: "IntiEncarta".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH),
        stack: "Tauri v2 · Rust + TypeScript + SQLite FTS5 + Ruffle WASM".to_string(),
        pack_id,
        pack_name,
        pack_version,
        pack_installed: manifest_path.exists() && db_articles > 0,
        total_articles: if db_articles > 0 { db_articles } else { stat_articles },
        total_categories: if db_categories > 0 { db_categories } else { stat_categories },
        total_minigames,
        pack_path: pack_dir.to_string_lossy().to_string(),
    })
}


