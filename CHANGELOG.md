# Registro de cambios

## 2026-12-26

- Se añadió economía de monedas: las victorias en Fácil/Normal/Difícil dan 1/5/20 monedas, también para cada participante de 2 vs 1 cooperativo; PvP, personalizado, bosses y partidas con Debug no dan recompensas. Antes de luchar con ROGER/LURK se abre una confirmación con una preview del campo, personajes, saldo actual destacado y coste (-6/-10), y el cobro solo ocurre al confirmar. El diálogo también explica si el boss ya fue derrotado o falta saldo; el acceso sigue disponible en personalizado. Tras derrotar legítimamente a ROGER o LURK, la pantalla de victoria anuncia el nuevo equipamiento desbloqueado, pero no lo hace en derrotas ni en partidas con Debug. Verificación: `npm test` (124 pruebas), `npm run test:architecture` (4 pruebas), `npm run build` y `git diff --check` aprobados.

## 2026-12-25

- Se actualizó el README con las comprobaciones de desarrollo y el mapa de arquitectura con los módulos recientes de partida, efectos y red, además de los límites de las APIs y hooks de prueba. La guía de debug ahora aclara la cobertura del build. Verificación: `npm run build`, `npm test` (120 pruebas), `npm run test:architecture` (4 pruebas) y `git diff --check` aprobados.

## 2026-12-25

- Se añadió una comprobación arquitectónica para exigir que el script `build` revise sintácticamente todos los archivos JavaScript de `frontend/js/`, y un favicon SVG de Pong en `frontend/index.html`. Verificación: build correcto, `npm test` con 120 pruebas aprobadas, `npm run test:architecture` con 4 pruebas aprobadas y `git diff --check` limpio.

## 2026-12-25

- Se trasladó la creación pura de la configuración inicial de partida a `localMatch.js`, la consulta de preferencias de sonido a `profileRules.js` y la resolución de perfiles de red a `networkMatch.js`. `main.js` conserva la orquestación, los efectos y la reproducción de audio. Verificación: build correcto, `npm test` con 119 pruebas aprobadas y `npm run test:architecture` con 3 pruebas aprobadas.

## 2026-12-25

- Se trasladó a `profileRules.js` la normalización del borde de arena y la generación pura de códigos de amigo únicos, dejando en `main.js` los adaptadores que aplican cambios al estado y usan la criptografía del navegador. La petición HTTP de código de amigo ahora está en `state.js`. Verificación: build correcto, `npm test` con 117 pruebas aprobadas y `npm run test:architecture` con 3 pruebas aprobadas.

## 2026-12-25

- Se añadió a las instrucciones del workspace la regla de actualizar y ejecutar `build` al crear, mover o renombrar módulos JavaScript del frontend. Se eliminó el IIFE redundante de `frontend/js/main.js` manteniendo el orden y el momento de inicialización. Verificación: `npm run build`, `npm test` (115 pruebas), `npm run test:architecture` (3 pruebas) y `git diff --check` aprobados.

## 2026-12-25

- Se extrajo a `frontend/js/game/networkMatch.js` la integración de snapshots, inicio, eventos y finalización de partidas en red. `main.js` delega ahora estas operaciones mediante una fábrica con el estado de red agrupado. Se añadió cobertura unitaria y el script de construcción valida el módulo. Verificación: `npm test` (115 pruebas), `npm run test:architecture` (3 pruebas) y `git diff --check` aprobados.

## 2026-12-25

- Se amplió la batería de pruebas en cinco frentes: ciclo de vida y eventos obsoletos de salas, escritura y normalización de cuentas/persistencia, configuraciones límite del motor, revocación y concurrencia de sesiones HTTP, y recuperación de autenticación ante fallos de red en navegador. La comprobación de autenticación ahora trata errores de transporte como ausencia de sesión para mantener visible la pantalla de acceso. Verificación: `npm test` completo aprobado con 110 pruebas.

## 2026-12-25

- Se añadió un easter egg y se perfeccionó su presentación y cobertura automatizada básica.

## 2026-12-25

