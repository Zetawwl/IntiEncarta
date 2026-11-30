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

### Fase 3: Prototipo del Motor Gráfico e Interfaz (MVP) [COMPLETADA]
1. [x] Configurar el proyecto en el stack elegido (Tauri v2 + Rust + Vite/TypeScript).
2. [x] Implementar Pantalla Principal Ilustrada (los 10 mundos temáticos con iconos originales y estética clásica a 100vh).
3. [x] Implementar Visor de Artículos (texto HTML5, galería multimedia con zoom, audio nativo OGG y video WebM).
4. [x] Implementar barra de búsqueda global (FTS5) e historial de navegación atrás/adelante.
5. [x] Conectar los 1,011 recursos interactivos de `minigames/inventory.json` en la interfaz.

### Fase 4: Recreación de Minijuegos y Actividades Interactivas [COMPLETADA]
1. [x] Inspeccionar la arquitectura interna de los 228 archivos `.iax` e identificar sus 6 motores base (`SlideShowControl`, `DragDrop`, `MatchGame`, `BGAControl`, `CrossFadeControl`, `ZFLControl`).
2. [x] Analizar la estructura de los 783 archivos Flash `.swf` (Flash 3 a 7, AS1/AS2) y configurar el protocolo nativo `inti://`.
3. [x] Integrar Ruffle (WebAssembly) en el frontend para ejecutar las animaciones y juegos `.swf` nativamente en Linux.
4. [x] Implementar reproductor modal interactivo `MinigamePlayerModal` con soporte para `.swf`, `.iax` (motor nativo para `MatchGame`, visualizador de panoramas para `SlideShowControl`, tableros conceptuales para `DragDrop`) y `.dcr`.
5. [x] Hacer clicables todas las tarjetas de "Juega y aprende" y conectar filtros por áreas de actividades (Explora el mundo, Juegos de palabras, Naturaleza en acción, etc.).
6. [x] Pulir motores interactivos nativos adicionales para arrastrar elementos (`DragDrop`), emparejar (`MatchGame`) y tableros con dados (`BGAControl`).

### Fase 5: Herramientas de Creación y Expansión Educativa [COMPLETADA]
1. [x] Crear herramienta CLI o gráfica ("Pack Builder") para convertir Markdown + multimedia en un paquete válido para `/packs/` (`scripts/pack_builder.py`).
2. [x] Desarrollar el primer paquete de expansión moderno (Programación Básica, Robótica, Astronomía actual, Ecología) en `content_sources/01_expansion_ciencia_moderna/`.
3. [x] Integrar soporte opcional para TTS local (como Piper TTS o `espeak-ng`) para narraciones automáticas y soporte multipaquete en backend/frontend.

### Fase 6: Asistente de Instalación (ISO Importer) y Pulido UX [COMPLETADA]
1. [x] Integrar el script de la Fase 1 en una pantalla de bienvenida gráfica ("Selecciona tu ISO para comenzar") (`SetupWizardView.ts`, comandos Rust sin crates externos `check_setup_status`, `pick_iso_file`, `validate_iso_file`, `start_iso_import`, `cancel_iso_import`).
2. [x] Añadir barra de progreso en tiempo real (`PROGRESS:<pct>:<etapa>` + eventos `iso-import-progress`), escalado HiDPI (`90%–125%` + atajos `Ctrl + +`/`-`/`0`) y controles de volumen independientes (`Multimedia / Artículos` vs `Juegos y Actividades` + `Mute`).

### Fase 7: Empaquetado y Distribución en Linux [COMPLETADA]
1. [x] Generar juego completo de iconos oficiales de **IntiEncarta** en `src-tauri/icons/` (`32x32.png`, `64x64.png`, `128x128.png`, `128x128@2x.png`, `icon.png`, `icon.ico`, `icon.icns`) y `packaging/inti-encarta.svg`, configurando `bundle.resources` y resolución de rutas dev/instalado (`resource_dir()` y `/usr/share/inti-encarta/`) en Rust.
2. [x] Generar receta de **AppImage** autocontenido (`packaging/appimage/build_appimage.sh` + `tauri.conf.json` con `NO_STRIP=true`).
3. [x] Crear manifiesto **Flatpak** (`packaging/flatpak/org.intiencarta.app.yml`), metadatos `.desktop`/`metainfo.xml`, **`PKGBUILD`** para Arch Linux / CachyOS (`packaging/arch/PKGBUILD`) y documentación `README.md`.

---

## 7. ESTADO ACTUAL DEL PROYECTO (BITÁCORA DE CONTEXTO)

### Fase actual
- **Fase 1 — Extracción e Ingeniería Inversa: CERRADA Y COMPLETADA (100%).**
- **Fase 2 — Motor de Indexación y Sistema de Paquetes: CERRADA Y COMPLETADA (100%).**
- **Fase 3 — Prototipo del Motor Gráfico e Interfaz (MVP): CERRADA Y COMPLETADA (100%).**
- **Fase 4 — Recreación y Reproducción de Minijuegos y Actividades Interactivas: CERRADA Y COMPLETADA (100%).**
- **Fase 5 — Herramientas de Creación y Expansión Educativa: CERRADA Y COMPLETADA (100%).**
- **Fase 6 — Asistente de Instalación (ISO Importer) y Pulido UX: CERRADA Y COMPLETADA (100%).**
- **Fase 7 — Empaquetado y Distribución en Linux (`v0.1.0`): CERRADA Y COMPLETADA (100%).**

