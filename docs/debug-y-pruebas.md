# Debug y pruebas

Esta página separa las herramientas manuales dentro del juego de las pruebas automatizadas del proyecto.

## Debug del menú

Desde el menú, pulsa `Shift` + `M` para mostrar u ocultar el panel de debug. Permite seleccionar un perfil y probar estrellas, desbloqueables, dificultades y el oro del perfil (`+100` o reinicio a `0`).

**El panel modifica y guarda el perfil seleccionado.** Para experimentar, usa un perfil de prueba. El oro de este panel es una herramienta de prueba, no una recompensa de partida.

## Debug durante una partida

Pulsa `Shift` + `D` para mostrar u ocultar la telemetría. Mientras el panel está activo durante una partida local, estos controles permiten modificar algunos valores:

- `+` / `-`: aumentar o reducir la altura de la pala del jugador 1.
- `0`: restaurar la altura original de esa pala.
- `B`: añadir cinco toques al rally y actualizar la velocidad.
- `R`: reiniciar los toques del rally y la velocidad inicial.

Las partidas en las que se activa el debug no actualizan las estadísticas normales. El panel está pensado para pruebas manuales, no para medir resultados legítimos.

## Comprobaciones automatizadas

Desde la carpeta del proyecto:

- `npm test`: ejecuta la suite descubierta por `node --test`.
- `npm run test:unit`: ejecuta las pruebas aisladas de `tests/unit/backend/` y `tests/unit/frontend/`.
- `npm run test:integration`: ejecuta las pruebas de integración de `tests/integration/`.
- `npm run test:e2e`: ejecuta los flujos de navegador de `tests/e2e/`.
- `npm run test:architecture`: ejecuta las comprobaciones de estructura de `tests/architecture/`.
- `npm run build`: comprueba la sintaxis de los módulos del proyecto.

La carpeta `tests/support/` contiene utilidades usadas por las pruebas, como el servidor aislado. Las pruebas unitarias aisladas no levantan servidor ni navegador y pueden usar dependencias simuladas; las pruebas de integración pueden levantar componentes o servidores reales; las pruebas E2E usan Playwright/Chromium y pueden requerir el navegador configurado en el entorno. Estas pruebas son independientes del debug manual descrito arriba.
