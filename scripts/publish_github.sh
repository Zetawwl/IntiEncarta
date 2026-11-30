#!/usr/bin/env bash
# Script de publicación automática de IntiEncarta en GitHub (Zetawwl/IntiEncarta)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

REPO="Zetawwl/IntiEncarta"
REPO_URL="https://github.com/${REPO}.git"
TAG="v0.1.0"
RELEASE_TITLE="IntiEncarta ${TAG} — Lanzamiento inicial en Linux"

echo "=== Publicación oficial de IntiEncarta en GitHub (${REPO}) ==="

# 1. Verificar herramientas y autenticación en GitHub CLI (gh)
for cmd in git bash gh; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[ERROR] Falta la herramienta requerida: $cmd" >&2
    if [ "$cmd" = "gh" ]; then
      echo "        Instala GitHub CLI (ej. en Arch/CachyOS: sudo pacman -S github-cli) y ejecuta: gh auth login" >&2
    fi
    exit 1
  fi
done

if ! gh auth status >/dev/null 2>&1; then
  echo "[ERROR] GitHub CLI (gh) no está autenticado." >&2
  echo "        Ejecuta primero: gh auth login" >&2
  echo "        Después vuelve a ejecutar: bash scripts/publish_github.sh" >&2
  exit 1
fi

# Verificar que no haya cambios sin confirmar antes de construir y etiquetar
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "[ERROR] Hay cambios sin confirmar en el repositorio Git." >&2
  echo "        Haz git commit primero para que el Release coincida exactamente con HEAD." >&2
  exit 1
fi

# 2. Recompilar el .AppImage actualizado
echo "[*] Recompilando el paquete .AppImage actualizado..."
bash "$ROOT_DIR/packaging/appimage/build_appimage.sh"

BUNDLE_DIR="$ROOT_DIR/src-tauri/target/release/bundle/appimage"
APPIMAGE_FILE="$(find "$BUNDLE_DIR" -maxdepth 1 -type f -name '*.AppImage' | head -n 1 || true)"
if [ -z "$APPIMAGE_FILE" ] || [ ! -f "$APPIMAGE_FILE" ]; then
  echo "[ERROR] No se encontró ningún archivo .AppImage en $BUNDLE_DIR" >&2
  exit 1
fi
APPIMAGE_NAME="$(basename "$APPIMAGE_FILE")"
echo "[+] AppImage listo para publicar: $APPIMAGE_NAME"

# 3. Crear el repositorio público en GitHub si aún no existe, configurar origin y subir master
if ! gh repo view "$REPO" >/dev/null 2>&1; then
  echo "[*] Creando repositorio público en GitHub: ${REPO}..."
  gh repo create "$REPO" \
    --public \
    --description "Enciclopedia educativa interactiva, modular y offline nativa para Linux (Tauri v2 + Rust + SQLite FTS5 + Ruffle WASM)"
else
  echo "[*] El repositorio remoto ${REPO} ya existe."
fi

if git remote get-url origin >/dev/null 2>&1; then
  CURRENT_ORIGIN="$(git remote get-url origin)"
  if [ "$CURRENT_ORIGIN" != "$REPO_URL" ]; then
    echo "[*] Actualizando remoto origin -> ${REPO_URL}"
    git remote set-url origin "$REPO_URL"
  fi
else
  echo "[*] Configurando remoto origin -> ${REPO_URL}"
  git remote add origin "$REPO_URL"
fi

echo "[*] Configurando credenciales git con gh y subiendo rama master..."
gh auth setup-git >/dev/null 2>&1 || true
git push -u origin master

# 4. Crear o actualizar el Release v0.1.0 con notas claras en español y adjuntar el .AppImage
NOTES_FILE="$(mktemp)"
trap 'rm -f "$NOTES_FILE"' EXIT

cat > "$NOTES_FILE" <<EOF
# IntiEncarta ${TAG} — Lanzamiento inicial en Linux

**IntiEncarta** es una enciclopedia educativa interactiva, modular y *offline-first* nativa para **Linux** (Wayland y X11), construida con arquitectura *clean-room* en **Tauri v2 (Rust)**, **TypeScript/Vite**, **SQLite FTS5** y **Ruffle WebAssembly**.

## Novedades destacadas de ${TAG}
- **Portada e interfaz nativa en Linux:** 10 mundos temáticos ilustrados, explorador de 2 paneles, búsqueda instantánea **SQLite FTS5** con fragmentos resaltados y visor de artículos con galería, audio \`.ogg\` y video \`.webm\`.
- **Actividades interactivas y minijuegos:** Reproducción de animaciones Flash (\`.swf\`) con **Ruffle WASM** y motores nativos para actividades de arrastrar/encajar (\`DragDrop\`), emparejamiento (\`MatchGame\`), recorridos 360° y diapositivas (\`SlideShowControl\`), tableros (\`BGAControl\`), comparativas (\`CrossFadeControl\`) y capas zoom (\`ZFLControl\`).
- **Motor multipaquete + expansión libre incluida:** Incluye el paquete original **Ciencia y Tecnología Moderna** (Programación, Robótica, Astronomía y Ecología) y la herramienta **Pack Builder** (\`scripts/pack_builder.py\`) con soporte opcional TTS (\`piper\` / \`espeak-ng\`).
- **Asistente gráfico ISO Importer (\`#/setup\`):** Permite convertir legalmente desde una copia personal en imagen \`.iso\` hacia formatos abiertos locales en \`~/.local/share/inti-encarta/\` sin requerir privilegios \`root\`.
- **Controles de escritorio:** Escala HiDPI (\`90%–125%\` + \`Ctrl + +/-\`), volumen independiente para multimedia y minijuegos, y comprobación directa de actualizaciones desde **Configuración**.

## Descarga e instalación rápida (AppImage x86_64)
\`\`\`bash
chmod +x ${APPIMAGE_NAME}
./${APPIMAGE_NAME}
\`\`\`

> **Nota legal:** Este proyecto no distribuye archivos ni imágenes \`.iso\` propietarias de Microsoft. Para usar el contenido clásico debes aportar tu propia copia personal mediante el asistente gráfico incluido.
EOF

if gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
  echo "[*] El Release ${TAG} ya existe; actualizando notas y subiendo ${APPIMAGE_NAME}..."
  gh release edit "$TAG" --repo "$REPO" --title "$RELEASE_TITLE" --notes-file "$NOTES_FILE"
  gh release upload "$TAG" "$APPIMAGE_FILE" --repo "$REPO" --clobber
else
  echo "[*] Creando Release ${TAG} en ${REPO} y subiendo ${APPIMAGE_NAME}..."
  gh release create "$TAG" "$APPIMAGE_FILE" \
    --repo "$REPO" \
    --target master \
    --title "$RELEASE_TITLE" \
    --notes-file "$NOTES_FILE"
fi

echo "[+] ¡Publicación completada! Revisa: https://github.com/${REPO}/releases/tag/${TAG}"
