# La Taberna de las Apuestas (prototipo v0.2)

Módulo de Foundry VTT para jugar minijuegos de apuestas contra la IA o
contra otro jugador, apostando el oro de la ficha de personaje. Pensado
para D&D 5e, Foundry v14.

Juegos disponibles:

- **Perudo (Dados del Mentiroso)**: dados ocultos, se sube la apuesta o se
  grita "¡Dudo!".
- **Duelo de Dados**: al mejor de 5 rondas (como un set de tenis), 1d6 cada
  ronda, gana el número más alto.
- **Pulsos** (solo 1 contra 1, no admite IA): cada ronda ambos tiran
  1d20 + un bono de habilidad. Gana quien consiga **3 tiradas ganadoras
  seguidas** (perder una reinicia la racha propia a 0). Cada tirada gasta
  1 punto del "aguante" de ese jugador (por defecto, su puntuación de
  Constitución); en cuanto se agota, sus tiradas siguientes llevan -1.
  Qué habilidad se usa depende de un ajuste del GM (ver "Settings" abajo):
  o siempre Atletismo (regla clásica), o la habilidad asociada a la
  característica más alta del personaje entre Fuerza, Destreza,
  Inteligencia, Sabiduría o Carisma (la Constitución no entra en esta
  comparación: esa es el aguante).
  > **Sobre el "pool de Constitución"**: usé la puntuación de Constitución
  > tal cual (p.ej. CON 14 = 14 tiradas de aguante antes de fatigarse), no
  > el modificador. Si preferís que sea el modificador (o cualquier otro
  > número), es un único cambio en `getAbilityScore` (`dnd5e-actor.js`) o
  > directamente en `buildPlayerExtra` de la entrada "pulsos" en
  > `games-registry.js`.

## Arquitectura (para añadir más minijuegos)

- `engine-*.js`: la lógica pura de cada juego, sin nada de Foundry.
  `engine-round-duel.js` es una base reutilizable de "los dos tiran a la
  vez, gana el más alto, al mejor de N rondas" — `engine-dice-duel.js` es
  solo una configuración de esa base. `engine-pulsos.js` es un motor
  independiente (su condición de victoria es una racha, no un total, y usa
  datos reales de la ficha), pero implementa la misma interfaz común.
  Cualquier motor debe implementar: `start()`, `getActingPlayerIndices()`,
  `applyAction(playerIndex, actionType, payload)`, y tener `.status`,
  `.winnerId`, `.log`, `.players`.
- `dnd5e-actor.js`: helpers reutilizables para leer bonos de habilidad
  (`getSkillBonus(actor, "ath")`) o puntuaciones de característica
  (`getAbilityScore(actor, "con")`) de una ficha dnd5e, para cualquier
  juego que necesite apoyarse en datos reales del personaje.
- `app-perudo.js` / `app-round-duel.js` / `app-pulsos.js`: las ventanas
  (ApplicationV2). Duelo de Dados usa la app y plantilla genéricas de
  "duelo por rondas"; Pulsos tiene las suyas propias porque su interfaz
  (rachas, aguante) es distinta.
- `apps.js`: el controlador genérico (retos, sockets, bote, IA) — no sabe
  nada de un juego en concreto, todo lo resuelve a través de
  `games-registry.js`. El estado de la partida se serializa copiando
  directamente todas las propiedades del motor, así que un motor nuevo
  puede tener sus propios campos sin tocar el controlador.
- `games-registry.js`: añade aquí un juego nuevo (motor + app + IA +
  etiqueta) y aparecerá solo en el portal y recibirá su propia macro.
  Admite `allowAI: false` (oculta el botón de IA; Pulsos lo usa) y
  `buildPlayerExtra(actor)` (datos calculados desde la ficha de cada
  jugador antes de crear la partida; Pulsos lo usa para el bono de
  Atletismo y el aguante).

## Dice So Nice

Si el módulo **Dice So Nice** está instalado y activo, las tiradas se
animan en pantalla; si no lo está, el módulo funciona igual mostrando solo
los números.

- **Perudo** (información oculta): la mano de cada jugador se anima solo en
  SU PROPIO cliente al repartirse; la mano del rival no se anima (ni se ve)
  hasta que alguien grita "¡Dudo!" y se revela.
- **Duelo de Dados / Pulsos** (sin información oculta): cada tirada se
  anima en pantalla en cuanto se conoce, en el cliente de ambos jugadores.

## Settings (Configurar ajustes → Módulos)

El GM puede ajustar estos interruptores desde el menú estándar de Foundry
(no hace falta ninguna pantalla propia):

- **Partidas máximas por jugador al día** (por defecto: 3): cuántas
  partidas —del juego que sea, el que el jugador elija— puede iniciar o
  aceptar cada jugador por día. 0 = sin límite. El contador se guarda como
  una flag en la propia ficha de usuario de cada jugador (se reinicia solo
  al cambiar de día) y se comprueba tanto al retar como al aceptar un reto.
