// src-tauri/src/lib.rs — Lógica principal: estado, comandos Tauri y base de datos

mod db;
mod commands;

use std::sync::{Arc, Mutex};
use rusqlite::Connection;
use tauri::Manager;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub data_dir: std::path::PathBuf,
    pub packs_dir: std::path::PathBuf,
    pub pack_dir: std::path::PathBuf,
    pub importer_pid: Arc<Mutex<Option<u32>>>,
}

/// Resuelve rutas multimedia de cualquier paquete activo dentro de `~/.local/share/inti-encarta/packs/`
fn resolve_protocol_asset(packs_dir: &std::path::Path, clean_req: &str) -> std::path::PathBuf {
    let classic_dir = packs_dir.join("00_encarta_clasico");
    let clean = clean_req.trim_start_matches('/');

    // Evitar path traversal
    if clean.split('/').any(|seg| seg == "..") {
        return classic_dir.join("__invalid__");
    }

    // 1. Ruta explícita con prefijo packs/<pack_id>/... (ej. packs/01_expansion_ciencia_moderna/media/...)
    if let Some(pos) = clean.find("packs/") {
        let after_packs = &clean[pos + "packs/".len()..];
        let direct = packs_dir.join(after_packs);
        if direct.is_file() {
            return direct;
        }
        if let Some((pack_id, rel)) = after_packs.split_once('/') {
            let p_dir = packs_dir.join(pack_id);
            if p_dir.is_dir() {
                if let Some(found) = commands::resolve_minigame_file(&p_dir, rel) {
                    return found;
                }
            }
        }
    }

    // 2. Ruta que inicia directamente con <pack_id>/...
    if let Some((first, rest)) = clean.split_once('/') {
        let candidate_pack = packs_dir.join(first);
        if candidate_pack.is_dir() {
            let direct = candidate_pack.join(rest);
            if direct.is_file() {
                return direct;
            }
        }
    }

    // 3. Ruta relativa en el paquete clásico (retrocompatibilidad media/ui/..., media/images/..., etc.)
    let classic_file = classic_dir.join(clean);
    if classic_file.is_file() {
        return classic_file;
    }
    if let Some(found) = commands::resolve_minigame_file(&classic_dir, clean) {
        return found;
    }

    // 4. Buscar en cualquier otro paquete instalado dentro de packs_dir
    if let Ok(entries) = std::fs::read_dir(packs_dir) {
        for entry in entries.flatten() {
            let p_dir = entry.path();
            if !p_dir.is_dir() || p_dir == classic_dir {
                continue;
            }
            let direct = p_dir.join(clean);
            if direct.is_file() {
                return direct;
            }
            if let Some(found) = commands::resolve_minigame_file(&p_dir, clean) {
                return found;
            }
        }
    }

    // 5. Fallback absoluto restringido dentro de packs_dir
    let abs = std::path::PathBuf::from("/").join(clean);
    if abs.starts_with(packs_dir) && abs.is_file() {
        return abs;
    }

    classic_file
}

/// Decodificador de percent-encoding sin dependencias externas
fn percent_decode(s: &str) -> String {
    let mut bytes = Vec::new();
    let mut chars = s.as_bytes().iter().copied();
    while let Some(b) = chars.next() {
        if b == b'%' {
            if let (Some(h1), Some(h2)) = (chars.next(), chars.next()) {
                if let Ok(val) = u8::from_str_radix(std::str::from_utf8(&[h1, h2]).unwrap_or(""), 16) {
                    bytes.push(val);
                    continue;
                }
            }
        }
        bytes.push(b);
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    // Ruta canónica de paquetes para el custom protocol inti://
    let protocol_packs_dir = dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("/home/zetawwl/.local/share"))
        .join("inti-encarta/packs");

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        // Protocolo nativo inti:// multipaquete para servir recursos locales a WebKit2GTK
        .register_uri_scheme_protocol("inti", move |_app, request| {
            let path_str = request.uri().path();
            let decoded = percent_decode(path_str);
            let resolved_path = resolve_protocol_asset(&protocol_packs_dir, &decoded);

            match std::fs::read(&resolved_path) {
                Ok(data) => {
                    let mime = match resolved_path.extension().and_then(|e| e.to_str()).unwrap_or("") {
                        "webp" => "image/webp",
                        "png" => "image/png",
                        "jpg" | "jpeg" => "image/jpeg",
                        "gif" => "image/gif",
                        "svg" => "image/svg+xml",
                        "ogg" | "oga" => "audio/ogg",
                        "wav" => "audio/wav",
                        "mp3" => "audio/mpeg",
                        "webm" => "video/webm",
                        "mp4" => "video/mp4",
                        "json" => "application/json",
                        "swf" => "application/x-shockwave-flash",
                        "iax" | "xml" => "application/xml; charset=utf-8",
                        "wasm" => "application/wasm",
                        _ => "application/octet-stream",
                    };
                    tauri::http::Response::builder()
                        .header(tauri::http::header::CONTENT_TYPE, mime)
                        .header(tauri::http::header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .header("Cache-Control", "public, max-age=86400")
                        .body(data)
                        .unwrap()
                }
                Err(err) => {
                    log::warn!("inti:// fallo al leer {:?}: {}", resolved_path, err);
                    tauri::http::Response::builder()
                        .status(tauri::http::StatusCode::NOT_FOUND)
                        .header(tauri::http::header::CONTENT_TYPE, "text/plain")
                        .header(tauri::http::header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .body(format!("Archivo no encontrado: {:?}", resolved_path).into_bytes())
                        .unwrap()
                }
            }
        })
        .setup(|app| {
            // Ruta canónica de la base de datos y del pack de contenido
            let data_dir = dirs::data_dir()
                .expect("No se pudo obtener XDG_DATA_HOME")
                .join("inti-encarta");
            let db_path = data_dir.join("catalog.db");
            let packs_dir = data_dir.join("packs");
            let pack_dir = packs_dir.join("00_encarta_clasico");

            std::fs::create_dir_all(&packs_dir)
                .expect("Error creando directorio base de paquetes inti-encarta");

            let conn = Connection::open(&db_path)
                .expect("Error abriendo o creando catalog.db");

            // Optimizaciones de SQLite para lecturas frecuentes
            conn.execute_batch("
                PRAGMA journal_mode=WAL;
                PRAGMA cache_size=-16000;
                PRAGMA temp_store=MEMORY;
                PRAGMA mmap_size=268435456;
            ").unwrap();

            commands::ensure_multi_pack_schema(&conn, &packs_dir)
                .expect("Error inicializando esquema de base de datos");

            commands::bootstrap_default_pack(app.handle(), &conn, &data_dir, &packs_dir);

            app.manage(AppState {
                db: Mutex::new(conn),
                data_dir,
                packs_dir,
                pack_dir,
                importer_pid: Arc::new(Mutex::new(None)),
            });

            log::info!("IntiEncarta iniciado — Base de datos en {:?}", db_path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_worlds,
            commands::get_categories,
            commands::get_articles_for_category,
            commands::get_articles_for_world,
            commands::get_article,
            commands::search_articles,
            commands::get_recent_articles,
            commands::resolve_media_path,
            commands::get_minigames,
            commands::get_minigame_by_filename,
            commands::get_iax_content,
            commands::get_minigame_bytes,
            commands::get_app_info,
            commands::get_packs,
            commands::toggle_pack,
            commands::check_setup_status,
            commands::pick_iso_file,
            commands::validate_iso_file,
            commands::start_iso_import,
            commands::cancel_iso_import,
        ])
        .run(tauri::generate_context!())
        .expect("Error iniciando IntiEncarta");
}
