import { TabernaController } from "./apps.js";
import { GAMES } from "./games-registry.js";
import { registerSettings } from "./settings.js";
import { PLAYER_COLORS } from "./player-colors.js";

Hooks.once("init", () => {
  registerSettings();
  game.tabernaApuestas = new TabernaController();
});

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
  game.tabernaApuestas.init();
  await ensureAllMacros();
  console.log("Taberna de Apuestas | listo. Usa las macros del hotbar o game.tabernaApuestas.openCasino()");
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
  for (const g of GAMES) {
    await ensureMacro(`Taberna: ${g.label}`, `game.tabernaApuestas.openCasino({ onlyGameId: "${g.id}" });`);
  }
}

async function ensureMacro(name, command) {
  let macro = game.macros.find((m) => m.name === name && m.author?.id === game.user.id);
  if (!macro) {
    macro = await Macro.create({
      name,
      type: "script",
      img: "icons/svg/dice-target.svg",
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
