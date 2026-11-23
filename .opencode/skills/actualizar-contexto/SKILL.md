---
name: actualizar-contexto
description: Actualiza PLAN.md con el progreso de la sesión, archivos modificados y próximos pasos. Úsala cuando el usuario diga "guarda el progreso", "vamos a cerrar sesión" o al terminar una fase.
---

# Protocolo de Guardado de Contexto

1. Revisa los cambios recientes ejecutando `git status` y `git diff --stat`.
2. Abre `PLAN.md` y actualiza la sección `## 7. ESTADO ACTUAL DEL PROYECTO`:
   - Marca las tareas completadas.
   - Lista los archivos nuevos o modificados relevantes.
   - Anota cualquier error pendiente o decisión técnica nueva que se haya tomado.
   - Define exactamente cuál es el siguiente paso atómico para la próxima sesión.
3. No borres decisiones arquitectónicas previas salvo que hayan sido reemplazadas explícitamente.