### Métricas Oficiales de la Extracción Completa (`~/.local/share/inti-encarta/`)
- **Artículos:** 749 artículos completos (100% de Mi Primera Encarta) en JSON y HTML5 semántico limpio (`packs/00_encarta_clasico/articles/*.json`).
- **Imágenes:** 6,719 fotos, diagramas y miniaturas convertidos a `.webp`.
- **Videos:** 59 videos infantiles convertidos a `.webm` (VP8/Vorbis).
- **Audio:** 952 pistas de narración y efectos de sonido en `.ogg` (Vorbis) en `media/audio/` y `minigames/` (100% de los 952 .wma convertidos con ffmpeg; 100% de cobertura sobre las 725 pistas de audio de las actividades .iax).
- **Interactivos:** 1,011 archivos (.swf, .dcr, .cct, .iax) inventariados en `minigames/inventory.json`.
- **Integridad:** 0 enlaces rotos (100% de referencias multimedia y de interactivos resueltas y verificadas).
- **Catálogo FTS5:** Base de datos `catalog.db` en SQLite 3 con tablas `categories`, `articles`, `media` y virtual table `articles_fts` con tokenizer `unicode61`.

### Decisiones tomadas
- Nombre del proyecto: **IntiEncarta**.
- Arquitectura *clean-room* nativa en Linux.
- Separación estricta entre motor y paquetes de contenido (`/packs/` + SQLite FTS5).
- **Alcance de extracción:** estrictamente `EE/KIDS/` y recursos referenciados en `KIDSCD.INI`/`CATALOG.KDC`. No se extrajo `EE/ENCARTA/`.
- **Sin `sudo mount -o loop`:** pipeline 100% en espacio de usuario (`7z`, `ffmpeg`, Python y C helper nativo).
- Formatos destino estandarizados: SQLite FTS5 + JSON; WebP (imágenes); WebM (video); OGG (audio); SWF/IAX/DCR (minijuegos).
- **Reproducción de interactivos (Fase 4):**
  - Para los 783 `.swf`: **Ruffle WebAssembly** integrado en frontend con carga vía `inti://` y fallback por comando Tauri RPC binario (`get_minigame_bytes`).
  - Para los 228 `.iax`: motor nativo HTML5/TypeScript modular con renderizadores dedicados para `MatchGame`, `SlideShowControl`, `DragDrop` y `BGAControl`.

### Hitos técnicos completados
1. **Descompresor C de contenedores `.AKC` (`scripts/decompress_akc.c`):**
   - Mapeo de `MSENCDAT.DLL` en `0x45480000` con hooking de IAT para funciones de memoria y sincronización.
   - Descompresión total de `CONTKDC.AKC` (23.41 MB XML) y `DATAKDC.AKC` (227.19 MB metadatos) en ~4 segundos.
2. **Pipeline de Extracción y Conversión (`scripts/extract_and_convert.py`):**
   - Automatización completa: extracción ISO $\rightarrow$ descompresión AKC $\rightarrow$ desempaquetado EIT $\rightarrow$ conversión multimedia $\rightarrow$ inventario de interactivos $\rightarrow$ base de datos FTS5 $\rightarrow$ verificación de integridad.
3. **Limpieza del espacio de trabajo:**
   - Carpetas temporales `build/` y `temp_extract/` eliminadas tras la extracción exitosa a `~/.local/share/inti-encarta/`.
4. **Completado de Fase 3 (MVP Tauri v2 Nativo en Linux):**
   - Portada fiel a 100vh sin scroll con ondas curvas dorado/naranja, barra superior verde lima brillante `#76c800`, tarjetas de los 10 mundos temáticos.
   - Visor HTML5 semántico de artículos con audio OGG nativo, video WebM y lightbox de imágenes.
   - Búsqueda global FTS5 con snippets resaltados.
