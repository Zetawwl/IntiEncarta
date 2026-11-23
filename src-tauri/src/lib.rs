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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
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

            // Registrar el protocolo asset para servir multimedia local
            // Tauri v2 con feature "protocol-asset" maneja esto automáticamente
            // desde tauri.conf.json > security > assetProtocol

            log::info!("IntiEncarta iniciado — Base de datos en {:?}", db_path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_worlds,
            commands::get_categories,
            commands::get_articles_for_category,
            commands::get_article,
            commands::search_articles,
            commands::get_recent_articles,
            commands::resolve_media_path,
        ])
        .run(tauri::generate_context!())
        .expect("Error iniciando IntiEncarta");
}
