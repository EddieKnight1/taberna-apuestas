# La Taberna de las Apuestas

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
- **Elaboración de Pociones** (un solo jugador, sin apuesta y sin rival):
  eliges qué poción quieres elaborar, pagas los ingredientes por adelantado
  y afrontas tres rondas de pruebas de habilidad contra la CD de la poción.
  Los éxitos deciden la calidad, y la calidad decide si el objeto acaba con
  efectos adicionales o con inconvenientes. Ver la sección propia más abajo.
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

## El Taller de Elaboración

Los juegos de elaboración viven en un portal aparte del de apuestas, porque no
comparten nada: no hay rival, no hay apuesta y el premio es un objeto.

- `game.tabernaApuestas.openCasino()` → **La Taberna**: Perudo, Duelo de Dados
  y Pulsos.
- `game.tabernaApuestas.openWorkshop()` → **El Taller**: la elaboración.

Si algo no responde, `game.tabernaApuestas.diagnose()` vuelca en la consola
(F12) la versión, el sistema, los juegos registrados y los ajustes que se
pueden leer.

Cada portal crea sus propias macros en el hotbar. Un juego declara a cuál
pertenece con `kind: "wager"` o `kind: "crafting"` en el registro, y cada juego
del taller aporta su propio desplegable de qué elaborar, así que añadir mañana
comida, armas o armaduras no obliga a tocar el portal.

## Elaboración de Pociones