5. **Fase 4: Reproductor de Minijuegos y Motores Universales Nativos (Overhaul Global):**
   - **Extracción multimedia global y cobertura récord:** Se extrajeron todos los paquetes `.EIT` de la ISO (`SWKDC.EIT`, `SWQUIZ.EIT`, `SWSHARED.EIT`, `SWALLDSK.EIT`, `SWDLX*.EIT`, `SWSTD*.EIT`, `MDSTD*.EIT`), alcanzando una cobertura de recursos en disco de **99.90% (4,183 de 4,187 referencias multimedia encontradas)** y **99.69% de actividades .iax con 100% de recursos resueltos (1,280 de 1,284)**.
   - **Gráficos originales de la interfaz (THUMBKDC.EIT y ENCARTAR.DLL):** Extracción y conversión de las 10 ilustraciones clásicas de los mundos (`0015af80.gsm`..`001607f2.gsm`) a WebP/PNG transparente y WebP animado (`_anim.webp`), más de 750 iconos y bitmaps en `media/ui/icons/` y fondos de 1024×600 (`_bg.webp`).
   - **Portada HomeView y NavBar con arte original:** Reemplazo de emojis por las ilustraciones auténticas (globo terráqueo, tigre, matraz, ábaco, balón, faraón, sociedad, pluma, paleta, bloques A X Z) con hover animado interactivo en `initHomeEvents()`, conservando estrictamente 100vh sin scroll.
   - **Filtrado limpio y curado editorial de "Juega y aprende":** Organización en pestañas: *🎮 Actividades Principales (228)* (actividades maestras completas con títulos auténticos en español para el 100% de ellas), *⚡ Animaciones Flash (783)*, *🛠️ Sub-recursos técnicos* y *Todos los archivos*. Las 8 áreas de actividades Encarta actúan como filtros temáticos instantáneos junto con el buscador en vivo.
   - **Motor `DragDrop` con soporte de fichas vectoriales SWF:** Renderizado directo en Ruffle dentro de las fichas de la bandeja con `pointer-events: none` (ej. formas verbales "hablé", "venceré" en `00174d9e.iax`), supresión de números crudos de fallback e inserción de la ficha gráfica resuelta en las casillas del tablero.
   - **Depuración automática de hotspots placeholder:** Detección y descarte transparente de etiquetas plantilla sin contenido pedagógico ("New Caption", "Slide caption title", `action="static"` sin audio ni texto) como en `00102e00.iax`, eliminando botones fantasma.
   - **Encuadre exacto y diferenciación VR 360° vs Ilustración Interactiva:** Distinción estricta (`slide.isVr === true` para recorridos panorámicos con rotación continua; `Ilustración interactiva` para láminas 2D como `00126a43.iax` "Ciudades romanas"). Relación de aspecto idéntica al escenario (`aspect-ratio: stageW / stageH`) para anular franjas negras desfasadas, coordenadas de pines con `clamp(3%, left, 95%)` y panel desacoplado `#hotspot-detail-panel` al pie para lectura clara sin solapamientos.
   - **Resolvedor universal en Rust (`commands.rs`):** Búsqueda multivariante insensible a mayúsculas/minúsculas, con tolerancia a variantes de formato (`.webp`, `.jpg`, `.png`, `.gif`, `.bmp`, `.ogg`, `.mp3`, `.wav`, `.swf`), búsqueda recursiva en subcarpetas de actividad (`minigames/<id>/`, `media/`) y supresión de prefijos numéricos de archivo.
   - **Ruffle WebAssembly con aislamiento de base:** Se inyecta `base: "inti://localhost/minigames/${actId}/"` en todas las invocaciones en memoria de Ruffle para permitir que `loadMovie` resuelva sub-clips dependientes sin fallos.
   - **Motor `MatchGame` universal:** Soporte simultáneo para texto e **imágenes** (`.jpg`, `.webp`) en `topbucket` y `bottombucket` (resolviendo actividades visuales como `001604b9.iax` flores), botones de audio con reproducción nativa y fallback inteligente para evitar cualquier botón vacío.
   - **Motor `BGAControl` con paradas culturales reales:** Extracción de destinos desde `<dialogs><dialog>` en el XML (ej. Valle de los Reyes, Sahara, Serengeti, Kalahari, etc.) integrados a lo largo del tablero de 16 casillas con tarjetas educativas de descubrimiento y sonido de dados/acierto.
   - **Síntesis sonora nativa con Web Audio API:** Generación procedural de acordes de acierto (`playChime(true)`), tonos suaves de error (`playChime(false)`), tirada de dados (`playDiceSound()`) y reproductor de archivos de pronunciación (`playAudioFile`).
   - **Resolución de 5 patrones de bugs globales en actividades interactivas:**
     1. *Validación por categoría/grupo en `DragDrop` (`00127cec.iax` "¿Ave o mamífero?"):* Agrupación automática por solapamiento de cajas delimitadoras `hotarea` (`Math.hypot < 80`), asignando un `groupId` a las casillas de un mismo corral/zona. Cualquier ficha válida del grupo (ej. Mamíferos vs Aves) encaja en cualquier hueco disponible de su zona.
     2. *Audio nativo con Blob URL y botones destacados en `MatchGame` (`0015a883.iax` "¡Sonidos de animales!"):* Eliminación de etiquetas placeholder `"Elemento 1"` reemplazadas por botones prominentes con icono 🔊 (`"▶ Escuchar sonido 1"`). Audio reproducido vía `Blob` URL (`URL.createObjectURL`) con bytes de `api.getMinigameBytes` sorteando limitaciones de WebKit2GTK con `inti://`.
     3. *Animaciones Flash vectoriales prioritarias en `SlideShowControl` (`00126a43.iax` "Una ciudad romana"):* Detección de archivos `.swf` reales asociados al escenario o diapositiva y renderizado en vivo mediante Ruffle WebAssembly antes de acudir a capturas estáticas.
     4. *Alineación geométrica exacta de hotspots y dropzones:* Uso estricto de las dimensiones del lienzo original de Encarta (`stagewidth`/`stageheight` de `<iaigame>` para DragDrop y `<imagewidth>`/`<imageheight>` para diapositivas) y lectura de `<leaderline><origin>` para situar los pines de información con precisión milimétrica sobre las ilustraciones.
     5. *Generación de miniaturas reales en tarjetas de actividades:* Extracción automática en Rust (`commands.rs` con `extract_first_image_from_iax`) de la primera imagen válida de cada archivo `.iax` (`<image>`, `<bgimage>`, `<thumb>`), resolviendo miniaturas auténticas para actividades como `00127cec.iax` y `001604b9.iax`.
   6. **Cierre Definitivo de los Motores Interactivos y Corrección del Router de Vistas:**
      - **Validación mágica antes de invocar Ruffle:** Comprobación estricta de cabecera (`FWS`, `CWS`, `ZWS`) con `isSwfMagicBytes` y detección MIME de imagen con `detectImageMime` en `MinigamePlayerModal.ts`. Elimina errores `Invalid SWF` en actividades con recursos estáticos o XML (`0016f348.iax`), renderizándolos nativamente vía Blob URL.
      - **Superposición interactiva de hotspots sobre Ruffle (`0017272e.iax`):** Capa HTML5 con `pointer-events: auto` y `z-index` superior sobre canvas Ruffle configurado con `wmode: "transparent"`, con reproducción inmediata de audio y panel de descripción al pulsar cada pin.
      - **Tableros `BGAControl` legibles con imágenes auténticas (`00174d78.iax`):** Carga de miniaturas reales en casillas y modales de descubrimiento cultural vía protocolo `inti://`, tipografía y `word-wrap: break-word` ajustados a 2 líneas para visualización completa sin recortes.
      - **Limpieza de micro-clips Flash en "Juega y aprende":** Clasificación de archivos `.swf` menores a 10 KB como sub-recursos técnicos auxiliares, conservando en la pestaña "Animaciones Flash" exclusivamente los clips y animaciones completos y autónomos.
      - **Desmontaje y aislamiento limpio en el Router de Vistas (`main.ts` / `router.ts`):** Secuencia de navegación atómica con guardia `navSeq`, limpieza estricta de `viewEl.innerHTML`, cierre automático de modales y lightboxes (`closeMinigameModal`) en cada cambio de ruta y estilos estándar para `.home-view` sin superposiciones.
   7. **Resolución Masiva de Recursos Multimedia y Motor de Audio/VR Nativo:**
      - **Conversión masiva de 952 pistas de audio a OGG:** Se identificó que las pistas extraídas de Encarta estaban en formato `.wma` no soportado por WebKit2GTK en Linux. Se convirtieron masivamente los 952 archivos `.wma` a `.ogg` (Vorbis) con `ffmpeg` en hilos paralelos y se sincronizaron con `media/audio/`, logrando **100% de cobertura (725 de 725 audios de actividades .iax presentes y jugables)**.
      - **Reproductor de audio universal y MIME sniffing:** Sniffing de bytes mágicos (`detectAudioMime`) en `MinigamePlayerModal.ts` para determinar con precisión el tipo MIME (`audio/ogg`, `audio/mpeg`, `audio/wav`), reproducción vía Blob URL nativo (`new Audio(blobUrl)`) y soporte unificado en `MatchGame`, `DragDrop`, `SlideShowControl` y `BGAControl` con notificaciones no invasivas (`showAudioToast`).
      - **Resolución total de imágenes (2,293 referencias):** 100% de imágenes resueltas en disco. Mecanismo de multi-reintento con fallback (`onerror`) entre `minigames/<id>/`, `media/images/` y `minigames/` en fichas de `DragDrop`, tarjetas de `MatchGame` y casillas de `BGAControl`.
      - **Recorridos panorámicos VR 360° en escenario completo de 460px:** Eliminación de restricciones de `aspect-ratio` basadas en el strip desenrollado (`1000/150`) que aplastaban el visor en una franja estrecha; ajuste global con `height: 460px; min-height: 460px; display: block;` para visualización panorámica completa y rotación esférica fluida en Ruffle.
   8. **Fidelidad Visual Clásica (`referencias_visuales/`) y Reparación Multimedia Global (Cierre Fase 4):**
      - **Barra superior (`NavBar.ts` + `SearchBar.ts`):** Barra verde lima degradada fiel al original con botones circulares 3D (Inicio amarillo-verde con casita, Atrás naranja, Adelante verde compacto), etiqueta externa `Buscar` + píldora blanca con flecha verde y emblema `Mi Primera Encarta` con hoja verde en vistas interiores.
      - **Portada interactiva (`HomeView.ts`):** Tarjetas amarillas con borde verde lima y arte original integrado sin marcos extra; logotipo clásico `Mi primera Encarta` en el centro y menú azul interactivo al pasar el ratón con las subcategorías e iconos originales (`src/utils/categoryIcons.ts`).
      - **Explorador de 2 paneles (`WorldView.ts`, `CategoryView.ts`, Juega y aprende):** Barra lateral azul curva con iconos originales y selector de flecha oscura, más cuadrícula limpia sobre fondo blanco con miniaturas cuadradas y los 9 ámbitos de actividades de Encarta.
      - **Visor de artículos y vista integrada de juegos (`ArticleView.ts`, `MinigamePlayerModal.ts`, `router.ts`, `commands.rs`):** En `ArticleView`, columna izquierda de medios con insignias `+` (lightbox + botón `Contempla las imágenes`) y mano púrpura (actividades interactivas); nueva ruta `#/minigame/:filename` con vista clásica integrada (marco púrpura Encarta, descripción lateral derecha y botón `Lee el artículo` hacia el artículo vinculado).
      - **Conversión completa a `.ogg` y `.webp` + soporte SWF/multi-nivel en `MatchGame`:** Conversión paralela con `ffmpeg` de **1,701 audios** adicionales en `minigames/` (incluyendo `.mp3` con cabecera Encarta `00 00 01 40` como `0015f528` Proverb) a `.ogg` y **3,995 imágenes** referenciadas por `.iax` a `.webp` (0 errores). Resolvedor en `commands.rs` y `wireResilientImages` insensible a mayúsculas y extensiones (`.webp`, `.png`, `.jpg`, `.gif`), soporte Ruffle para tarjetas `.swf` (`0016d2fd.iax`, `00126dbb.iax`) y niveles en `MatchGame`, eliminación de `?` en casillas de `DragDrop` y altura explícita `460px` en contenedores Ruffle/360°.
   9. **Ajustes Globales por Categoría de Mecánica (`DragDrop`, `MatchGame`) y Paleta Cálida Interior:**
      - **Categoría `DragDrop` (46 actividades):** Validación estricta por `targetId`, grupo (`groupId`) o recurso gráfico idéntico (`img`), evitando confundir fichas homónimas de distinto gráfico (ej. `Torres` gótica vs románica, `Pie` izquierdo vs derecho, `Peinado`). En piezas gráficas (`.swf`/imagen), la casilla resuelta se vuelve transparente (`solved-graphic`) para encajar la silueta sin recuadros ni texto superpuesto; en casillas textuales (`solved-text`), tamaño de fuente adaptable sin `text-overflow: ellipsis` ni recortes `"..."`.
      - **Categoría `MatchGame` (23 actividades):** Layout compacto universal de dos filas sin scroll vertical (paginación automática por `itemsperbucket` en rondas): cuadrícula superior para imágenes/SWF/sonidos, cuadrícula o doble columna de píldoras abajo para parejas, y recuadros de vista previa a la derecha con check verde de acierto y `wmode: "transparent"` sin marcos negros en Ruffle/WebP.
      - **Paleta cálida/pastel en todas las vistas interiores (`style.css`):** Sustitución de fondos blancos planos en `body.is-interior-view`, `WorldView`, `CategoryView`, `Juega y aprende`, `ArticleView`, `SearchView` y reproductores de juego por degradados suaves crema, arena, melocotón, lavanda y celeste pastel en contraste con la barra superior verde lima y los marcos púrpuras.
   10. **Identidad Oficial "IntiEncarta" y Portada Fiel a `01_portada.png`:**
      - **Rebranding integral a `IntiEncarta` (`intiLogo.ts`, `NavBar.ts`, `HomeView.ts`, `MinigamePlayerModal.ts`):** Eliminación completa de textos `"Mi primera Encarta"` en toda la interfaz visible, sustituido por el emblema SVG propio **IntiEncarta** (`renderIntiEmblemSvg`) que combina un **sol Inti radiante dorado/naranja** junto a las **3 hojas verdes brillantes**, reflejo suave inferior en portada y marca superior derecha unificada en `NavBar`.
      - **Ilustraciones limpias sin doble texto (`media/ui/worlds/*_icon.{png,webp}` + `*_icon_anim.webp`):** Recorte limpio y reescalado (Lanczos 200% + nitidez con `magick`) de los 10 bitmaps estáticos y animados para conservar únicamente las ilustraciones transparentes sin texto incrustado.
      - **Tarjetas laterales a pantalla completa y composición curva (`HomeView.ts` + `style.css`):** Dos columnas laterales amplias que ocupan el 100% del alto útil bajo la barra verde con borde verde brillante `#72c800`, degradado amarillo-lima e ilustraciones sobresaliendo ligeramente; ondas SVG doradas/naranjas sobre fondo blanco mostrando esquinas superiores curvas y la amplia curva blanca inferior ascendente hacia la izquierda.
   11. **Correcciones de Raíz en Lectura de Artículos (`ArticleView`) y Categoría `DragDrop`:**
      - **Galería lateral contenida y lectura centrada en todos los artículos (`ArticleView.ts` + `style.css`):** Se eliminó el desborde causado por `.gallery-thumb` (`170px`) sobre `.rail-media-card` acotándola estrictamente a `.media-gallery`, delimitando `.article-media-rail` a `260px` (`overflow: hidden`) con `repeat(2, minmax(0, 1fr))` y centrando `.classic-article-header`, `.classic-article-layout` (`.classic-article-has-rail` / `.classic-article-no-rail`) y `.classic-article-body-col` en todos los artículos.
      - **Zonas destino invisibles hasta encajar (`MinigamePlayerModal.ts` + `style.css`):** Eliminación total de bordes discontinuos (`dashed`), fondos y resaltados hover sobre `.dd-target-slot` en `DragDrop`; las áreas destino permanecen invisibles y solo muestran la pieza encajada al acertar (`solved-graphic` / `solved-text`), evaluando el impacto real contra polígonos `hotarea` y cajas de etapa (`isPointInPolygon` / `isPointInBBox`).
      - **Arrastre personalizado exclusivo de la imagen centrada en el cursor (`MinigamePlayerModal.ts` + `style.css`):** Sustitución de `draggable="true"` en `.dd-token-btn` por arrastre `pointerdown` / `pointermove` / `pointerup` únicamente desde `.dd-token-media` (sin mover el botón ni su rótulo de texto), manteniendo la imagen flotante exactamente centrada bajo el puntero (`left: clientX - imgWidth / 2`, `top: clientY - imgHeight / 2`) para piezas WebP/JPG y SWF sin destruir instancias Ruffle.
   12. **Menú Azul Ampliado, Configuración y Cierre Oficial de Fase 4:**
      - **Panel azul ampliado en portada (`HomeView.ts` + `style.css`):** Aumento del panel central `.home-hover-menu` (`max-width: 640px`, `min-height: clamp(460px, 76vh, 670px)`), espaciado generoso, tipografía más grande e iconos de `40px` en subcategorías de la portada.
      - **Botón y modal de Configuración (`NavBar.ts`, `SettingsModal.ts`, `commands.rs`, `lib.rs`, `api.ts`, `main.ts`):** Botón circular verde lima `#btn-settings` con engranaje SVG visible en la esquina superior derecha de toda la aplicación y modal con tres secciones: selector de **Idioma** (Español activo y extensible), **Información de versión** en vivo desde Rust (`get_app_info`: `CARGO_PKG_VERSION`, stack nativo y estado/estadísticas de `manifest.json` + `catalog.db`) y **Actualizaciones** (`Buscar actualizaciones` con comprobación offline-first y comparador semver).
   13. **Soporte Multipaquetes, Pack Builder (`scripts/pack_builder.py`) y Primer Paquete Moderno (Cierre Fase 5):**
      - **Motor Multipaquetes (`db.rs`, `lib.rs`, `commands.rs`, `api.ts`, `SettingsModal.ts`):** Migración retrocompatible automática de `catalog.db` (`pack_id` en `articles`, `categories` y `media` más tabla `pack_settings`), resolución dinámica de activos `inti://localhost/packs/<pack_id>/...` para múltiples paquetes coexistiendo simultáneamente y gestión activar/desactivar paquetes en vivo desde Configuración (`get_packs`, `toggle_pack`) con insignias visuales de expansión en `CategoryView`, `ArticleView` y `SearchView`.
      - **Conversor CLI Pack Builder (`scripts/pack_builder.py`):** Compila carpetas Markdown (frontmatter YAML/JSON) + multimedia local con conversión automática vía `ffmpeg`/`rsvg-convert`/`magick` a `.webp`, `.ogg` y `.webm`, indexación FTS5 idempotente por `pack_id`, validación de 0 enlaces rotos y soporte opcional `--tts` (`piper` / `espeak-ng`).
      - **Paquete `01_expansion_ciencia_moderna` (`content_sources/01_expansion_ciencia_moderna/`):** 8 artículos educativos originales en español con 8 diagramas vectoriales propios compilados e indexados en `~/.local/share/inti-encarta/packs/01_expansion_ciencia_moderna/` (Programación Básica, Robótica, Astronomía actual y Ecología moderna).
   14. **Asistente Gráfico ISO Importer y Pulido UX (Cierre Fase 6):**
      - **Asistente de bienvenida e importación ISO (`SetupWizardView.ts`, `lib.rs`, `commands.rs`, `extract_and_convert.py`, `router.ts`, `main.ts`):** Detección automática al arranque (`check_setup_status`, inicialización segura cuando no existe `catalog.db`, permitiendo continuar sin ISO si existen paquetes libres o abrir manualmente `#/setup` desde Configuración); selector nativo de escritorio (`pick_iso_file` vía `kdialog` / `zenity` con respaldo manual), validación estructural ISO (`EE/KIDS/CONTKDC.AKC` y `MSENCDAT.DLL`) mediante `7z l`, y ejecución en segundo plano transmitiendo `PROGRESS:<pct>:<etapa>` por eventos Tauri `iso-import-progress` con barra de progreso animada, logs en vivo y cancelación (`cancel_iso_import`), preservando intactos los demás paquetes multipaquete en `catalog.db`.
      - **Controles de volumen independientes y escala HiDPI (`preferences.ts`, `NavBar.ts`, `SettingsModal.ts`, `MinigamePlayerModal.ts`, `style.css`):** Botón rápido de volumen en `NavBar` con popover desplegable y sliders sincronizados en Configuración para **Multimedia / Artículos**, **Juegos y Actividades** (WebAudio + Blob + `<ruffle-player>`) y **Silenciar todo** persistentes en `localStorage`; escala de interfaz HiDPI (`90%`, `100%`, `110%`, `125%`) más atajos `Ctrl + +`, `Ctrl + -` y `Ctrl + 0`.
   15. **Empaquetado, Distribución Linux y Cierre v0.1.0 (Cierre Fase 7):**
      - **Iconos y recursos empaquetados (`packaging/inti-encarta.svg`, `src-tauri/icons/*`, `tauri.conf.json`, `commands.rs`, `lib.rs`):** Juego completo de iconos oficiales generado desde SVG propio con `npx tauri icon`, `bundle.resources` configurado para scripts y `content_sources/01_expansion_ciencia_moderna`, más resolución unificada de rutas dev/instaladas (`resolve_bundled_path`) y arranque automático en limpio (`bootstrap_default_pack`).
      - **Recetas Linux (`packaging/arch/PKGBUILD`, `packaging/appimage/build_appimage.sh`, `packaging/flatpak/org.intiencarta.app.yml`, `packaging/inti-encarta.desktop`, `packaging/org.intiencarta.app.metainfo.xml`):** Soporte reproducible para Arch Linux/CachyOS (`makepkg -si`), AppImage (`NO_STRIP=true`), Flatpak (`org.gnome.Platform` 47) e integración desktop/AppStream.
      - **Actualizaciones y publicación GitHub (`SettingsModal.ts`, `scripts/publish_github.sh`, `.gitignore`):** Botón "Buscar actualizaciones" conectado directamente a `https://api.github.com/repos/Zetawwl/IntiEncarta/releases/latest` (tag, notas `body` y enlace de descarga directa al `.AppImage` vía `@tauri-apps/plugin-shell`), verificación de `.gitignore` sin ficheros propietarios y script automatizado de compilación y publicación de Release `v0.1.0` en `Zetawwl/IntiEncarta`.
      - **Documentación (`README.md`):** Guía completa en español de compilación, empaquetado, importación ISO y creación de paquetes modulares.

