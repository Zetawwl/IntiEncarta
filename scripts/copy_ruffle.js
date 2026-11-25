// scripts/copy_ruffle.js — Copia los binarios de Ruffle de node_modules a public/ruffle
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, "../node_modules/@ruffle-rs/ruffle");
const destDir = path.resolve(__dirname, "../public/ruffle");

if (!fs.existsSync(srcDir)) {
  console.log("Aviso: @ruffle-rs/ruffle no está instalado en node_modules");
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });

for (const file of fs.readdirSync(srcDir)) {
  if (file.endsWith(".js") || file.endsWith(".wasm")) {
    const srcPath = path.join(srcDir, file);
    const destPath = path.join(destDir, file);
    if (!fs.existsSync(destPath) || fs.statSync(srcPath).mtimeMs > fs.statSync(destPath).mtimeMs) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log("✓ Activos de Ruffle sincronizados en public/ruffle");
