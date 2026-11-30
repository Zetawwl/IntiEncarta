---
id: exp_mod_03_anatomia_robot
title: "Sensores, controladores y actuadores: cómo funciona un robot"
world_id: "1121538716"
world_name: "Ciencia y técnica"
category_name: "Robótica"
preview: "Descubre cómo un robot percibe su entorno con sensores, decide con un microcontrolador y actúa mediante motores."
media:
  - file: ../images/anatomia_robot.svg
    title: Partes de un robot
    caption: Sensores de entrada, procesador central y actuadores mecánicos
    credit: Proyecto IntiEncarta
---

## ¿Qué convierte una máquina en un robot?

Una licuadora eléctrica tiene un motor, pero siempre hace exactamente lo mismo cuando pulsas un botón. Un **robot**, en cambio, es una máquina programable capaz de **percibir el entorno, tomar decisiones y actuar físicamente** sobre el mundo.

Al igual que los seres vivos, todo robot autónomo combina tres sistemas fundamentales que trabajan en ciclo continuo llamado *percibir – pensar – actuar*.

## 1. Sensores: los sentidos del robot

Los sensores miden magnitudes físicas del entorno y las convierten en señales eléctricas digitales:

- **Ultrasonido y LiDAR:** miden la distancia a obstáculos usando ondas sonoras o láser.
- **Cámaras ópticas:** reconocen colores, líneas en el suelo, objetos o códigos visuales.
- **Sensores de contacto y fuerza:** detectan choques o cuánta presión ejerce una pinza para no aplastar un objeto frágil.
- **Giroscopios y acelerómetros:** permiten mantener el equilibrio sin volcarse.

## 2. Controlador: el cerebro digital

Un microcontrolador o computadora integrada (como Arduino o Raspberry Pi) lee cientos de veces por segundo los valores de los sensores y ejecuta el algoritmo programado:

> Si el sensor frontal detecta una pared a menos de 20 centímetros, detén los motores y gira 90 grados hacia el espacio libre.

## 3. Actuadores: los músculos mecánicos

Cuando el controlador toma una decisión, envía corriente eléctrica controlada a los **actuadores** para producir movimiento o señales: motores de corriente continua para ruedas, servomotores de alta precisión para brazos articulados, electroimanes o luces LED.