### Bloqueos activos
- Ninguno. **Todas las Fases (1 a 7) del plan v0.1.0 están cerradas y completadas al 100%.**

---

## FASE 3: MVP TAURI V2 — ✅ COMPLETADA (100%)

### Stack elegido (DECISIÓN FINAL, BLOQUEADA)
- **Opción B — Tauri v2** con Backend en **Rust** + Frontend en **Vite/TypeScript/CSS moderno**.
- **Dependencias del sistema (ya instaladas):** `rust 1.100.0`, `cargo 1.100.0`, `node v26.13.1`, `npm 12.2.3`, `webkit2gtk-4.1 2.54.3`.
- **Características Tauri:** `protocol-asset` para servir multimedia local sin servidor HTTP externo.

### Arquitectura de la aplicación

```
IntiEncarta/
├── src-tauri/                     # Backend Rust
│   ├── Cargo.toml                 # rusqlite (bundled), tauri 2, dirs, serde_json, anyhow
│   ├── build.rs
│   ├── tauri.conf.json            # Ventana 1280×800, assetProtocol scope /home/**
│   ├── capabilities/default.json  # core:default, shell:default
│   ├── icons/                     # 32x32.png, 128x128.png, icon.ico, icon.icns
│   └── src/
│       ├── main.rs                # Punto de entrada binario
│       ├── lib.rs                 # AppState (Mutex<Connection> + pack_dir), setup, invoke_handler
│       ├── db.rs                  # Structs: World, Category, ArticleSummary, Article, MediaRef, SearchResult
│       └── commands.rs            # 7 comandos Tauri: get_worlds, get_categories, get_articles_for_category,
│                                  #   get_article, search_articles, get_recent_articles, resolve_media_path
├── src/                           # Frontend TypeScript
│   ├── main.ts                    # Punto de entrada: router init, NavBar, SearchBar, lightbox
│   ├── api.ts                     # Wrappers tipados de invoke() + assetUrl() helper
│   ├── router.ts                  # Hash router con historial atrás/adelante
│   ├── style.css                  # Design system completo: 10 colores de mundos, tipografía, grids
│   ├── components/
│   │   ├── NavBar.ts              # Logo, botones atrás/adelante, contenedor de búsqueda
│   │   └── SearchBar.ts           # Input con debounce 320ms → navega a #/search?q=...
│   └── views/
│       ├── HomeView.ts            # 10 world cards + artículos destacados (random)
│       ├── WorldView.ts           # Cuadrícula de subcategorías
│       ├── CategoryView.ts        # Lista de artículos con thumbnails y badges
│       ├── ArticleView.ts         # Visor HTML5 + galería WebP + video WebM + audio OGG + lightbox
│       └── SearchView.ts          # Resultados FTS5 con snippets <mark>resaltados</mark>
├── index.html                     # Shell HTML mínima (monta #app, #navbar, #view, #lightbox)
├── package.json                   # @tauri-apps/api ^2, @tauri-apps/cli ^2, vite ^6, typescript ^5
├── vite.config.ts
└── tsconfig.json
```

