// src-tauri/src/main.rs — Punto de entrada del binario Tauri
// Prevents console window on Windows in release mode
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    inti_encarta_lib::run()
}