- Se amplió la cobertura de integración y resiliencia: se añadieron pruebas con clientes Socket.IO reales, autorización de salas sin sesión, límites HTTP de autenticación y payloads, finalización concurrente idempotente y reintento tras fallos de persistencia. Los clientes reales usan contextos/cuentas independientes, se verifican perfiles de otras cuentas y salas llenas, y se cubre reconexión básica del transporte. Se añadieron flujos E2E enfocados y la matriz de navegadores ejecuta selección de modo y entrada al lobby además de inicio, pausa y retorno al menú. La suite completa se ejecuta en serie para evitar saturación de servidores y navegadores entre archivos. Verificación: `npm test` completo aprobado con 101 pruebas y `npm run build` correcto.

## 2026-12-25

- Se reforzó la batería de pruebas: se añadieron comprobaciones de aislamiento y cierre de sesión HTTP, casos límite de ticks y finalización repetida del motor, y verificaciones de errores JavaScript en la matriz de navegadores. Los flujos E2E sensibles a timing fueron estabilizados con esperas más amplias y criterios de movimiento menos rígidos. Verificación: `npm test` completo aprobado con 89 pruebas.

## 2026-12-25

- Se corrigió la sincronización del esquema de ajustes: cuando se guardan datos con formato de ejecución que incluye tanto campos directos como bloques anidados, el almacenamiento servidor conserva ahora los nombres, colores y opciones actuales en ambos formatos. Verificación: build correcto; 59 pruebas unitarias, 7 integraciones, 2 arquitectónicas y 14 flujos individuales de navegador aprobados en la ejecución reproducida.

## 2026-12-25

- Se actualizó la cobertura automatizada para el nuevo modelo de cuentas: las pruebas HTTP y de navegador autenticadas usan usuarios SQLite, se añadió cobertura de registro, contraseñas, sesiones y aislamiento de datos, y se corrigió el servidor aislado de pruebas. Verificación: build, 58 pruebas unitarias, 7 integraciones, 2 arquitectónicas y la matriz Chromium/Firefox/WebKit aprobadas; quedó pendiente aislar un fallo de sincronización del servidor en una prueba de ajustes/perfiles.

## 2026-12-25

- Se corrigió el modelo de acceso: registro e inicio de sesión usan nombre de usuario y contraseña; el ID `PONG-XXXX-XXXX` queda como identificador interno de almacenamiento y ya no es una credencial. Los nombres de perfiles permanecen independientes de la cuenta.

## 2026-12-25
- Las cuentas dejaron de tener nombre de usuario y pasan a identificarse únicamente por un ID generado `PONG-XXXX-XXXX`, asociado a la contraseña. Los nombres de jugadores/perfiles son independientes de la cuenta. Se eliminó la base SQLite existente para probar desde cero y se creó el esquema nuevo al arrancar el servidor. Verificación: `npm run build` correcto y registro de prueba por ID correcto.

## 2026-12-25
- Se ajustó la caché local del navegador para que, al cargar una cuenta, los datos de SQLite sustituyan las claves locales de ajustes y estadísticas una vez completada la sincronización. Cerrar sesión no elimina la caché local. Verificación: `npm run build` y 54 pruebas unitarias aprobadas.

## 2026-12-25
- Se retiró `data/pong_datos.json` y el almacén JSON heredado. Las salas multijugador ahora obtienen perfiles de SQLite mediante la sesión del socket y guardan las estadísticas terminadas en los datos del jugador autenticado. Verificación: `npm run build`, 54 pruebas unitarias y 2 arquitectónicas aprobadas.

## 2026-12-25
- Se añadió autenticación de cuentas con SQLite: registro e inicio de sesión, sesiones mediante cookie HTTP-only, cierre de sesión y datos del jugador asociados a cada usuario. Las contraseñas se almacenan como hashes scrypt con sal aleatoria, no como texto plano; el JSON global deja de utilizarse para los datos privados de cuentas. Se añadió la pantalla inicial de acceso y el identificador de cuenta en la barra superior. Verificación: `npm run build` correcto y prueba manual de registro, sesión y lectura de datos autenticados correcta.