### Estado de la implementación
- ✅ Todos los archivos Rust de backend (`main.rs`, `lib.rs`, `db.rs`, `commands.rs`, `build.rs`, `Cargo.toml`)
- ✅ Configuración Tauri (`tauri.conf.json`, `capabilities/default.json`)
- ✅ Iconos placeholder (`32x32.png`, `128x128.png`, `icon.ico`, `icon.icns`)
- ✅ Frontend completo (`index.html`, `package.json`, `vite.config.ts`, `tsconfig.json`)
- ✅ `src/main.ts`, `src/api.ts`, `src/router.ts`, `src/style.css`
- ✅ Componentes: `NavBar.ts`, `SearchBar.ts`
- ✅ Vistas: `HomeView.ts`, `WorldView.ts`, `CategoryView.ts`, `ArticleView.ts`, `SearchView.ts`
- ✅ Custom protocol `inti://` implementado en Rust para servir imágenes WebP, audio OGG y video WebM directamente en WebKit2GTK Linux
- ✅ Conexión de `minigames/inventory.json` (1,011 recursos interactivos .swf, .iax, .dcr):
  - Nuevo comando Tauri `get_minigames` en Rust que cruza los interactivos con la tabla `media` para obtener títulos y descripciones oficiales en español de Encarta Kids.
  - En "Juega y aprende" (`1121541368`), `WorldView` renderiza los 1,011 interactivos organizados con buscador instantáneo en vivo y pestañas de filtrado (Todas, Flash .SWF, Interactivos .IAX, Con título Encarta).
  - La tarjeta de mundo en la portada muestra "1.011 actividades" en lugar de 0.
