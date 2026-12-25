# Pong-Coop

Pong con modos para jugar en solitario, en local y con otras personas a través de la red local.

## Inicio rápido

1. Instala [Node.js](https://nodejs.org/) 24 o una versión compatible con el módulo integrado `node:sqlite`.
2. En la carpeta del proyecto, ejecuta `npm install`.
3. Ejecuta `npm start` y abre en el navegador la dirección que muestra el servidor.
4. Crea una cuenta o inicia sesión para acceder al juego.

Para jugar en multijugador, conecta ambos dispositivos a la misma red local y usa el código de sala.

Las cuentas y sus datos privados se guardan en SQLite, en `data/pong_accounts.sqlite`. El inicio de sesión y el registro usan nombre de usuario y contraseña; cada cuenta también recibe internamente un ID generado como `PONG-XXXX-XXXX` para distinguir su almacenamiento. El ID no se usa como credencial. Los nombres de perfiles/jugadores son datos independientes y pueden cambiarse sin cambiar la cuenta. El archivo de SQLite no se incluye en Git y se crea al iniciar el servidor.

Para ejecutar todas las pruebas, incluidas las E2E en Chromium, Firefox y WebKit, instala los runtimes de Playwright en el equipo:

```console
npx playwright install chromium firefox webkit
```

Los requisitos detallados y las opciones para dependencias del sistema están en [Debug y pruebas](docs/debug-y-pruebas.md).

## Guías

- [Guía para jugadores](docs/guia-jugador.md): modos, controles y progresión.
- [Debug y pruebas](docs/debug-y-pruebas.md): herramientas de depuración dentro del juego y comandos de verificación.
- [Arquitectura y mapa del código](docs/arquitectura.md): estructura del proyecto y dónde modificar cada aspecto.

## Desarrollo

`npm run build` comprueba la sintaxis de los módulos de la aplicación y `npm test` ejecuta la suite completa, incluidas las pruebas de arquitectura y navegador. Para ejecutar solo pruebas unitarias, de integración, E2E o de arquitectura, consulta [Debug y pruebas](docs/debug-y-pruebas.md).

## Resumen

- **Frontend:** interfaz y partidas locales.
- **Backend:** servidor, salas multijugador y simulación de las partidas en red.
- **Shared:** reglas físicas y constantes compartidas por cliente y servidor.

Una instalación nueva crea la base de cuentas SQLite al iniciar el servidor. Los datos antiguos de `localStorage` no se migran automáticamente a las cuentas.