> Basado en el **"Potion Brewing Minigame"** de **Sanctum of Maps**
> ([enlace al original](https://www.patreon.com/sanctumofmaps/posts/potion-brewing-d-156380492)).
> Ver [Créditos](#créditos) para el detalle de qué viene de ahí y qué es
> adaptación propia.

A diferencia del resto de juegos, este es de **un solo jugador**: no hay
rival, no hay bote y el premio no es oro sino un objeto en la ficha.

**Cómo funciona.** El jugador elige una poción del catálogo (24 pociones en
cinco categorías). Esa elección fija la CD y el coste: la dificultad no es
aleatoria, se paga por ella. El coste se cobra al empezar y **no se devuelve
aunque la elaboración fracase** — ese riesgo es lo que justifica que elaborar
salga mucho más barato que comprar.

| Rareza | CD | Precio de referencia en tienda | Coste por defecto |
|---|---:|---:|---:|
| Común | 10 | 50 gp | 12 gp |
| Poco común | 12 | 200 gp | 50 gp |
| Rara | 14 | 1.000 gp | 250 gp |
| Muy rara | 16 | 5.000 gp | 1.250 gp |

Los cuatro costes son ajustables desde los settings del mundo.

**Las tres rondas.** En cada una, el jugador elige una habilidad de la lista de
esa ronda y tira contra la CD:

1. **Preparación** — Arcanos, Naturaleza, Medicina, Historia. Con éxito, además
   arrastra **+2 a la tirada de la ronda 2**.
2. **Elaboración** — Percepción, Juego de Manos, Investigación, Supervivencia.
   Al fallar, se tira en la tabla de **Percances**.
3. **Acabado** — Religión, Perspicacia, Interpretación. El éxito da un **Efecto
   Adicional**; el fallo, un **Inconveniente**.

Las tres listas son configurables: *Configurar ajustes → Módulos → Elaboración:
habilidades por ronda* abre una pantalla con las 18 habilidades de dnd5e en
casillas, una columna por ronda.

**Los percances pasan de verdad.** La elaboración ocurre durante el juego, así
que los percances afectan al alquimista en el momento: la *Explosión* tira su
1d6 y lo resta de los puntos de golpe, y los *Humos tóxicos* tiran la salvación
de Constitución del personaje contra la CD de la poción y le dejan Envenenado si
la falla. Todo queda escrito en el chat, y se puede desactivar con *Pociones:
aplicar el daño de los percances*.

**Resultado final.** Tres éxitos dan una poción perfecta (que suma un Efecto
Adicional más), dos una estándar, uno una poción débil (que suma un
Inconveniente más) y cero una elaboración fallida: sin poción y con un percance
encima.

**Las tablas van por categoría.** Los Efectos Adicionales y los Inconvenientes
son distintos para cada tipo de poción, para que no salga nunca un resultado
incoherente con lo que se está elaborando.

**El objeto resultante.** El módulo **no trae su propio compendio de pociones**:
clona el objeto original y le añade lo que haya salido. Así el objeto siempre
coincide con la versión de dnd5e que tenga cada mesa.

De dónde se clona es configurable: *Pociones: compendios de origen* guarda una
**lista ordenada** de compendios y se consultan en orden hasta dar con la
poción, porque el compendio del sistema dnd5e no las trae todas. El orden
decide además qué versión gana si un objeto está en varios. Si no aparece en
ninguno, el módulo avisa diciendo qué nombre buscó y no crea nada.

**Cuánto vale.** El precio del objeto creado **no se hereda del compendio de
origen**: se calcula desde el coste de elaboración, para que las dos puntas de
la economía estén ancladas a la misma cifra y un compendio con precios altos no
convierta la elaboración en una imprenta de dinero.

    precio = coste de elaboración × calidad × multiplicador de reventa

La calidad vale ×0,5 en una poción débil, ×1 en una estándar y ×2,5 en una
perfecta. Como lo normal es que un comerciante pague la mitad del precio
marcado, el multiplicador por defecto de 2 hace que el jugador recupere el
coste multiplicado por la calidad:

| Rareza | Débil | Estándar | Perfecta |
|---|---:|---:|---:|
| Común | 12 gp | 24 gp | 60 gp |
| Poco común | 50 gp | 100 gp | 250 gp |
| Rara | 250 gp | 500 gp | 1.250 gp |
| Muy rara | 1.250 gp | 2.500 gp | 6.250 gp |

Es decir: una poción débil se vende por la mitad de lo que costó hacerla, una
estándar por lo que costó, y solo una perfecta deja beneficio. Elaborar sigue
mereciendo mucho la pena para usar las pociones uno mismo, pero deja de ser un
negocio. El multiplicador es configurable, y puesto a 0 el objeto conserva el
precio del compendio.

**Qué hace el objeto por sí solo.** Con *Pociones: aplicar los efectos
automáticamente* activado (por defecto), la poción elaborada aplica de verdad
lo que dicen las tablas al consumirla:

- Coste de activación a acción adicional (*De trago rápido*).
- Un dado más o menos de curación o de daño (*Concentrada*, *Aguada*).
- Curación o daño maximizados, sin tirar (*Certera*, dosis doble en rarezas altas).
- Duración duplicada o a la mitad (*Persistente*, *Fugaz*).
- Efectos activos para los puntos de golpe temporales (*Vigorizante*), las
  condiciones (*Defectuosa* deja Envenenado), la velocidad (*Rígida*) y la
  desventaja en Sigilo (*Llamativa*).
- Retirar condiciones al beber (*Purificante* quita Envenenado).

Estos últimos los aplica el módulo directamente sobre quien consume la poción,
no la actividad de dnd5e: así funcionan aunque no tengas ningún token
seleccionado como objetivo y sin necesidad de Midi-QOL ni ningún otro módulo de
automatización.

Las fórmulas se tiran **al elaborar**, no al beber: la poción lleva escrito
*"+4 puntos de golpe temporales"*, no *"1d6"*.

Lo que depende del criterio del DM (*Compartida*, *Errática*, *Lenta*,
*Caduca*, ventajas situacionales…) no se puede automatizar: queda escrito en la
descripción marcado como **"aplícalo a mano"**, y el módulo lo lista al
terminar la elaboración para que nadie se lo encuentre por sorpresa. Dos
resultados de largo plazo (*Amarga* y *Con resaca*) crean un efecto en la ficha
sin mecánica asociada, solo como recordatorio con cronómetro.

**Lo que el módulo no arregla.** Si una poción del SRD no automatiza su propio
efecto —la Poción de fuerza de gigante no cambia la Fuerza al beberla, la
Poción de crecimiento no aplica *agrandar*— eso es del objeto base del sistema,
no de la elaboración: comprada en una tienda se comporta igual. Este módulo
añade lo que sale en las tablas encima del objeto, pero no reescribe las
pociones del SRD.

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

Los ajustes están repartidos en **tres bloques**. En la lista general solo
quedan los cuatro que comparten las dos mitades del módulo; el resto se edita
desde dos ventanas propias, que son además el corte del futuro split en dos
módulos independientes:

- **Configurar La Taberna** — límite diario, apuestas mínima y máxima, rivales
  y reglas de Pulsos.
- **Configurar El Taller** — límite diario de elaboraciones, costes por rareza,
  multiplicador de precio y automatización de los efectos.
- **Elaboración: habilidades por ronda** y **Pociones: compendios de origen**
  siguen teniendo su propia pantalla, porque no son simples campos.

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
- **Pociones: elaboraciones por jugador al día** (por defecto: 1): cuántas
  pociones puede intentar elaborar cada jugador por día. Lleva su **propia
  cuenta**, separada del límite de partidas de apuestas: elaborar una poción no
  gasta las partidas de Perudo del día, ni al revés. 0 = sin límite.
- **Pociones: coste de elaborar una común / poco común / rara / muy rara (gp)**:
  cuatro ajustes con el coste de cada rareza.
- **Pociones: compendios de origen** (botón): lista ordenada de compendios de
  los que se clonan las pociones originales, con casillas y flechas para
  ordenarlos.
- **Pociones: buscar también en el resto de compendios** (por defecto activado):
  red de seguridad si la poción no aparece en ninguno de los configurados.
- **Pociones: multiplicador del precio de la poción elaborada** (por defecto 2):
  de él sale el precio del objeto creado, junto con el coste de elaboración y la
  calidad. 0 conserva el precio que traiga el compendio de origen.
- **Pociones: aplicar los efectos automáticamente** (por defecto activado): que
  la poción elaborada haga lo que dicen las tablas al consumirla, en vez de
  dejarlo solo escrito.
- **Pociones: aplicar el daño de los percances** (por defecto activado): restar
  de la ficha el daño de la explosión.
- **Elaboración: habilidades por ronda** (botón): abre una pantalla propia para
  marcar con casillas qué habilidades se pueden usar en cada una de las tres
  rondas. No deja guardar una ronda sin ninguna habilidad.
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

## Requisitos

| | Versión |
|---|---|
| Foundry VTT | **14** o superior |
| Sistema dnd5e | **6.0.0** o superior |
| [Midi-QOL](https://foundryvtt.com/packages/midi-qol) | **14.7.0** o superior — **requerido** |
| [Dynamic Active Effects (DAE)](https://foundryvtt.com/packages/dae) | **14.6.4** o superior — **requerido** |
| [Dice So Nice](https://foundryvtt.com/packages/dice-so-nice) | opcional, para animar las tiradas |

Midi-QOL y DAE los necesita el **Taller de Elaboración**: resuelven las
salvaciones, aplican el daño a los objetivos y ofrecen las pociones como
reacción. Foundry no deja habilitar el módulo si no están instalados.

Además se comprueba en el arranque que estén **activos** y por encima de la
versión mínima, porque el manifiesto no cubre esos dos casos. Si algo falla, el
GM recibe un aviso, el Taller desaparece del portal y de las macros, y **los
juegos de apuestas siguen funcionando** — no dependen de nada.

> Midi-QOL requiere a su vez **libwrapper** y **socketlib**. Foundry te los
> ofrecerá al instalarlo.

## Instalación

**Opción A — desde el manifiesto:**
En Foundry, pestaña *Add-on Modules* → *Install Module*, y pega en
"Manifest URL":
```
https://github.com/EddieKnight1/taberna-apuestas/releases/latest/download/module.json
```

**Opción B — manual:**
1. Copia la carpeta `taberna-apuestas` completa dentro de tu carpeta de datos
   de usuario de Foundry, en `Data/modules/`.
   (Ruta típica: `%localappdata%/FoundryVTT/Data/modules/` en Windows, o la
   que uses si tienes un servidor dedicado.)
2. Instala **Midi-QOL** y **DAE** si no los tienes: sin ellos Foundry no deja
   habilitar este módulo.
3. Abre tu mundo, ve a **Ajustes → Gestionar Módulos** y activa
   **"La Taberna de las Apuestas"**.

## Cómo se juega

- **Las macros las crea solo el GM**, una única copia compartida que los
  jugadores ven y pueden ejecutar, dentro de una carpeta propia del módulo en
  el directorio de Macros. Si vienes de una versión anterior, al entrar como GM
  se limpian las duplicadas y las obsoletas y se te informa de lo que se ha
  borrado; puedes repetir la limpieza con
  `game.tabernaApuestas.cleanupMacros()`.
- Las macros del portal se colocan en tu hotbar **una sola vez**: si las quitas,
  no vuelven a aparecer.
- Macros que se crean:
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
  (acertar el número exacto) ni la ronda especial de "palifico".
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
- Aplicar mecánicamente (no solo por texto) los efectos de elaboración que
  tienen un equivalente en `system.activities` de dnd5e, cuando esa estructura
  se estabilice entre versiones.
- Soporte multi-sistema (Pathfinder 2e, etc.) generalizando `currency.js` y
  `dnd5e-actor.js`.

## Créditos

### Elaboración de Pociones

El minijuego de elaboración está basado en el **"Potion Brewing Minigame"** de
**Sanctum of Maps**:

https://www.patreon.com/sanctumofmaps/posts/potion-brewing-d-156380492

De ese material vienen la estructura del desafío (las tres rondas de
Preparación, Elaboración y Acabado con sus listas de habilidades), el recuento
de éxitos y fallos, la escala de calidad de la poción, la tabla de dificultad
por rareza y las tablas de Percances, Efectos Adicionales e Inconvenientes que
sirvieron de punto de partida.

Son adaptación propia de este módulo: la implementación en Foundry VTT, el
catálogo de 24 pociones, la separación de las tablas por categoría de poción
para que ningún resultado sea incoherente, el sistema de costes por rareza y la
automatización de los efectos sobre el objeto y la ficha.

Este módulo no está respaldado por Sanctum of Maps ni asociado a ellos. Si te
gusta el minijuego, apoya el original en su Patreon.

## Licencia

[MIT](LICENSE) — úsalo, modifícalo y compártelo con libertad.

La licencia MIT cubre el **código** de este módulo. Los créditos de terceros y
sus condiciones están detallados en el propio [LICENSE](LICENSE).