- ✅ Inspección de recursos e iconos originales:
  - En `ENCARTAR.DLL` se identificaron los 354 bitmaps de recursos PE, incluyendo la serie `15205..15232` (iconos 64×64 de características y materias: ábaco, paleta, templo, trofeo, libros, atlas).
  - En `DATAKDC.AKC` se confirmó el mapeo de los 10 mundos a las ilustraciones clásicas `hthm` (220×90: tigre `0015af84.gsm`, ábaco `0015af8c.gsm`, faraón `0015af94.gsm`, paleta `0015afa0.gsm`, etc.) y fondos `hsbg` (1024×600: `0015afaa.jpg`..).
- ✅ Rediseño visual clásico Mi Primera Encarta al 100%:
  - Portada `HomeView` ajustada a `100vh` estricto sin scroll vertical.
  - Fila inferior de "Artículos para descubrir" removida de la portada.
  - Fondo con ondas curvas naranja y dorado intenso (`#ff9800` / `#f57c00` / `#fffde7`) con capas SVG fluidas.
  - Barra superior en verde lima brillante (`#76c800`) con degradado luminoso y botones circulares 3D estilo cristal.
  - Tarjetas rectangulares clásicas con borde verde lima de 3.5px, sombra con relieve e iconos grandes y vistosos para cada uno de los 10 mundos (🐯 tigre, 🧮 ábaco, 🏛️ faraón, 🎨 paleta, etc.).
