---
id: exp_mod_02_variables_bucles
title: "Variables, bucles y funciones: bloques de programación"
world_id: "1121538716"
world_name: "Ciencia y técnica"
category_name: "Programación Básica"
preview: "Aprende cómo las variables guardan información, los bucles automatizan tareas repetitivas y las funciones ordenan el código."
media:
  - file: ../images/variables_bucles.svg
    title: Bloques de programación
    caption: Comparación visual entre variable, bucle y función reutilizable
    credit: Proyecto IntiEncarta
---

## Variables: cajas con etiqueta en la memoria

Cuando juegas a un videojuego, el programa necesita recordar tu puntuación, tu nombre y cuántas vidas quedan. Para guardar esos datos utiliza **variables**.

Una variable funciona como una caja con una etiqueta: el nombre de la caja no cambia, pero su contenido sí puede actualizarse en cualquier momento.

- **Números enteros:** `vidas = 3`
- **Cadenas de texto:** `jugador = "Lucía"`
- **Valores lógicos (booleanos):** `juego_terminado = falso`

## Bucles: hacer mucho con pocas líneas

Imagina que debes escribir 100 veces un saludo o dibujar los 4 lados iguales de un cuadrado. Copiar y pegar las mismas órdenes sería lento y fácil de equivocarse. Para eso existen los **bucles** (`for` o `while`):

```python
for lado in range(4):
    avanzar(100)
    girar_derecha(90)
```

Con solo tres líneas de Python, el programa repite cuatro veces la orden de avanzar y girar, formando un cuadrado perfecto.

## Funciones: recetas reutilizables

Una **función** agrupa varias instrucciones bajo un único nombre para poder usarlas en distintas partes de un proyecto sin repetir código.

| Concepto | ¿Para qué sirve? | Ejemplo cotidiano |
| :--- | :--- | :--- |
| Variable | Recordar un dato que cambia | Marcador de puntos en fútbol |
| Bucle | Repetir una acción varias veces | Dar 10 vueltas a una pista |
| Función | Reutilizar un grupo de pasos | Botón de «Enviar» en una app |

Dominar estos tres conceptos permite construir calculadoras, animaciones interactivas, simuladores científicos y aplicaciones educativas completas.
