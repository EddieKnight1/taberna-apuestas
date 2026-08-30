import { TabernaController } from "./apps.js";
import { gamesOfKind } from "./games-registry.js";
import { registerSettings } from "./settings.js";
import { PLAYER_COLORS } from "./player-colors.js";
import { registerConsumptionHooks } from "./potion-consumption.js";

Hooks.once("init", () => {
  // ORDEN IMPORTANTE: el controlador se crea PRIMERO y fuera de cualquier
  // riesgo. Antes se registraban los ajustes antes que él, así que si el
  // registro de un solo ajuste fallaba, `game.tabernaApuestas` no llegaba a
  // existir y TODAS las macros dejaban de hacer nada, sin ningún mensaje.
  // Un fallo en una parte no puede tumbar el módulo entero.
  game.tabernaApuestas = new TabernaController();

  guard("registrar los ajustes", registerSettings);
  // Los efectos de las pociones elaboradas los aplica el módulo al consumirlas,
  // no la actividad de dnd5e (ver potion-consumption.js para el porqué).
  guard("registrar los hooks de consumo", registerConsumptionHooks);
});

/**
 * Ejecuta un paso de arranque sin dejar que su fallo detenga a los demás.
 * Avisa en pantalla y deja el error completo en la consola, porque un módulo
 * que falla en silencio es mucho peor que uno que falla ruidosamente.
 */
function guard(what, fn) {
  try {
    fn();
    return true;
  } catch (err) {
    console.error(`Taberna de Apuestas | Error al ${what}:`, err);
    ui.notifications?.error?.(
      `La Taberna de las Apuestas no pudo ${what}. Mira la consola (F12) para el detalle.`
    );
    return false;
  }
}

// Registra los colores de la Taberna como "colorsets" de Dice So Nice, para
// que los dados 3D de cada jugador salgan pintados de su color asignado
// (ver player-colors.js). Solo tiene efecto si Dice So Nice está instalado.
Hooks.once("diceSoNiceReady", (dice3d) => {
  for (const color of PLAYER_COLORS) {
    dice3d.addColorset({
      name: color.colorsetId,
      description: `Taberna de Apuestas — ${color.label}`,
      category: "Taberna de Apuestas",
      foreground: [color.foreground],
      background: [color.hex],
      outline: "#222222",
      texture: "none",
    });
  }
});

Hooks.once("ready", async () => {
  guard("iniciar el controlador", () => game.tabernaApuestas.init());
  try {
    await ensureAllMacros();
  } catch (err) {
    console.error("Taberna de Apuestas | Error al crear las macros:", err);
  }
  const version = game.modules.get("taberna-apuestas")?.version ?? "?";
  console.log(
    `Taberna de Apuestas | v${version} lista. ` +
      "game.tabernaApuestas.openCasino() para las apuestas, " +
      "game.tabernaApuestas.openWorkshop() para el taller, " +
      "game.tabernaApuestas.diagnose() si algo no responde."
  );
});

/**
 * Crea (una sola vez, por usuario) una macro para el portal completo y una
 * macro por cada juego del registro, dejándolas en la primera casilla libre
 * del hotbar. Si en el futuro se añade un juego nuevo a games-registry.js,
 * a este usuario se le creará su macro correspondiente la próxima vez que
 * cargue el mundo (no duplica las que ya existen).
 *
 * Nota: en Foundry v13+ el chat valida los comandos "/algo" contra una lista
 * interna antes de disparar cualquier hook, así que un comando de chat propio
 * como "/taberna" no es fiable; por eso usamos macros en su lugar.
 */
async function ensureAllMacros() {
  await ensureMacro("Taberna de Apuestas", "game.tabernaApuestas.openCasino();");
  for (const g of gamesOfKind("wager")) {
    await ensureMacro(`Taberna: ${g.label}`, `game.tabernaApuestas.openCasino({ onlyGameId: "${g.id}" });`);
  }

  const crafting = gamesOfKind("crafting");
  if (crafting.length) {
    await ensureMacro("Taller de Elaboración", "game.tabernaApuestas.openWorkshop();");
    for (const g of crafting) {
      await ensureMacro(`Taller: ${g.label}`, `game.tabernaApuestas.openWorkshop({ onlyGameId: "${g.id}" });`);
    }
  }
}

async function ensureMacro(name, command) {
  let macro = game.macros.find((m) => m.name === name && m.author?.id === game.user.id);
  if (!macro) {
    macro = await Macro.create({
      name,
      type: "script",
      img: name.startsWith("Taller") ? "icons/svg/lightning.svg" : "icons/svg/dice-target.svg",
      scope: "global",
      command,
    });
  }
  await assignToFirstFreeHotbarSlot(macro);
}

async function assignToFirstFreeHotbarSlot(macro) {
  const hotbar = game.user.hotbar ?? {};
  if (Object.values(hotbar).includes(macro.id)) return;
  const freeSlot = Array.from({ length: 50 }, (_, i) => i + 1).find((slot) => !hotbar[slot]);
  if (freeSlot) await game.user.assignHotbarMacro(macro, freeSlot);
}