- ✅ Compilación Rust y comprobación de tipos TypeScript verificadas con 0 errores (`cargo check` & `npx tsc`)

---

## FASE 4: RECREACIÓN Y REPRODUCCIÓN DE MINIJUEGOS Y ACTIVIDADES INTERACTIVAS — ✅ COMPLETADA (100%)

### 1. Diagnóstico e Ingeniería Inversa de los 1,011 Recursos
- **Total de recursos:** 1,011 archivos en `packs/00_encarta_clasico/minigames/`.
- **783 animaciones y juegos `.swf`:**
  - Cabeceras `FWS` (sin comprimir) y `CWS` (comprimido zlib).
  - Versiones de Flash detectadas: Flash 3, 5, 6 y 7 con ActionScript 1.0 y 2.0.
  - Compatibilidad: 100% emulable en Linux nativo mediante el motor WebAssembly de **Ruffle**.
- **228 actividades interactivas `.iax` (Interactive Activity XML):**
  - Todos son manifiestos XML UTF-8 con elemento raíz `<iai>`.
  - Se identificaron 6 motores base (`basecontroltype`):
    1. **`SlideShowControl` (148 archivos):** Recorridos panorámicos VR 360° y series de diapositivas fotográficas ilustradas (referencian escenas como `T631195A.swf`, con campos de visión FOV, captions históricos y notas).
    2. **`DragDrop` (46 archivos):** Actividades de clasificación y agrupación de conceptos (acentuación de palabras, órganos del cuerpo, globo terráqueo, polígonos, verbos irregulares).
    3. **`MatchGame` (23 archivos):** Quizzes de conectar y emparejar conceptos (homófonos, personajes históricos, ciencias). Poseen pares `<topbucket>` y `<bottombucket>` con títulos, pistas y soluciones.
    4. **`BGAControl` (5 archivos):** Board Game Activities (juegos de tablero con dados y preguntas: música clásica, animales, deportes).
    5. **`CrossFadeControl` (5 archivos):** Transiciones comparativas (ecosistemas, imperios históricos, arquitectura moderna).
    6. **`ZFLControl` (1 archivo):** Capas de Flash con zoom interactivo (tipos de oraciones).

