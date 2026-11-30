# IntiEncarta (`v0.1.0`)

**IntiEncarta** es una enciclopedia educativa interactiva, modular y *offline-first* nativa para **Linux** (Wayland y X11), construida con arquitectura *clean-room* sobre **Tauri v2 (Rust)**, **TypeScript/Vite**, **SQLite FTS5** y **Ruffle WebAssembly**.

> **Nota legal importante:** Este repositorio contiene únicamente el código fuente del motor, herramientas CLI de conversión, recetas de empaquetado Linux y contenido educativo libre creado desde cero (`content_sources/01_expansion_ciencia_moderna/`). **No incluye** ni distribuye archivos extraídos ni imágenes `.iso` propietarias de *Microsoft Mi Primera Encarta*.

---

## Características principales

- **Portada interactiva y 10 mundos temáticos:** Navegación clásica con emblema oficial *IntiEncarta* (sol Inti y hojas verdes), menú de subcategorías ampliado al pasar el ratón y explorador de dos columnas.
- **Visor de artículos enriquecido:** Lectura centrada, galería lateral con visor ampliado (*lightbox*), reproducción de audio `.ogg` y video `.webm` con formatos abiertos.
- **Motor multipaquete con SQLite FTS5:** Búsqueda instantánea con fragmentos resaltados sobre todos los paquetes activos y gestión de paquetes instalados desde el modal de **Configuración**.
- **Actividades interactivas y minijuegos (Ruffle WASM + motores nativos):** Emulación en memoria (`Uint8Array`) mediante protocolo nativo `inti://` y motores nativos para actividades de arrastrar/encajar (`DragDrop`), emparejamiento (`MatchGame`), diapositivas/panoramas 360° (`SlideShowControl`), tablero con dado (`BGAControl`), transiciones comparativas (`CrossFadeControl`) y capas zoom (`ZFLControl`).
- **Asistente gráfico de importación ISO (`#/setup`):** Selector nativo de archivos (`kdialog`/`zenity`), validación estructural (`EE/KIDS/CONTKDC.AKC` y `MSENCDAT.DLL`), barra de progreso en tiempo real y cancelación segura sin necesidad de privilegios `root`.
- **Pulido UX para escritorio:** Controles de volumen independientes (**Multimedia / Artículos**, **Juegos y Actividades** y **Silenciar todo**), selector de escala HiDPI (`90%`, `100%`, `110%`, `125%`) y atajos `Ctrl + +`, `Ctrl + -`, `Ctrl + 0`.
- **Pack Builder (`scripts/pack_builder.py`):** Conversor CLI de carpetas Markdown + multimedia local hacia paquetes modulares `.webp` / `.ogg` / `.webm` indexados automáticamente en `catalog.db`, con soporte opcional `--tts` (`piper` / `espeak-ng`).

---

## Requisitos en Linux

### Para ejecutar o importar tu ISO clásica
- **Sistema:** Linux (x86_64) con `webkit2gtk-4.1`, `gtk3`, `libsoup3`, `sqlite`, `ffmpeg`, `7zip` (`7z`), `libmspack`, `gcc` (soporte `-m32` / `lib32-glibc` para descompresión `.AKC`) y `python3`.
- **Opcional:** `zenity` o `kdialog` (selector gráfico nativo de `.iso`), `rsvg-convert` o `imagemagick` (rasterización de diagramas SVG en `pack_builder.py`), `piper` o `espeak-ng` (narración TTS automática).

### Para compilar desde código fuente
- **Rust / Cargo** (`>= 1.70`), **Node.js / npm**.

---

## Cómo compilar y empaquetar

### 1. Desarrollo o compilación directa con Tauri v2

```bash
npm install
npm run build
npx tauri build
```

### 2. Generar AppImage autocontenido

Incluye `NO_STRIP=true` para compatibilidad con distribuciones modernas basadas en Arch Linux / CachyOS:

```bash
./packaging/appimage/build_appimage.sh
```

El archivo `.AppImage` se generará en `src-tauri/target/release/bundle/appimage/`.

### 3. Instalar en Arch Linux / CachyOS (`PKGBUILD`)

```bash
cd packaging/arch
makepkg -si
```

Esto compila el binario release en `/usr/bin/inti-encarta`, instala el lanzador `.desktop`, los iconos `hicolor`, los scripts auxiliares y precompila el paquete educativo libre `01_expansion_ciencia_moderna` en `/usr/share/inti-encarta/packs/`.

### 4. Flatpak

El manifiesto se encuentra en [`packaging/flatpak/org.intiencarta.app.yml`](packaging/flatpak/org.intiencarta.app.yml) sobre `org.gnome.Platform` (WebKitGTK 4.1) con permisos XDG mínimos (`--filesystem=xdg-data/inti-encarta:create`).

---

## Cómo importar legalmente tu ISO clásica

1. Inicia **IntiEncarta**. Si no hay paquetes instalados se abrirá automáticamente el **Asistente de Instalación** (también accesible en cualquier momento desde **Configuración → Importar ISO clásica / Reinstalar paquete base**).
2. Selecciona tu copia personal de la imagen `.iso` de *Mi Primera Encarta* con el selector nativo o escribe su ruta.
3. Pulsa **Verificar** y luego **Comenzar importación**. Los recursos convertidos a estándares abiertos se guardarán localmente en `~/.local/share/inti-encarta/packs/00_encarta_clasico/`.

---

## Cómo crear nuevos paquetes educativos (`Pack Builder`)

Organiza una carpeta fuente con un archivo `pack.json`, imágenes/audios/videos y artículos en Markdown con frontmatter YAML o JSON (puedes usar como plantilla [`content_sources/01_expansion_ciencia_moderna/`](content_sources/01_expansion_ciencia_moderna/pack.json)):

```bash
python3 scripts/pack_builder.py content_sources/01_expansion_ciencia_moderna
```

Opcionalmente, añade `--tts` para generar narraciones de audio `.ogg` automáticas si dispones de `piper` (modelo `.onnx`) o `espeak-ng`:

```bash
python3 scripts/pack_builder.py mi_nuevo_paquete/ --tts
```

El paquete se compilará en `~/.local/share/inti-encarta/packs/<pack_id>/` y se indexará en `~/.local/share/inti-encarta/catalog.db` sin sobrescribir los paquetes existentes.