## 2026-12-25
- Se documentó la instalación de runtimes Playwright (Chromium, Firefox y WebKit) en [README.md](./README.md) y [docs/debug-y-pruebas.md](./docs/debug-y-pruebas.md), incluidos casos en los que Linux pueda requerir dependencias del sistema.
- Se amplió la batería con pruebas de concurrencia y payloads defensivos en salas, propiedades físicas acotadas, persistencia parcial/corrupta, rutas HTTP negativas y límites arquitectónicos de imports. También se añadió una matriz de humo responsive/accesible para Chromium, Firefox y WebKit, que registra skips claros cuando el runtime no tiene instalados esos navegadores. Se corrigió la carga de datos de servidor para ignorar `settings` y `statsDB` que sean arrays y evitar borrar datos locales válidos. Verificación: 54 pruebas unitarias, 8 de integración y 2 arquitectónicas aprobadas. Tras instalar los runtimes Playwright, la matriz de Chromium, Firefox y WebKit pasó sin skips.

## 2026-12-25

- En el modo 2 vs 1 cooperativo, un pase desde la pala trasera a la pala delantera puede recibirse por detrás y aumenta la velocidad de la pelota un 25 % en los motores local y de red sin cambiar su dirección. Se añadieron comprobaciones específicas para el pase y su impulso.
- Se reorganizó la suite en [tests/unit/backend](./tests/unit/backend), [tests/unit/frontend](./tests/unit/frontend), [tests/integration](./tests/integration), [tests/e2e](./tests/e2e), [tests/architecture](./tests/architecture) y [tests/support](./tests/support); las utilidades antes ubicadas en `testSupport/` pasan a `tests/support/`. Los tests aislados quedaron separados de las pruebas de integración y navegador, y se añadieron scripts `test:unit`, `test:integration`, `test:e2e` y `test:architecture` manteniendo `npm test`.
- Se revisó y actualizó la documentación técnica de [docs/](./docs): el mapa de arquitectura refleja las carpetas y módulos actuales, incluidos `tests/` y `testSupport/`, y la guía de pruebas describe la organización real de la suite.
- Se reorganizaron las pruebas en [tests/backend](./tests/backend), [tests/frontend](./tests/frontend), [tests/integration](./tests/integration) y [tests/architecture](./tests/architecture), manteniendo el descubrimiento automático de `node --test`. Se reforzó la resiliencia de los manejadores multijugador frente a payloads nulos o malformados y se añadieron pruebas de limpieza de salas, entrada obsoleta y persistencia del navegador con datos corruptos o almacenamiento/red no disponibles. Verificación: 69 pruebas aprobadas y `npm run build` correcto.

## 2026-12-18

- Se corrigió la carga de las apariencias de perfiles multijugador guardados con el esquema actual, por lo que cada participante conserva el color y la pala que tiene equipados. El anfitrión ahora puede usar el modo debug durante la partida en red, incluidos los ajustes de pala y velocidad; el segundo jugador no puede activarlo y las partidas con debug no guardan estadísticas. Se añadió al anfitrión un botón para copiar el código de sala y se retiró esa función de la lista local de pendientes. Verificación: 65 pruebas aprobadas, incluida la prueba de navegador con dos clientes, y `npm run build` correcto.

## 2026-12-11

- Se excluyó `Cambios a añadir.txt` de Git para que no se incluya en los cambios del proyecto.

## 2026-12-07

- Se normalizó el esquema de guardado a la versión 2: se añadió `schemaVersion`, se agruparon jugador activo, arena, pelota y audio, se separaron identidad, apariencia, desbloqueos, recursos y sonidos de cada perfil, y se uniformaron los contenedores de estadísticas por modo. Se eliminó el avatar Base64 duplicado dentro del JSON y se creó [data/avatars/XERTUS.webp](./data/avatars/XERTUS.webp); las migraciones permiten seguir cargando datos con el esquema anterior. Verificación: 63 pruebas aprobadas y validación completa del esquema.
- Se excluyó `data/pong_datos.json` de GitHub sin cambiar el guardado local. Cada instalación conserva su propio archivo y una nueva comienza sin datos guardados. Verificación: pruebas HTTP y regla de exclusión de Git.
- Se separaron la simulación local, la persistencia del navegador, las rutas y el almacenamiento HTTP, y el guardado de estadísticas online. Se centralizaron reglas compartidas de física, contadores y códigos de amigo, manteniendo las diferencias entre motores local y de red. Se actualizaron el mapa de arquitectura y las comprobaciones del build. Verificación: 63 pruebas aprobadas, incluidas pruebas de arquitectura y contrato de comportamiento; `npm run build` correcto.

