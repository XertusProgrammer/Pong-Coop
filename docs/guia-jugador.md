# Guía para jugadores

## Cuentas

Al abrir el juego se solicita iniciar sesión o crear una cuenta. El registro y el inicio de sesión usan el nombre de usuario y una contraseña de entre 8 y 128 caracteres. Internamente se genera un ID como `PONG-XXXX-XXXX` para distinguir el almacenamiento de la cuenta; ese ID no se usa para iniciar sesión. Los nombres de perfiles y jugadores pueden cambiarse independientemente y no modifican la cuenta.

La cuenta se puede cerrar desde el botón de la barra superior. Cerrar sesión elimina la sesión activa y vuelve a solicitar el acceso. Los datos antiguos guardados antes de introducir cuentas no se migran automáticamente.

## Modos de juego

- **1 vs IA:** juega en solitario contra un bot. Incluye dificultades progresivas y, en este modo, los duelos contra ROGER y LURK.
- **2 vs 1 cooperativo:** dos jugadores comparten equipo para jugar contra la IA.
- **2 jugadores:** partida local cara a cara, con una persona a cada lado.
- **Personalizado:** configura los equipos con jugadores y bots, elige sus dificultades y, si quieres, juega como espectador.
- **Multijugador:** crea o únete a una sala desde otro dispositivo conectado a la misma red local. Se puede jugar 1 vs 1 o en cooperativo contra la IA.

El modo Personalizado permite ajustar hasta tres participantes por equipo. Los modos y opciones disponibles pueden variar según la dificultad y el progreso de los perfiles.

## Configuración y perfiles

En **Configuración** puedes editar por separado los datos, el color y la pala de cada jugador. La pestaña **Sonidos** permite elegir por jugador el audio al marcar un gol y al ganar, y escuchar una vista previa de cada uno. Por ahora solo está disponible el sonido por defecto; se añadirán más opciones próximamente. La edad es opcional y debe estar entre 3 y 120 años; el código de amigo lo asigna el juego. Algunas palas y colores se desbloquean al progresar.

La sección de arena permite elegir el mapa y el color del borde. Por ahora solo están disponibles el mapa Clásico y el borde cian clásico. Para la pelota, el único aspecto disponible es Simple. En partidas multijugador cada perfil usa su color y pala equipados; el mapa y el borde corresponden a la configuración del anfitrión. Al crear una sala, el anfitrión puede copiar el código desde la sala de espera.

## Controles

- **Un jugador:** mueve la pala con `W` / `S`, las flechas o el ratón/pantalla táctil.
- **Dos jugadores o cooperativo local:** el jugador 1 usa `W` / `S` y el jugador 2 usa `↑` / `↓`.
- **Pausa:** botón de pausa, `Espacio`, `P` o `Escape`.
- **Multijugador:** usa los controles en pantalla del dispositivo que controla tu pala.
- **Debug:** el anfitrión de una sala multijugador puede abrir el panel con `Shift + D`. Mientras está activo, `+` / `-` / `0` ajustan o restauran el tamaño de su pala y `B` / `R` aumentan o reinician la velocidad de la pelota; una partida con debug no guarda estadísticas.

## Dificultad y desbloqueables

En las partidas contra la IA, ganar en Fácil desbloquea Normal y ganar en Normal desbloquea Difícil. ROGER está disponible en el modo 1 vs IA; al derrotarlo se desbloquea el duelo contra LURK. Los perfiles guardan el progreso y los aspectos exclusivos asociados a los jefes.

El oro se guarda y aparece en el perfil, pero por ahora no tiene una forma normal de ganarse o gastarse durante las partidas. No hay todavía una tienda ni un sistema de ítems.
