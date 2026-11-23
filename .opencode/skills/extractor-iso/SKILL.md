---
name: extractor-iso
description: Guía para inspeccionar, desempaquetar y convertir recursos legacy de la ISO de Mi Primera Encarta a formatos abiertos de Linux. Úsala al trabajar en scripts de extracción o análisis de archivos .its, .cab, .enc, .bmp, .wma o .wmv.
---

# Reglas de Extracción y Conversión (Fase 1)

1. No modifiques nunca la ISO original; trabaja siempre en modo lectura o en un directorio temporal fuera del repositorio Git (`temp_extract/`).
2. Verifica que `00_encarta_clasico/` y `temp_extract/` estén listados en `.gitignore` antes de generar archivos.
3. Usa siempre conversiones a formatos abiertos:
   - Imágenes: `.webp` o `.png`
   - Audio: `.ogg` (Opus/Vorbis) vía `ffmpeg`
   - Video: `.webm` vía `ffmpeg`
4. Cada script de extracción debe ser idempotente (si se ejecuta dos veces, no debe duplicar registros ni corromper archivos).
