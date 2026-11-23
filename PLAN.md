# PROYECTO: IntiEncarta — Remaster Nativo en Linux de "Mi Primera Encarta"

## 1. VISIÓN GENERAL Y OBJETIVOS
- **Objetivo principal:** Crear una reimplementación nativa (arquitectura *clean-room* de código abierto) de *Microsoft Mi Primera Encarta* (*Encarta Kids*) compatible con el kernel de Linux (Wayland/X11 y PipeWire/PulseAudio).
- **Filosofía:** 100% gratuito, de código abierto (GPLv3 o MIT para el motor), funcionamiento *offline-first* y de uso estrictamente educativo.
- **Extensibilidad:** Motor completamente desacoplado de los datos. Permite agregar nuevas materias, artículos actualizados, audios y minijuegos mediante carpetas modulares ("Content Packs") sin recompilar el programa.

---

## 2. RESTRICCIONES LEGALES Y DISTRIBUCIÓN
1. El repositorio público **NUNCA** debe contener archivos extraídos de la ISO original ni enlaces de descarga directa a la ISO.
2. El repositorio contiene únicamente el **código fuente del motor**, los **scripts de extracción/conversión** y los **paquetes educativos nuevos creados desde cero**.
3. **Asistente de primer inicio:** Al ejecutar IntiEncarta por primera vez en Linux, solicitará al usuario la ruta de su propia imagen `.iso` (o carpeta de instalación) de *Mi Primera Encarta* para extraer y convertir los recursos localmente en su equipo.

---

