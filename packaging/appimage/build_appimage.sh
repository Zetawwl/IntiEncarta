#!/usr/bin/env bash
# Script reproducible para generar el AppImage autocontenido de IntiEncarta en Linux
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

echo "=== IntiEncarta AppImage Builder (v0.1.0) ==="

# Compatibilidad obligatoria con glibc / binutils modernos en Arch Linux / CachyOS
export NO_STRIP=true

# Verificar dependencias de compilación mínimas
for cmd in node npm cargo python3 ffmpeg; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[ERROR] Falta la herramienta requerida: $cmd" >&2
    exit 1
  fi
done

if [ ! -d node_modules ]; then
  echo "[*] Instalando dependencias Node..."
  npm ci
fi

echo "[*] Copiando motor Ruffle WASM y compilando frontend Vite..."
npm run build

echo "[*] Verificando compilación de AppImage con Tauri v2 (NO_STRIP=true)..."
npx tauri build --bundles appimage

BUNDLE_DIR="$ROOT_DIR/src-tauri/target/release/bundle/appimage"
echo "[+] AppImage generado en:"
ls -lh "$BUNDLE_DIR"/*.AppImage 2>/dev/null || echo "Revisa $BUNDLE_DIR"
