# Reglas del Proyecto: IntiEncarta (Remaster Nativo en Linux de Mi Primera Encarta)

## Contexto y Memoria
- Nombre del proyecto: IntiEncarta.
- Ruta raíz: /home/zetawwl/Documentos/IntiEncarta/
- Antes de escribir código o proponer cambios, lee `PLAN.md` para verificar la fase actual, el stack elegido y las decisiones ya tomadas.
- Nunca incluyas ni subas a Git archivos extraídos de la ISO original (solo código, scripts y contenido educativo nuevo).
- Al completar una tarea o hito importante, actualiza la sección `## 7. ESTADO ACTUAL DEL PROYECTO` en `PLAN.md`.

## Uso de Skills
- Este proyecto usa skills en `.opencode/skills/<nombre>/SKILL.md`.
- Si una petición coincide con la descripción de una skill, cárgala con la herramienta `skill` y sigue sus pasos estrictamente antes de actuar.

## Convenciones Técnicas
- Sistema objetivo: Linux nativo (Wayland/X11, rutas estándar XDG).
- Formatos abiertos obligatorios: SQLite (FTS5), JSON, WebP/PNG, OGG, WebM.