### 2. Arquitectura de Ejecución en IntiEncarta
- **Extracción completa de recursos interactivos (1,341 SWFs y 1,061 IAXs):**
  - Se corrigió `scripts/extract_and_convert.py` para procesar todos los contenedores EIT de Kids (`SWKDC.EIT`, `SWQUIZ.EIT`, `SWSHARED.EIT`, etc.) eliminando la limitación de 100 archivos.
  - Se organizaron los recursos en `minigames/` tanto de forma plana como en sus subdirectorios de actividad (`minigames/<id>/`).
  - El backend Rust `resolve_minigame_file` se amplió para resolver archivos recursivamente dentro de las carpetas de actividades.
- **Ruffle (WebAssembly en memoria):**
  - Paquete `@ruffle-rs/ruffle` v0.8.0 sincronizado en `/public/ruffle/`.
  - Configurado en `index.html` con detección automática de `publicPath`.
  - **Carga 100% en memoria con `Uint8Array`:** Se elimina el error de origen de archivo (`"Parece que está ejecutando Ruffle en el protocolo 'archivo:'"`) llamando al comando Rust `get_minigame_bytes` y alimentando a Ruffle directamente con `player.load({ data: new Uint8Array(bytes) })`.
- **Reproductor Modal `MinigamePlayerModal`:**
  - Diseño fiel a la estética de Mi Primera Encarta con marco verde lima `#76c800`, botones 3D de control (Reiniciar, Pantalla Completa, Cerrar) y atajo de teclado `Escape`.
  - **Recorridos 360° y Diapositivas a gran escala (480px):** Tanto los panoramas VR (`00126a43.iax`) como las diapositivas con animación Flash paso a paso (`00170804.iax`) cargan Ruffle a tamaño grande (`width: 100%; height: 480px`), permitiendo rotación 360° fluida y visualización completa sin comprimir.
  - **Motor visual de `DragDrop` (46 actividades, ej. "Multiplicamos números" `00160493.iax`):**
    - Renderiza el tablero visual interactivo real (`00160493.swf`, `001707fc.swf`, etc.) de fondo con Ruffle.
    - Posiciona las casillas objetivo en sus coordenadas exactas (`onstagex, onstagey, width, height` y `hotarea`).
    - Genera la bandeja de fichas con nombres limpios (números reales como `108`, `0`, `9` o conceptos como `Boca`, `Ecuador`), eliminando etiquetas genéricas como "Elemento 1" o "Grupo A".
    - Soporte completo para fichas distractoras, interacción dual (clic para colocar o arrastrar y soltar), comprobación con sacudida en error y celebración con texto oficial de recompensas Encarta.
    - **Validación 1 a 1 estricta y corrección de spoilers:** Se eliminó el auto-clustering por coordenadas X/Y genéricas para evitar que diagramas verticales (como el aparato digestivo `001707fc.iax`) agrupen casillas distintas. El agrupamiento solo se activa con categorías explícitas o corrales de clasificación con IoU ≥ 0.75 y área ≥ 15.000 px² (ej. `00127cec.iax` "Bird or Mammal?"). Además, las fichas muestran únicamente su etiqueta corta y reservan `solvedtooltext` estrictamente como feedback didáctico tras resolver la casilla.
  - **Motor nativo `MatchGame` (23 actividades):**
    - Interfaz interactiva de dos columnas con selección de término, animación de sacudida ante fallos, fijado verde brillante en aciertos, contador de progreso y modal de victoria.
    - **Validación estricta de pares:** Se eliminó el listener redundante en las tarjetas derechas que reasignaba erróneamente `selectedLeft = card` haciendo que cualquier respuesta fuera aceptada como válida (ej. `00173861.iax` "Kids: Do you know these writers?" o `001604b9.iax` "Name That Flower"). La validación ahora evalúa estrictamente `leftPairId === rightPairId`.
  - **Visualizador `SlideShowControl` (148 actividades):** Carga del SWF interactivo/panorámico en Ruffle con visor de diapositivas múltiples, controles anterior/siguiente y panel descriptivo con notas históricas reales.
  - **Juego de tablero `BGAControl` (5 actividades):** Tablero de casillas con dado virtual, avance de ficha y tarjetas de preguntas pedagógicas.
  - **Comparador `CrossFadeControl` (5 actividades) y `ZFLControl` (1 actividad):** Controles deslizantes de transición y visor interactivo.
- **Limpieza y Organización de "Juega y aprende":**
  - La pantalla principal muestra por defecto las **228 actividades principales completas (`.iax`)** con títulos y textos pedagógicos en español.
  - Los 783 sub-clips Flash internos quedan organizados bajo la pestaña secundaria "⚡ Sub-recursos Flash internos".
  - Las 9 áreas de actividades de Encarta Kids actúan como filtros temáticos instantáneos junto con el buscador en tiempo real.

### Siguiente paso para el usuario (ejecutar en terminal externa)
```bash
cd /home/zetawwl/Documentos/IntiEncarta

# 1. Instalar Tauri CLI global (solo una vez)
cargo install tauri-cli --version "^2"

# 2. Instalar dependencias Node
npm install

# 3. Ejecutar en modo desarrollo (abre ventana nativa)
npm run tauri dev
```

### Archivos/estado del repo
- Backend Rust: `src-tauri/src/` (4 archivos), `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
- Frontend TS: `src/` (10 archivos), `index.html`, `package.json`, `vite.config.ts`, `tsconfig.json`
- Scripts de extracción: `scripts/decompress_akc.c`, `scripts/extract_and_convert.py`
- Cero archivos propietarios de Microsoft o multimedia en Git.