- **El GM no cuenta para el límite diario** (activado por defecto).
- **Apuesta mínima (gp)** (por defecto: 1) y **Apuesta máxima (gp)** (por
  defecto: sin límite): límites de la cantidad apostable en cualquier
  juego.
- **Permitir jugar contra la IA**: interruptor general; si se desactiva,
  ningún juego ofrece esa opción aunque el juego en concreto la admita
  (Pulsos, por ejemplo, ya la tiene desactivada siempre, sea cual sea este
  ajuste).
- **Anunciar resultados en el chat** (activado por defecto): publica un
  mensaje en el chat del mundo con el ganador y el oro movido cada vez que
  termina una partida.
- **Mostrar todas las tiradas en el chat** (casilla, desactivada por
  defecto): si se marca, cada tirada/jugada de la partida (apuestas,
  "¡Dudo!", cada dado de cada ronda…) se publica también en el chat, no
  solo el resultado final. Desactivada por defecto para no llenar el chat
  de mensajes. Solo lo publica el cliente del anfitrión de cada partida,
  así que nunca se duplica.
- **Los jugadores pueden retar a Gamemasters** (desactivado por defecto):
  si está apagado, los usuarios con rol de Gamemaster no aparecen en la
  lista de rivales de los jugadores normales. El GM sí puede retar a
  cualquiera, esté esto activado o no.
- **Pulsos: característica a usar**: "Siempre Atletismo" (regla clásica) o
  "Característica más alta del personaje" (mira Fuerza/Destreza/
  Inteligencia/Sabiduría/Carisma y usa la habilidad asociada a la más
  alta).
- **Pulsos: habilidad asociada a Fuerza / Destreza / Inteligencia /
  Sabiduría / Carisma**: cinco desplegables (uno por característica, con
  las 18 habilidades de dnd5e para elegir) que solo se usan cuando el
  ajuste anterior está en modo "Característica más alta". Por defecto:
  Fuerza → Atletismo, Destreza → Juego de Manos, Inteligencia → Historia,
  Sabiduría → Percepción, Carisma → Persuasión — cambia cualquiera de
  estas cinco si tu mesa asocia otra habilidad a esa característica.
- **Usar Dice So Nice** (casilla): activa o desactiva la integración con
  el módulo Dice So Nice. Por defecto se marca sola en cuanto detecta que
  Dice So Nice está instalado y activo (y si no lo está, queda
  desmarcada); puedes desmarcarla igualmente si tienes Dice So Nice pero
  no quieres que la Taberna dispare animaciones.
- **Mismo color de dados para todos** (casilla, desactivada por defecto):
  por defecto cada jugador tiene asignado un color distinto, que se ve
  junto a su nombre en la mesa de juego (un punto de color) y que también
  colorea el borde de sus dados — tanto los que dibuja el propio módulo
  como, si Dice So Nice está activo, sus dados 3D. Marca esta casilla si
  prefieres que no haya ninguna distinción de color (ni el punto junto al
  nombre ni el borde de los dados) — sobre todo útil si no tienes Dice So
  Nice instalado y el color por jugador no te aporta nada.

## Instalación

**Opción A — desde el manifiesto (una vez publicado en GitHub):**
En Foundry, pestaña *Add-on Modules* → *Install Module*, y pega en
"Manifest URL":
```
https://github.com/TU-USUARIO/taberna-apuestas/releases/latest/download/module.json
```

**Opción B — manual:**
1. Copia la carpeta `taberna-apuestas` completa dentro de tu carpeta de datos
   de usuario de Foundry, en `Data/modules/`.
   (Ruta típica: `%localappdata%/FoundryVTT/Data/modules/` en Windows, o la
   que uses si tienes un servidor dedicado.)
2. Abre tu mundo, ve a **Ajustes → Gestionar Módulos** y activa
   **"La Taberna de las Apuestas"**.
3. Importante: para Foundry v14 el sistema dnd5e estable (5.2.5) **no es
   compatible**; necesitas la versión de pruebas 5.3.0 o superior
   (`https://github.com/foundryvtt/dnd5e/releases/download/release-5.3.0/system.json`).

## Cómo se juega

- Al cargar el mundo, el módulo crea automáticamente varias macros en tu
  barra de acceso rápido (hotbar):
  - **"Taberna de Apuestas"** abre el portal con todos los juegos
    disponibles.
  - **"Taberna: <nombre del juego>"** (una por cada juego del registro,
    p. ej. "Taberna: Perudo") abre directamente ese juego, sin pasar por
    el portal.
  Si en el futuro se añade un juego nuevo al módulo, la próxima vez que
  cargues el mundo se te creará su macro correspondiente sin duplicar las
  que ya tienes.
