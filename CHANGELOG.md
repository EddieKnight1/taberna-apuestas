# Changelog

Todas las versiones notables del módulo se documentan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el versionado sigue [SemVer](https://semver.org/lang/es/).

## [1.2.0] — 2026-10-12

### Corregido

- **El precio de la poción elaborada ya no se hereda del compendio de origen.**
  El módulo nunca escribía `system.price`, así que el objeto creado se quedaba
  con el precio que trajera el compendio del que se clonaba. Como el coste de
  elaborar sale de los ajustes de este módulo y el precio de venta salía de un
  compendio que nadie controla, las dos puntas de la economía no se hablaban:
  según el compendio, una poción fabricada por 1.250 gp podía revenderse por
  quince mil. Fabricar para revender era dinero gratis.

  Ahora el precio se calcula desde el coste de elaboración:

      precio = coste de elaboración × calidad × multiplicador de reventa

  con la calidad en ×0,5 para una poción débil, ×1 para una estándar y ×2,5
  para una perfecta. Como los comerciantes suelen pagar la mitad del precio
  marcado, el multiplicador por defecto de 2 hace que el jugador recupere el
  coste multiplicado por la calidad: una débil se vende por la mitad de lo que
  costó, una estándar por lo que costó, y solo una perfecta deja margen.

  La regla funciona con cualquier compendio de origen, porque ya no depende de
  lo que diga el objeto original.

### Añadido

- Ajuste **"Pociones: multiplicador del precio de la poción elaborada"** (2 por
  defecto). Súbelo para que elaborar sea más rentable y bájalo para lo
  contrario; 0 conserva el precio del compendio y restaura el comportamiento
  anterior.
- La descripción del objeto creado indica en qué está valorado y cuántas veces
  el coste de elaboración representa esa cifra.

## [1.1.0] — 2026-08-30

### Añadido

**El Taller de Elaboración**, un portal aparte del de apuestas para los juegos
en solitario. `game.tabernaApuestas.openCasino()` abre La Taberna (Perudo,
Duelo de Dados y Pulsos) y `game.tabernaApuestas.openWorkshop()` abre El
Taller. Cada juego declara a cuál pertenece con `kind`, y los del taller
aportan su propio desplegable de qué elaborar, así que añadir más oficios
(comida, armas, armaduras) no obliga a tocar el portal. Cada portal crea sus
propias macros en el hotbar.

**Elaboración de Pociones**, el primer juego del taller. Está basado en el
*Potion Brewing Minigame* de **Sanctum of Maps** (ver Créditos).

- Catálogo de 24 pociones en cinco categorías (curación, mejora, resistencia,
  utilidad y ofensiva). El jugador elige cuál quiere elaborar, y esa elección
  fija la CD y el coste: la dificultad no es aleatoria, se paga por ella.
- Desafío de tres rondas de pruebas de habilidad. Los éxitos deciden la calidad
  final, y la calidad decide los efectos adicionales o los inconvenientes.
- Las tablas de resultados son **propias de cada categoría**, para que nunca
  salga un resultado incoherente con la poción que se está haciendo.
- Coste por defecto de 12 / 50 / 250 / 1.250 gp según rareza, un 25% del precio
  de referencia en tienda. Se cobra al empezar y no se devuelve.
- Las habilidades de cada ronda son configurables desde una pantalla propia con
  casillas.

**Los efectos se aplican de verdad al objeto y a la ficha**, no se quedan
escritos en la descripción:

- Coste de activación a acción adicional, dados de curación o daño arriba y
  abajo, curación o daño maximizados y duración escalada.
- Puntos de golpe temporales, condiciones, penalizadores de velocidad,
  desventaja en habilidades, agotamiento y retirada de condiciones al beber.
- Las fórmulas se tiran **al elaborar**, así que el objeto lleva una cifra
  concreta ("+4 puntos de golpe temporales") en vez de un "1d6" que nadie tira.
- Lo que depende del criterio del DM queda marcado como *"aplícalo a mano"* en
  la descripción y se avisa al terminar la elaboración.
- Los aplica el módulo sobre quien consume la poción, no la actividad de dnd5e:
  así funcionan sin token objetivo y sin necesidad de Midi-QOL.

**Los percances afectan al alquimista durante el juego.** La explosión tira su
1d6 con el tipo de daño de la poción y lo resta de los puntos de golpe. Los
humos tóxicos tiran la salvación de Constitución del personaje contra la CD y
le dejan Envenenado si la falla.

**Las pociones se clonan de compendios existentes**, no se redistribuyen. Se
configura una lista ordenada de compendios y se consultan en orden hasta dar
con la poción, porque el del sistema dnd5e no las trae todas.

**Soporte de juegos en solitario en el controlador** (`solo: true` en el
registro): sin reto, sin socket y sin bote, con su propia liquidación.

**Ajustes nuevos**: coste por rareza, límite diario de elaboraciones con cuenta
separada de las partidas de apuestas, compendios de origen y su búsqueda
ampliada, aplicar los efectos automáticamente, y aplicar el daño de los
percances.

**`game.tabernaApuestas.diagnose()`**: vuelca en la consola la versión, el
sistema, los juegos registrados, los ajustes legibles y los compendios
configurados.

### Corregido

- Se repone el workflow de release (`.github/workflows/release.yml`) y el
  `.gitignore`, que faltaban en el repositorio. Sin ellos no se generaban
  releases y las URLs de `manifest` y `download` del manifiesto no resolvían.
  El workflow ahora también comprueba la sintaxis de los scripts antes de
  empaquetar.
- El arranque del módulo era frágil: los ajustes se registraban antes de crear
  el controlador, así que el fallo de un solo ajuste dejaba
  `game.tabernaApuestas` sin existir y **todas** las macros dejaban de
  responder sin ningún mensaje. Ahora el controlador se crea primero, cada paso
  va aislado y los fallos se avisan en pantalla y en la consola.
- `getSetting()` ya no lanza si un ajuste no está registrado: devuelve su valor
  por defecto en vez de reventar la ventana que lo estaba leyendo.
- El README ya no se presenta como "prototipo v0.2".

## [1.0.0]

Primera versión pública.

### Juegos
- **Perudo (Dados del Mentiroso)**: dados ocultos, subir apuesta o "¡Dudo!".
- **Duelo de Dados**: al mejor de 5 rondas (estilo tenis), 1d6 por ronda.
- **Pulsos**: 1 contra 1 (no admite IA), racha de 3 tiradas ganadoras
  seguidas, con un pool de aguante (Constitución) que penaliza con -1 al
  agotarse. La habilidad usada es configurable: Atletismo fijo, o la
  asociada a la característica más alta del personaje (con la asociación
  característica → habilidad también configurable).

### Contra la IA o contra otro jugador
- Portal único con los tres juegos, y una macro directa por cada uno.
- Sistema de bote: la apuesta se cobra al empezar la partida (no al
  terminar), así nadie puede "arrepentirse" quedándose el dinero.
- Arquitectura pensada para añadir más minijuegos fácilmente (motor +
  ventana + IA + entrada en el registro).

### Settings del mundo
- Límite de partidas diarias por jugador (con exención opcional para el GM).
- Apuesta mínima y máxima.
- Activar o desactivar jugar contra la IA (interruptor general).
- Permitir que los jugadores reten a Gamemasters (desactivado por defecto).
- Anunciar resultados en el chat, y opción para anunciar también cada
  tirada individual (desactivada por defecto, para no llenar el chat).
- Modo de característica de Pulsos, y la habilidad asociada a cada una.
- Integración con Dice So Nice (activada sola si el módulo está instalado)
  y color de dados por jugador (con opción de desactivarlo).
