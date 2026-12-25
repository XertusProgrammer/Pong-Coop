# Arquitectura y mapa del código

## Fronteras principales

- `frontend/`: página, estilos e interfaz que se ejecutan en el navegador.
- `backend/`: servidor HTTP, persistencia y partidas multijugador en red local.
- `shared/`: constantes y reglas físicas que comparten el navegador y el servidor.
- `data/`: base persistida de cuentas y datos de juego; el archivo SQLite no se versiona.
- `tests/`: pruebas automatizadas, organizadas por tipo (`unit`, `integration`, `e2e`, `architecture`) y con utilidades compartidas en `support/`.

El motor local se ejecuta en el navegador; el motor de las partidas multijugador en red local se ejecuta en el servidor. No son el mismo motor. Mantén en `shared/` únicamente las reglas que necesiten ambos lados.

## Dónde cambiar cada aspecto

- **Dificultades y parámetros de IA:** `shared/game/constants.js` (`AI_PROFILES`).
- **Comportamiento de los bots locales y sus predicciones:** `frontend/js/game/aiController.js`.
- **Configuración inicial, creación de palas y consultas básicas de la partida local:** `frontend/js/game/localMatch.js`.
- **Eventos de teclado, ratón y pantalla táctil durante la partida:** `frontend/js/game/inputController.js`.
- **Dibujo de la cancha, palas, pelota, HUD y previews:** `frontend/js/game/canvasRenderer.js`.
- **Efectos visuales de la partida:** `frontend/js/game/effects.js`.
- **Física común de las palas:** `shared/game/physics.js`.
- **Predicción de rebotes y velocidad de rally:** `shared/game/physics.js`; los motores conservan sus propios ciclos y diferencias de modo.
- **Contadores comunes de estadísticas:** `shared/game/matchStats.js`.
- **Formato y normalización de códigos de amigo:** `shared/friendCodes.js`.
- **Reglas de perfiles, preferencias de sonido, oro, colores exclusivos y desbloqueos:** `frontend/js/profiles/profileRules.js`.
- **Resultados y progresión de partidas locales:** `frontend/js/game/matchStats.js`.
- **Menú, modos y depuración de la interfaz:** `frontend/js/ui/menuScreen.js`.
- **Configuración y perfiles:** `frontend/js/ui/settingsScreen.js`.
- **Estadísticas y confirmación de borrado de perfiles:** `frontend/js/ui/statsScreen.js`.
- **Configuración del modo personalizado:** `frontend/js/ui/customMatchScreen.js`.
- **Simulación de partidas multijugador:** `backend/GameEngine.js`.
- **Creación, unión y cierre de salas:** `backend/RoomManager.js`.
- **Composición y arranque HTTP:** `backend/server.js`.
- **Registro, inicio de sesión, cierre de sesión y sesión actual:** `backend/authRoutes.js`; autenticación frente a SQLite.
- **Almacenamiento de cuentas, sesiones y datos de jugador:** `backend/SqliteAccountStore.js`.
- **Rutas de datos privadas y códigos de amigo:** `backend/dataRoutes.js`.
- **Estadísticas de partidas online:** `backend/matchResults.js`; el ciclo de vida de salas queda en `backend/RoomManager.js`.
- **Composición, ciclo de vida y coordinación de partidas:** `frontend/js/main.js`. Conecta el estado del juego con los módulos de `frontend/js/game/` y las pantallas de `frontend/js/ui/`.
- **Simulación local de movimiento, colisiones y puntuación:** `frontend/js/game/localSimulation.js`; mantiene los efectos de audio y presentación detrás de callbacks.
- **Snapshots, eventos, perfiles y finalización de partidas multijugador en el navegador:** `frontend/js/game/networkMatch.js`.
- **Acceso y cierre de sesión en el navegador:** `frontend/js/authScreen.js`.
- **Persistencia local y sincronización de ajustes/perfiles:** `frontend/js/gameDataPersistence.js`; `frontend/js/state.js` contiene el transporte HTTP del navegador.
- **Renderizado del canvas:** `frontend/js/game/canvasRenderer.js`; **controles de juego:** `frontend/js/game/inputController.js`; **construcción de palas y consultas de partida:** `frontend/js/game/localMatch.js`.
- **Comunicación del navegador con las salas multijugador:** `frontend/js/network.js`.
- **Base de cuentas y datos:** `data/pong_accounts.sqlite` (ignorada por Git; se crea al iniciar el servidor). Contiene nombres de usuario, IDs internos de cuenta, hashes scrypt y sales de contraseñas, sesiones y datos de jugador.
- **Variable de ruta:** `PONG_ACCOUNTS_DB` cambia la ubicación de SQLite.

La comunicación entre módulos se realiza mediante imports/exports y APIs explícitas, no mediante globales de aplicación. Los hooks `__testGameApi` y `__testNetworkApi` solo se exponen cuando se habilita `window.__PONG_ENABLE_TEST_HOOKS__`. El build comprueba la sintaxis de los módulos configurados y la prueba arquitectónica exige que todos los archivos JavaScript de `frontend/js/` estén incluidos.

Las rutas privadas de `/api/datos` requieren una sesión válida y usan el usuario autenticado como propietario de los datos. El navegador no debe enviar el identificador de usuario como autoridad de acceso.

Las sesiones se mantienen en una cookie HTTP-only. Las contraseñas no se guardan en texto plano: SQLite guarda el hash scrypt y su sal aleatoria.

## Organización por carpetas

```text
backend/
  SqliteAccountStore.js
  authRoutes.js
  GameEngine.js
  RoomManager.js
  dataRoutes.js
  matchResults.js
  serverConfig.js
  server.js
data/ # directorio local; SQLite no se versiona
docs/
  arquitectura.md
  debug-y-pruebas.md
  guia-jugador.md
frontend/
  css/
  js/
    authScreen.js
    audio.js
    game/
      aiController.js
      canvasRenderer.js
      effects.js
      inputController.js
      localMatch.js
      localSimulation.js
      matchStats.js
      networkMatch.js
      renderer.js
    gameDataPersistence.js
    main.js
    network.js
    profiles/
      profileRules.js
    state.js
    ui/
      customMatchScreen.js
      customMatchUI.js
      menuScreen.js
      menuUI.js
      settingsScreen.js
      settingsUI.js
      statsScreen.js
      statsUI.js
shared/
  dataSchema.js
  friendCodes.js
  game/
    constants.js
    matchStats.js
    physics.js
tests/
  architecture/
  integration/
  e2e/
  support/
    isolatedServer.js
  unit/
    backend/
    frontend/
```

Al añadir una funcionalidad, coloca las reglas de juego en el módulo responsable, la presentación en `frontend/` y cualquier regla realmente compartida en `shared/`.