- Si no las ves en el hotbar, búscalas en el directorio de Macros de la
  barra lateral, o ejecuta `game.tabernaApuestas.openCasino()` /
  `game.tabernaApuestas.openCasino({ onlyGameId: "perudo" })` desde la
  consola de macros.
- **Qué ficha ves para jugar**: si tienes un personaje asignado en tu
  Configuración de usuario de Foundry ("Character"), es siempre ese, y
  solo ese. Si no tienes ninguno asignado, se te ofrecen las fichas de
  tipo "character" sobre las que tienes permiso explícito de Propietario
  (no cuenta el acceso general que tenga tu rol, así que a un jugador
  nunca deberían aparecerle fichas de otros compañeros). Un GM sí puede
  elegir cualquier ficha.
- Elige tu personaje y la apuesta en gp.
- **Contra la IA**: empieza la partida al instante, todo se resuelve en tu
  cliente.
- **Contra otro jugador**: le llega un aviso emergente para aceptar o
  rechazar, con su propio personaje.
- Reglas de Perudo implementadas: 5 dados por jugador, ases como comodín,
  subir cantidad/cara, "¡Dudo!", pierde un dado quien se equivoca, se repite
  hasta que alguien se queda sin dados. **No** incluye todavía "calza"
  (acertar el número exacto) ni la ronda especial de "palifico" — son buenas
  ampliaciones para una v0.2.
- **El bote se cobra al empezar, no al terminar.** En cuanto se acepta la
  partida (o al elegir "jugar contra la IA"), cada jugador pierde su
  apuesta de su ficha inmediatamente — así se forma el "bote" real: la
  suma de las dos apuestas. Nadie puede terminar la partida y quedarse el
  dinero sin más, porque para cuando termina, ese dinero ya salió de su
  ficha desde el principio. Al acabar la partida, únicamente el ganador
  recibe el bote completo (su apuesta + la del rival) en su ficha; el
  perdedor no necesita hacer nada más porque ya pagó por adelantado.

## Limitaciones conocidas (léelas antes de usarlo con dinero "de verdad" del juego)

- Es un juego de confianza entre amigos: los dados de la mesa viajan por la
  red a ambos clientes, así que un jugador muy curioso con la consola del
  navegador podría verlos antes de tiempo. No hay validación anti-trampas.
  Esto también aplica al límite diario de partidas: se guarda y se
  comprueba en el propio cliente del jugador (vía flags de su ficha de
  usuario), así que alguien decidido a base de la consola podría saltárselo;
  para el uso normal en mesa es suficiente.
- Solo soporta partidas 1 contra 1.
- Solo funciona con actores de tipo "character" del sistema dnd5e (lee/escribe
  `system.currency`, y en Pulsos también `system.skills.*` / `system.abilities.*`).
- Si el jugador retado se desconecta a mitad de partida, la partida se queda
  colgada: de momento no hay gestión de abandono/timeout.

## Ideas para siguientes iteraciones

- Añadir "calza" y "palifico" a Perudo.
- Convertir Pulsos en un minijuego de tensión/QTE en tiempo real (la
  interfaz común ya está preparada para sustituir el motor sin tocar el
  resto del módulo).
- Un juego de dados para beber, llevando la cuenta de "tragos" en vez de
  (o además de) el oro.
- Soporte multi-sistema (Pathfinder 2e, etc.) generalizando `currency.js` y
  `dnd5e-actor.js`.

## Publicar una nueva versión (para el mantenedor)

Antes de la primera publicación, sustituye `TU-USUARIO` y `TU-NOMBRE` por
los tuyos en `module.json` y `LICENSE`.

A partir de ahí, el ciclo para cada versión nueva es:

1. Haz tus cambios y haz commit/push a `main` (no hace falta tocar
   `module.json` a mano: el workflow ajusta la versión automáticamente).
2. En GitHub, crea un **tag** con el número de versión, p.ej. `1.1.0`
   (con o sin la `v` delante, da igual).
3. Publica una **Release** de GitHub a partir de ese tag.
4. El workflow `.github/workflows/release.yml` se dispara solo: ajusta
   `version` en `module.json` al número del tag, empaqueta el módulo en
   `module.zip`, y adjunta ambos ficheros a la Release.
5. El `manifest`/`download` de `module.json` apuntan siempre a
   `.../releases/latest/download/...`, así que en cuanto la Release
   termine de publicarse, cualquiera que ya tenga el módulo instalado verá
   la actualización disponible en Foundry sin que tengas que tocar nada
   más.

Si además quieres que aparezca en el buscador oficial de módulos de
Foundry (*Install Module* → lista integrada, no solo por URL), tienes que
enviarlo aparte desde
[foundryvtt.com/community/packages/create](https://foundryvtt.com/community/packages/create)
con la URL de tu `manifest`; eso ya es un paso manual en la web de
Foundry, no algo que se resuelva con ficheros del repositorio.

## Licencia

[MIT](LICENSE) — úsalo, modifícalo y compártelo con libertad.