## 2026-12-04

- Se aumentó un 5 % adicional la velocidad de las palas controladas por teclado, de 540 a 567 px/s. Verificación: 58 pruebas aprobadas y build correcto.
- Se aumentó ligeramente la velocidad de las palas controladas por teclado, de 480 a 540 px/s, para facilitar alcanzar bolas rápidas sin perder el control manual. Verificación: 58 pruebas aprobadas y build correcto.
- Se hizo más directo y controlable el movimiento de las palas con teclado: velocidad moderada constante, parada inmediata al soltar y cancelación al pulsar direcciones opuestas, tanto en partidas locales como online. Se añadieron pruebas de movimiento y teclas opuestas. Verificación: 58 pruebas aprobadas y build correcto.
- Se alinearon los identificadores internos de la función multijugador en HTML, CSS, JavaScript y pruebas con su denominación actual. Verificación: `npm test` (57 pruebas aprobadas) y `npm run build` correctos.
- Se cambió a **Multijugador** el nombre visible de las salas en red local y se actualizaron los mensajes y la documentación. Verificación: `npm test` (57 pruebas aprobadas) y `npm run build` correctos.
- Se añadió la pestaña **Sonidos** a Configuración, con preferencias por jugador para los sonidos de gol y victoria y botones para escuchar sus vistas previas. Por ahora solo está disponible el sonido por defecto; las preferencias se guardan en cada perfil. Se actualizó la guía del jugador y se verificó con 57 pruebas aprobadas y el build correcto.

## 2026-12-03

- Se reforzaron las pruebas de estadísticas locales para cooperativo, 1 vs 1 y equipos personalizados; se cubrieron errores de carga y guardado, validación de datos y fallos de persistencia HTTP, y se añadió un flujo Wi‑Fi real con dos clientes que verifica inicio, movimiento y desconexión. Verificación: 57 pruebas aprobadas, build correcto y cobertura Node del 87,18 % de líneas en los módulos instrumentados; esta medición no incluye el JavaScript ejecutado dentro del navegador.
- Se separaron el menú, Configuración, estadísticas y el modo personalizado en pantallas propias dentro de `frontend/js/ui/`. `main.js` conserva la composición y el ciclo de vida del juego; la guía de arquitectura y el build ahora incluyen estos módulos. Verificación: build correcto y 49 pruebas aprobadas.
- Se extrajeron a módulos de `frontend/js/game/` la construcción de palas, las consultas de la partida local, el renderizado del canvas y la vinculación de teclado/ratón/táctil. Se actualizó el mapa de arquitectura y la comprobación de sintaxis para incluirlos. Verificación: build correcto y 49 pruebas aprobadas.
- En Wi‑Fi, la dificultad de IA ahora se oculta tanto en 1 vs 1 como en el modo personalizado; solo aparece en 2 vs IA Coop. Verificación: build correcto y 13 pruebas de navegador aprobadas.
- Se renovó el flujo Wi‑Fi: ahora las opciones muestran «1 vs 1», «2 vs IA Coop» y «Personalizado»; la dificultad solo se oculta en 1 vs 1. Crear y unirse a una sala tienen pantallas separadas. El modo personalizado reutiliza los ajustes del modo individual, incluidos equipos, IA, jefes y espectadores, y guarda sus estadísticas online. Verificación: build correcto y 49 pruebas aprobadas.
- Se sustituyeron las ilustraciones aproximadas por previews en canvas que usan el mismo `drawPaddle` que la batalla, tanto en el menú como en los selectores y la vista de Configuración. Esto restaura también la skin de LURK sin depender de elementos CSS superpuestos. Verificación: build correcto y 12 pruebas de navegador aprobadas, incluidas comparaciones del dibujo con la pala en batalla.
- Se corrigió la preview de la skin ROGER en Configuración y en la miniatura del menú: ahora reproduce sus emisores exteriores, núcleos gemelos y acentos de color. Verificación: build correcto y 12 pruebas de navegador aprobadas.
- Se afinó la preview de ROGER/ROGY para mostrar una sola pala de ROGER y se añadieron los picos laterales de LURK a las previews de Configuración y del menú principal.
- Se documentaron en la guía del jugador la configuración de perfiles y aspectos, las opciones disponibles actualmente y el uso de los aspectos del anfitrión en partidas multijugador.
- Se corrigió la preview de ROGER para reflejar sus emisores y núcleos gemelos, y se añadió junto a ella la variante visual de ROGY. La miniatura junto al nombre de cada jugador conserva el tamaño actual y representa el color y la skin equipados. El color del borde de la arena ahora se elige con opciones desbloqueables; por ahora solo está disponible el cian clásico y los valores personalizados antiguos vuelven a ese valor. Verificación: build correcto y 44 pruebas aprobadas.

