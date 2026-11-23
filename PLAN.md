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

### Fase 1: Ingeniería Inversa y Extracción de Recursos [COMPLETADA]
1. [x] Montar la ISO en Linux e inventariar extensiones y tamaños de archivo.
2. [x] Probar extracción estándar con `7z x`, `cabextract` y `extract_chmLib`.
3. [x] Analizar cabeceras binarias y descompresión de `.AKC` (" CKA" / Huffman Dict) con `MSENCDAT.DLL` en C nativo (`scripts/decompress_akc.c`).
4. [x] Escribir el script automatizado `extract_and_convert.py` que extrae todo sin root y ejecuta `ffmpeg` en lote.

### Fase 2: Motor de Indexación y Sistema de Paquetes [COMPLETADA]
1. [x] Implementar el generador de `manifest.json` y `categories.json` con los 10 mundos y 61 subcategorías.
2. [x] Crear el generador de base de datos SQLite + índice FTS5 (`catalog.db`) con tokenizer `unicode61`.
3. [x] Extracción y conversión completa de todo el acervo educativo hacia `~/.local/share/inti-encarta/packs/00_encarta_clasico/`:
   - 749 artículos en JSON estructurado con HTML5 limpio y texto plano.
   - 6,719 imágenes y miniaturas convertidas a formato `.webp`.
   - 59 videos infantiles convertidos a formato abierto `.webm`.
   - 175 pistas de audio y narraciones convertidas a `.ogg`.
   - 1,011 animaciones y actividades interactivas (.swf, .dcr, .cct, .iax) inventariadas.
   - 0 enlaces multimedia rotos verificados.

### Fase 3: Prototipo del Motor Gráfico e Interfaz (MVP) [SIGUIENTE HITO]
1. Configurar el proyecto en el stack elegido (Godot 4 o Tauri).
2. Implementar Pantalla Principal Ilustrada (los 10 mundos temáticos).
3. Implementar Visor de Artículos (texto HTML5, galería multimedia con zoom, audio y video nativo).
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
- **Fase 1 — Extracción e Ingeniería Inversa: CERRADA Y COMPLETADA (100%).**
- **Fase 2 — Motor de Indexación y Sistema de Paquetes: CERRADA Y COMPLETADA (100%).**
- **Fase 3 — Prototipo del Motor Gráfico e Interfaz (MVP): EN COMIENZO.**

### Métricas Oficiales de la Extracción Completa (`~/.local/share/inti-encarta/`)
- **Artículos:** 749 artículos completos (100% de Mi Primera Encarta) en JSON y HTML5 semántico limpio (`packs/00_encarta_clasico/articles/*.json`).
- **Imágenes:** 6,719 fotos, diagramas y miniaturas convertidos a `.webp`.
- **Videos:** 59 videos infantiles convertidos a `.webm` (VP8/Vorbis).
- **Audio:** 175 narraciones y pistas de sonido convertidas a `.ogg` (Vorbis).
- **Interactivos:** 1,011 archivos (.swf, .dcr, .cct, .iax) inventariados en `minigames/inventory.json`.
- **Integridad:** 0 enlaces rotos (100% de referencias multimedia resueltas y verificadas).
- **Catálogo FTS5:** Base de datos `catalog.db` en SQLite 3 con tablas `categories`, `articles`, `media` y virtual table `articles_fts` con tokenizer `unicode61`.

### Decisiones tomadas
- Nombre del proyecto: **IntiEncarta**.
- Arquitectura *clean-room* nativa en Linux.
- Separación estricta entre motor y paquetes de contenido (`/packs/` + SQLite FTS5).
- **Alcance de extracción:** estrictamente `EE/KIDS/` y recursos referenciados en `KIDSCD.INI`/`CATALOG.KDC`. No se extrajo `EE/ENCARTA/`.
- **Sin `sudo mount -o loop`:** pipeline 100% en espacio de usuario (`7z`, `ffmpeg`, Python y C helper nativo).
- Formatos destino estandarizados: SQLite FTS5 + JSON; WebP (imágenes); WebM (video); OGG (audio); SWF/IAX/DCR (minijuegos).

### Hitos técnicos completados
1. **Descompresor C de contenedores `.AKC` (`scripts/decompress_akc.c`):**
   - Mapeo de `MSENCDAT.DLL` en `0x45480000` con hooking de IAT para funciones de memoria y sincronización.
   - Descompresión total de `CONTKDC.AKC` (23.41 MB XML) y `DATAKDC.AKC` (227.19 MB metadatos) en ~4 segundos.
2. **Pipeline de Extracción y Conversión (`scripts/extract_and_convert.py`):**
   - Automatización completa: extracción ISO $\rightarrow$ descompresión AKC $\rightarrow$ desempaquetado EIT $\rightarrow$ conversión multimedia $\rightarrow$ inventario de interactivos $\rightarrow$ base de datos FTS5 $\rightarrow$ verificación de integridad.
3. **Limpieza del espacio de trabajo:**
   - Carpetas temporales `build/` y `temp_extract/` eliminadas tras la extracción exitosa a `~/.local/share/inti-encarta/`.

### Bloqueos activos
- Ninguno. Las Fases 1 y 2 están concluidas con éxito total.

### Próximo paso inmediato (Fase 3: MVP)
1. Definir la decisión final de stack para el MVP:
   - **Opción A — Godot Engine 4:** fidelidad en escenarios ilustrados 2D animados y transiciones.
   - **Opción B — Tauri (Rust + Web/HTML5):** ligereza extrema, renderizado nativo de texto largo HTML5 y minijuegos en Canvas.
2. Configurar la estructura del proyecto según la opción elegida.
3. Conectar la interfaz con `~/.local/share/inti-encarta/catalog.db` para poblar la pantalla de inicio con los 10 mundos y el buscador FTS5.

### Archivos/estado del repo
- Código fuente en Git: `scripts/decompress_akc.c` y `scripts/extract_and_convert.py`.
- Documentación y contexto: `PLAN.md`, `AGENTS.md`, `.gitignore`, `.opencode/skills/`.
- Cero archivos propietarios de Microsoft o multimedia en Git.
