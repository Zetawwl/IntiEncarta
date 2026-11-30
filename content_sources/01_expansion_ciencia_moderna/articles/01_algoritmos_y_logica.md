---
id: exp_mod_01_algoritmos
title: "¿Qué es un algoritmo y cómo piensan las computadoras?"
world_id: "1121538716"
world_name: "Ciencia y técnica"
category_name: "Programación Básica"
preview: "Un algoritmo es una lista clara y ordenada de pasos que permite resolver un problema o completar una tarea paso a paso."
media:
  - file: ../images/algoritmos_flujo.svg
    title: Diagrama de flujo lógico
    caption: Secuencia con entrada de datos, decisión condicional y salida
    credit: Proyecto IntiEncarta
---

## Introducción a los algoritmos

Aunque suene como una palabra complicada, usas **algoritmos** todos los días. Cuando sigues una receta para preparar un batido o sigues las instrucciones para atarte los cordones de las zapatillas, estás ejecutando un algoritmo.

En informática, un algoritmo es una secuencia finita de instrucciones precisas que le indica a una computadora exactamente qué hacer para transformar una **entrada** (datos iniciales) en una **salida** (resultado).

> Un buen algoritmo no puede ser ambiguo: cada paso debe ser tan claro que cualquier computadora pueda ejecutarlo sin adivinar.

## Las tres piezas de todo programa

Los lenguajes de programación actuales, como Python, Rust o Scratch, organizan los algoritmos combinando tres estructuras lógicas esenciales:

1. **Secuencia:** ejecutar una instrucción después de otra en el orden correcto.
2. **Condicional (decisión):** elegir un camino u otro según se cumpla una pregunta de tipo verdadero o falso (`si... entonces... si no...`).
3. **Repetición (bucle):** repetir un bloque de pasos mientras sea necesario.

## Ejemplo práctico en pseudocódigo

Imagina un pequeño asistente que decide si debes llevar paraguas antes de salir de casa:

```text
INICIO
  leer pronostico_lluvia
  si pronostico_lluvia == verdadero entonces
      mostrar "Lleva paraguas e impermeable"
  si no
      mostrar "Hoy hace buen tiempo, disfruta el día"
FIN
```

## Del texto humano al código binario

Las computadoras no entienden directamente el español ni el inglés: en el fondo, sus circuitos trabajan con millones de pequeños interruptores encendidos (`1`) y apagados (`0`). Los lenguajes de programación actúan como traductores: nosotros escribimos reglas comprensibles para personas y el **compilador** o **intérprete** las convierte en señales eléctricas ultrarrápidas.
