// src-tauri/src/lib.rs — Lógica principal: estado, comandos Tauri y base de datos

mod db;
mod commands;

use std::sync::Mutex;
use rusqlite::Connection;
use tauri::Manager;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub pack_dir: std::path::PathBuf,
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

    // Ruta canónica del pack de contenido para el custom protocol inti://
    let protocol_pack_dir = dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("/home/zetawwl/.local/share"))
        .join("inti-encarta/packs/00_encarta_clasico");

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        // Protocolo nativo inti:// para servir recursos multimedia locales directamente a WebKit2GTK
        .register_uri_scheme_protocol("inti", move |_app, request| {
            let path_str = request.uri().path();
            let decoded = percent_decode(path_str);
            let clean = decoded.trim_start_matches('/');

            // Extraer parte relativa si la ruta incluía el prefijo completo del pack
            let relative = if let Some(pos) = clean.find("packs/00_encarta_clasico/") {
                &clean[pos + "packs/00_encarta_clasico/".len()..]
            } else {
                clean
            };

            let file_path = protocol_pack_dir.join(relative);
            let resolved_path = if file_path.exists() && file_path.is_file() {
                file_path
            } else if let Some(found) = commands::resolve_minigame_file(&protocol_pack_dir, relative) {
                found
            } else {
                let abs = std::path::PathBuf::from("/").join(clean);
                if abs.exists() && abs.is_file() {
                    abs
                } else {
                    file_path
                }
            };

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
            let pack_dir = data_dir.join("packs/00_encarta_clasico");

            if !db_path.exists() {
                return Err(format!(
                    "No se encontró catalog.db en {:?}. \
                     Ejecuta primero scripts/extract_and_convert.py para importar tu ISO.",
                    db_path
                ).into());
            }

            let conn = Connection::open(&db_path)
                .expect("Error abriendo catalog.db");

            // Optimizaciones de SQLite para lecturas frecuentes
            conn.execute_batch("
                PRAGMA journal_mode=WAL;
                PRAGMA cache_size=-16000;
                PRAGMA temp_store=MEMORY;
                PRAGMA mmap_size=268435456;
            ").unwrap();

            app.manage(AppState {
                db: Mutex::new(conn),
                pack_dir,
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
        ])
        .run(tauri::generate_context!())
        .expect("Error iniciando IntiEncarta");
}
