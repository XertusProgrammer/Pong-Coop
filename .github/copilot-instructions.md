# Instrucciones del proyecto

## Alcance y ubicación
- Lee package.json antes de verificar scripts.
- Scripts reales: start, build, test, test:unit, test:integration, test:e2e y test:architecture.
- Al crear, mover o renombrar archivos JS en frontend/, actualiza el script build de package.json y ejecuta npm run build.
- Rutas principales: frontend/js, frontend/js/game, frontend/js/ui, backend, shared y tests.
- `shared/` contiene lógica y constantes puras.
- `shared/` no importa de `frontend/` ni `backend/`.
- `backend/` no importa de `frontend/`.
- `frontend/` consume `shared/` directamente.
- Mantén estos límites en imports y tests/architecture/architecture.test.js.

## Comunicación y organización
- No uses reexportaciones intermedias.
- Importa desde el origen: shared/game/physics.js o shared/game/matchStats.js.
- No añadas globales a window/globalThis.
- Comunica módulos mediante import/export explícitos o objetos API devueltos por fábricas.
- Conserva __testGameApi y __testNetworkApi mínimos.
- Esos hooks deben estar condicionados a window.__PONG_ENABLE_TEST_HOOKS__.
- Mantén frontend/js/main.js delgado.
- No añadas lógica pura de simulación, reglas, efectos o resultados a main.js.
- No pongas lógica pura en frontend/js/game/canvasRenderer.js.
- Reutiliza localMatch.js, localSimulation.js, effects.js, matchStats.js y networkMatch.js.
- Reutiliza también profileRules.js, state.js, gameDataPersistence.js, network.js y shared/.
- Separa lógica pura que devuelve objetos planos de efectos secundarios (DOM, audio y persistencia).
- Evita microarchivos si la responsabilidad encaja en un módulo existente.

## Convenciones
- Usa exports nombrados para helpers, fábricas y servicios.
- Usa export default sólo para clases principales únicas del backend donde ya sea el patrón.
- Haz cambios mínimos y no reformatees finales LF/CRLF.
- No hagas refactors ajenos al cambio solicitado.
- Las comprobaciones de permisos y debug siguen siendo autoritativas en backend/.

## Verificación
- Tras cambios de código ejecuta npm test, npm run test:architecture y git diff --check.
- Si sólo se ejecutó un test parcial, indícalo explícitamente.
- No des por validada la suite completa por un test parcial.
- Actualiza tests/architecture/architecture.test.js al introducir una regla arquitectónica nueva.

## Registro
- Los cambios relevantes deben documentarse en CHANGELOG.md antes de terminar.
- Escribe entradas en español, al principio del registro y con fecha local.
- Resume qué cambió y su efecto; incluye verificaciones reales.
- No inventes cambios ni resultados.
- Omite consultas o revisiones que no cambien archivos.
- Omite cambios puramente generados en node_modules.
- Respeta una indicación explícita de no registrar la tarea.