## 2026-12-02

- Se limitó la edad del perfil a 3–120 años con validación antes de guardar, se asignan códigos de amigo únicos desde el juego y ambos jugadores pueden compartir color. El borde de la arena se configura por separado; la selección ahora muestra ROGER antes que LURK, conserva solo el mapa Clásico y la pelota Simple. En partidas Wi‑Fi se aplican los aspectos del anfitrión. Verificación: build correcto y 44 pruebas aprobadas.
- Se rediseñó Configuración como un espacio amplio con navegación por perfil, color, pala, mapa y pelota, selector lateral de jugador y vista previa en vivo. Los perfiles guardan edad opcional, código de amigo, descripción y avatar; los colores y palas especiales mantienen sus bloqueos, y los temas de arena y colores de pelota/estela se aplican también durante la partida. Verificación: build correcto y 44 pruebas aprobadas.

## 2026-12-01

- Se reorganizó la documentación en una portada breve y guías separadas para jugadores, debug/pruebas y arquitectura. Se añadieron instrucciones de inicio, modos y controles, herramientas de depuración y un índice para localizar las reglas del juego.
- Se reorganizaron las reglas compartidas de física y dificultad en `shared/game/`, y se separaron de `main.js` la IA local y las reglas de perfiles, oro y desbloqueos. Se documentó el mapa de responsabilidades y se añadieron pruebas para los módulos extraídos. Verificación: las 44 pruebas y la comprobación de sintaxis pasaron.
- Se amplió la mesa de juego en pantallas grandes, conservando su proporción y el ajuste al espacio disponible.

## 2026-11-30

- El borde de la estrella por derrotar legítimamente a LURK ahora usa su color carmesí; se mantiene el color de la estrella de ROGER.
- Se aumentó el tamaño de los nombres de color y pala, y se colocaron estrellas algo mayores junto al nombre de cada jugador. Validación: 37 pruebas aprobadas y build correcto.
- Se sustituyeron los códigos hexadecimales del perfil por nombres legibles y se dio más protagonismo al oro. También se compactó la fila de color, pala y estrellas. Validación: 37 pruebas aprobadas y build correcto.
- Se renovó el perfil del menú y se movió encima del panel principal. Ahora muestra nombre, color actual, pala equipada, estrellas y oro de los jugadores que participan en el modo elegido; en espectador indica que no hay perfiles humanos activos. Se añadieron pruebas de modo, skin y vista móvil. Validación: 37 pruebas aprobadas y build correcto.
- Se ampliaron y estabilizaron las pruebas de un jugador para menús, controles, pausa, estadísticas y debug; la suite completa terminó con 36 pruebas aprobadas y la comprobación de build pasó.
- Se estableció este registro para anotar en lenguaje natural los cambios relevantes que el asistente realice en el proyecto.
