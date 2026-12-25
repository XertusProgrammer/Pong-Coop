# Pong-Coop

Pong con modos para jugar en solitario, en local y con otras personas a través de la red local.

## Inicio rápido

1. Instala [Node.js](https://nodejs.org/).
2. En la carpeta del proyecto, ejecuta `npm install`.
3. Ejecuta `npm start` y abre en el navegador la dirección que muestra el servidor.

Para jugar en multijugador, conecta ambos dispositivos a la misma red local y usa el código de sala.

Para ejecutar todas las pruebas, incluidas las E2E en Chromium, Firefox y WebKit, instala los runtimes de Playwright en el equipo:

```console
npx playwright install chromium firefox webkit
```

Los requisitos detallados y las opciones para dependencias del sistema están en [Debug y pruebas](docs/debug-y-pruebas.md).

## Guías

- [Guía para jugadores](docs/guia-jugador.md): modos, controles y progresión.
- [Debug y pruebas](docs/debug-y-pruebas.md): herramientas de depuración dentro del juego y comandos de verificación.
- [Arquitectura y mapa del código](docs/arquitectura.md): estructura del proyecto y dónde modificar cada aspecto.

## Resumen

- **Frontend:** interfaz y partidas locales.
- **Backend:** servidor, salas multijugador y simulación de las partidas en red.
- **Shared:** reglas físicas y constantes compartidas por cliente y servidor.

Los ajustes, perfiles y estadísticas se guardan en `data/pong_datos.json`, un archivo local que no se incluye en GitHub. Una instalación nueva empieza sin datos guardados y crea su propio archivo al guardar.