## 3. ARQUITECTURA TÉCNICA Y STACK TECNOLÓGICO
- **Opciones de Stack (Pendiente de decisión final del usuario):**
  - **Opción A — Godot Engine 4 (GDScript / C#):** Ideal para fidelidad visual de escenarios ilustrados animados, transiciones fluidas y minijuegos 2D con aceleración por hardware.
  - **Opción B — Tauri (Backend en Rust + Frontend Web/HTML5/CSS/JS):** Binario muy ligero, excelente manejo de texto enriquecido para artículos largos, SQLite directo en Rust y minijuegos en HTML5 Canvas.
- **Base de datos:** **SQLite 3** con extensión **FTS5** (*Full-Text Search*) para búsquedas instantáneas.
- **Rutas estándar en Linux (XDG Base Directory):**
  - Datos extraídos y paquetes instalados: `~/.local/share/inti-encarta/packs/`
  - Base de datos indexada: `~/.local/share/inti-encarta/catalog.db`
  - Configuración y progreso de juegos del usuario: `~/.config/inti-encarta/profile.json`

---

## 4. MAPEO Y CONVERSIÓN DE FORMATOS LEGACY A ESTÁNDARES ABIERTOS

| Tipo de Recurso | Formato Original (Windows 2000s) | Formato Destino (Linux Nativo) | Herramienta de Conversión |
| :--- | :--- | :--- | :--- |
| Contenedores | `.its`, `.chm`, `.cab`, `.enc`, `.dll` | Estructura de carpetas + `.json` | `7z`, `cabextract`, `chmlib`, Python (`struct`) |
| Artículos / Textos | Texto propietario / HTML antiguo / RTF | JSON estructurado + HTML5 limpio | Python (`BeautifulSoup`, `chardet`) |
| Imágenes / Mapas | `.bmp`, `.wmf`, `.emf`, `.jpg` | `.webp` (fotos) / `.png` o `.svg` (ilustraciones) | `ffmpeg`, `imagemagick`, `libwmf` |
| Audio / Narraciones | `.wma`, `.wav` (ADPCM), `.mid` | `.ogg` (Vorbis/Opus) | `ffmpeg`, `timidity` (para MIDI) |
| Video / Animaciones | `.wmv`, `.avi`, `.swf` (Flash), `.dir` | `.webm` (VP9/Opus) o `.mp4` (H.264) | `ffmpeg` |

---

## 5. ESTRUCTURA MODULAR DE PAQUETES DE CONTENIDO (`/packs/`)

```text
~/.local/share/inti-encarta/packs/
├── 00_encarta_clasico/          <-- Generado localmente desde la ISO del usuario
│   ├── manifest.json
│   ├── categories.json
│   ├── articles/
│   ├── media/
│   │   ├── images/
│   │   ├── audio/
│   │   └── video/
│   └── minigames/
└── 01_expansion_ciencia_moderna/ <-- Paquete nuevo creado por la comunidad/usuario
    ├── manifest.json
    ├── categories.json
    ├── articles/
    └── media/
```

---

## 6. PLAN DE TRABAJO DETALLADO (7 FASES)

### Fase 1: Ingeniería Inversa y Extracción de Recursos
1. Montar la ISO en Linux (`sudo mount -o loop encarta.iso /mnt/iso`) e inventariar extensiones y tamaños de archivo.
2. Probar extracción estándar con `7z x`, `cabextract` y `extract_chmLib`.
3. Analizar cabeceras binarias de archivos propietarios no estándar (`.its`, `.enc`, `.wtr`) usando `file`, `binwalk`, `hexdump` y scripts en Python.
4. Escribir el script automatizado `extract_and_convert.py` que extraiga todo y ejecute `ffmpeg` en lote.

### Fase 2: Motor de Indexación y Sistema de Paquetes
1. Implementar el validador de `manifest.json`.
2. Crear el generador de base de datos SQLite + índice FTS5.
3. Permitir fusión de categorías entre el paquete clásico y paquetes nuevos.

### Fase 3: Prototipo del Motor Gráfico e Interfaz (MVP)
1. Configurar el proyecto en el stack elegido (Godot 4 o Tauri).
2. Implementar Pantalla Principal Ilustrada (mundos/áreas temáticas).
3. Implementar Visor de Artículos (texto, galería con zoom, audio Read-Aloud y video).
4. Implementar barra de búsqueda global (FTS5) e historial de navegación.

### Fase 4: Recreación de Minijuegos y Actividades Interactivas
1. Listar los minijuegos originales presentes en la ISO.
2. Definir una interfaz modular de minijuegos basada en JSON/escenas.
3. Reprogramar los minijuegos principales usando los gráficos y audios extraídos.

### Fase 5: Herramientas de Creación y Expansión Educativa
1. Crear herramienta CLI o gráfica ("Pack Builder") para convertir Markdown + multimedia en un paquete válido para `/packs/`.
2. Desarrollar el primer paquete de expansión moderno (Programación Básica, Robótica, Astronomía actual, Ecología).
3. Integrar soporte opcional para TTS local (como Piper TTS) para narraciones automáticas.

### Fase 6: Asistente de Instalación (ISO Importer) y Pulido UX
1. Integrar el script de la Fase 1 en una pantalla de bienvenida gráfica ("Selecciona tu ISO para comenzar").
2. Añadir barra de progreso, escalado HiDPI y controles de volumen independientes.

### Fase 7: Empaquetado y Distribución en Linux
1. Generar **AppImage** autocontenido.
2. Crear manifiesto **Flatpak** y **`PKGBUILD`** para Arch Linux (AUR).

---

## 7. ESTADO ACTUAL DEL PROYECTO (BITÁCORA DE CONTEXTO)

### Fase actual
**Fase 1 — Extracción e Ingeniería Inversa: COMPLETADA.**
**Fase 2 — Motor de Indexación y Sistema de Paquetes: INICIADA Y OPERATIVA.**

Pipeline definitivo automatizado implementado en `scripts/extract_and_convert.py` y `scripts/decompress_akc.c`. Prueba real ejecutada con éxito (`--limit 10`), generando el paquete `00_encarta_clasico` y el índice SQLite FTS5 `catalog.db` con cero enlaces multimedia rotos.

### Decisiones tomadas
- Nombre del proyecto: **IntiEncarta**.
- Arquitectura *clean-room* nativa en Linux.
- Separación estricta entre motor y paquetes de contenido (`/packs/` + SQLite FTS5).
- **Alcance de extracción (Fase 1):** solo `EE/KIDS/` + archivos de `CONTENT/` referenciados por `KIDSCD.INI`/`CATALOG.KDC`. **No** extraer `EE/ENCARTA/`.
- **Sin `sudo mount -o loop`:** uso de `7z` rootless y llamadas a `ffmpeg` para que el pipeline sea 100% integrable en el asistente de instalación de la Fase 6.
- Formatos destino estandarizados: SQLite FTS5 + JSON; WebP (fotos e ilustraciones); WebM (video); OGG (audio); SWF/IAX/DCR (minijuegos).

### ISO identificada
- `Microsoft Encarta Biblioteca Premium 2009 — Español` (`L09EXLRD1`), UDF, creada 2008-06-08.
- Ruta local (solo lectura): `/home/zetawwl/Descargas/encarta/Encarta.iso` (2,239,125,504 bytes).

### Hitos técnicos completados
1. **Descompresor C de contenedores `.AKC` (`scripts/decompress_akc.c`):**
   - Compila con `gcc -m32 -O2` y carga `MSENCDAT.DLL` directamente en Linux 32-bit sin Wine.
   - Descomprime los 749 bloques de `CONTKDC.AKC` (23.41 MB XML UTF-8 limpio) y los 7,270 bloques de `DATAKDC.AKC` (227.19 MB metadatos) en ~4 segundos.
2. **Pipeline de Extracción y Conversión (`scripts/extract_and_convert.py`):**
   - Soporta `--iso`, `--output-dir` (default `~/.local/share/inti-encarta/`), `--limit N` y `--workers W`.
   - Limpieza semántica de XML hacia HTML5 semántico (`<section>`, `<h2>`, `<p>`, `<strong>`, `<em>`, `<ul>`, `<li>`, `<blockquote>`) y texto plano limpio para búsqueda.
   - Conversión multimedia automatizada en paralelo (`multiprocessing`): imágenes y miniaturas a `.webp`, video Kids (`.wmv`) a `.webm`, audio (`.wma`) a `.ogg`.
   - Extracción e inventario de minijuegos interactivos (`.swf`, `.dcr`, `.cct`, `.iax`) hacia `minigames/inventory.json` (1,011 interactivos catalogados).
   - Generación de `manifest.json` y `categories.json` con la jerarquía completa de los 10 mundos temáticos y 61 subcategorías.
   - Base de datos `catalog.db` en SQLite 3 con tablas `categories`, `articles`, `media` y tabla virtual `articles_fts` con tokenizer `unicode61`.
3. **Prueba de Verificación Real (`--limit 10`):**
   - Ejecutada en `./build/inti-encarta-test/`.
   - Artículos clave verificados: "La respiración y los pulmones" (`1121538642`) y "Las flores y la polinización" (`1121538643`).
   - 109 enlaces multimedia verificados: **0 rotos**, todos los archivos `.webp`, `.webm` y `.ogg` generados con tamaño no nulo.
   - Búsquedas FTS5 validadas ("pulmones", "flores", "alveolos", "corazón", "polinización").

### Bloqueos activos
- Ninguno en Fase 1/Fase 2. El pipeline está probado y listo para la extracción total.

### Próximo paso inmediato
- Ejecutar la extracción completa hacia `~/.local/share/inti-encarta/` (749 artículos y todos sus medios) tras autorización del usuario.
- Decidir el stack definitivo para el MVP de la Fase 3 (Opción A: Godot 4 vs Opción B: Tauri / Rust + Frontend Web).

### Archivos/estado del repo
- Código fuente en Git: `scripts/decompress_akc.c` y `scripts/extract_and_convert.py`.
- Ignorados en `.gitignore`: binarios compilados, `*.dll`, `*.akc`, `*.eit`, `*.kdc`, `build/`, `temp_extract/`.
- Ningún archivo propietario extraído de la ISO se sube al repositorio Git.
