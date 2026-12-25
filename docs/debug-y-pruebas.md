# Debug y pruebas

Las pruebas de datos que accedan a `/api/datos` deben iniciar sesión primero o usar una sesión de prueba válida; la ruta ya no permite consultas anónimas. Para probar cuentas manualmente, crea una cuenta desde la pantalla inicial y usa su sesión en el navegador.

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
- `npm run build`: comprueba la sintaxis de los módulos de la aplicación; la prueba arquitectónica verifica que todos los archivos JavaScript de `frontend/js/` estén incluidos.

### Navegadores de Playwright

Las pruebas E2E necesitan los runtimes de Playwright. Después de instalar las dependencias del proyecto con `npm install`, instala los navegadores de la matriz en cada equipo donde se vayan a ejecutar las pruebas:

```console
npx playwright install chromium firefox webkit
```

La descarga se almacena en la caché de Playwright del usuario y no se guarda en el repositorio. Por eso puede ser necesaria una nueva instalación al cambiar de equipo, usuario o entorno limpio.

Si Linux requiere bibliotecas adicionales del sistema, o si el instalador indica dependencias faltantes, ejecuta la ayuda o la instalación de dependencias recomendada por Playwright para esa distribución:

```console
npx playwright install --help
npx playwright install-deps
```

Tras instalar los runtimes, `npm run test:e2e` y `npm test` deben ejecutar Chromium, Firefox y WebKit. Sin sus ejecutables, las pruebas correspondientes pueden omitirse; no sustituyen una ejecución válida de esa matriz. En Windows, macOS y Linux se puede necesitar reiniciar la terminal después de instalar dependencias del sistema.

La carpeta `tests/support/` contiene utilidades usadas por las pruebas, como el servidor aislado. Las pruebas unitarias aisladas no levantan servidor ni navegador y pueden usar dependencias simuladas; las pruebas de integración pueden levantar componentes o servidores reales; las pruebas E2E usan Playwright con Chromium, Firefox y WebKit. Estas pruebas son independientes del debug manual descrito arriba.
