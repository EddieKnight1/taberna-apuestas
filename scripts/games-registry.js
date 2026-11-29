import { PerudoGame, aiTakeTurn as perudoAI } from "./engine-perudo.js";
import { PerudoTableApp } from "./app-perudo.js";
import { DiceDuelGame, aiTakeTurn as diceDuelAI } from "./engine-dice-duel.js";
import { PulsosGame, aiTakeTurn as pulsosAI } from "./engine-pulsos.js";
import { RoundDuelTableApp } from "./app-round-duel.js";
import { PulsosTableApp } from "./app-pulsos.js";
import { PotionCraftingGame, aiTakeTurn as potionsAI } from "./engine-potions.js";
import { PotionCraftingApp } from "./app-potions.js";
import { getAbilityScore, getSaveBonus } from "./dnd5e-actor.js";
import { resolvePulsosSkill } from "./pulsos-skill.js";
import { craftingSkillBonuses } from "./crafting-skills.js";
import { potionChoices } from "./potions-catalog.js";
import { craftingAvailable } from "./dependencies.js";

// Añade aquí cada nuevo minijuego para que aparezca automáticamente en el
// portal, reciba su propia macro directa, y el controlador sepa cómo
// arrancarlo, procesar sus acciones y hacer jugar a la IA.
//
// EngineClass debe implementar: start(), getActingPlayerIndices(),
// applyAction(playerIndex, actionType, payload), y las propiedades
// .status ('reveal' | 'ended' | lo que sea intermedio), .winnerId, .log,
// .players[]. AppClass debe aceptar (gameId, options) igual que
// PerudoTableApp / RoundDuelTableApp / PulsosTableApp.
//
// allowAI (por defecto true): si es false, el portal no ofrece "jugar
// contra la IA" para ese juego (p.ej. Pulsos, que solo es 1 contra 1).
//
// kind ("wager" por defecto): a qué portal pertenece el juego. "wager" son los
// juegos de apuestas (La Taberna) y "crafting" los de elaboración (El Taller).
// Cada portal es una ventana distinta: openCasino() y openWorkshop().
//
// choiceLabel / choices (solo en juegos de elaboración): rótulo y opciones del
// desplegable con lo que se va a elaborar. Así el taller puede acoger mañana
// comida, armas o armaduras sin tocar el portal.
//
// solo (por defecto false): si es true, el juego es de UN jugador. El portal
// no ofrece rivales ni IA, no se envía nada por socket y al terminar no hay
// bote que repartir: el juego se liquida con su propia lógica (ver
// _settleSolo en apps.js). "Elaboración de Pociones" lo usa.
//
// buildPlayerExtra(actor) (opcional): datos extra que el controlador debe
// calcular a partir de la ficha de CADA jugador antes de crear la partida
// (p.ej. el bono de Atletismo), y que se añaden al objeto de ese jugador.
export const GAMES = [
  {
    id: "perudo",
    label: "Perudo — Dados del Mentiroso",
    icon: "fa-solid fa-dice-six",
    description: "Sube apuestas sobre los dados ocultos de la mesa o grita '¡Dudo!'.",
    EngineClass: PerudoGame,
    AppClass: PerudoTableApp,
    aiTurn: perudoAI,
  },
  {
    id: "dice-duel",
    label: "Duelo de Dados",
    icon: "fa-solid fa-dice",
    description: "Al mejor de 5 rondas (como un set de tenis): cada ronda, gana quien saque el número más alto.",
    EngineClass: DiceDuelGame,
    AppClass: RoundDuelTableApp,
    aiTurn: diceDuelAI,
  },
  {
    id: "pulsos",
    label: "Pulsos",
    icon: "fa-solid fa-hand-fist",
    description: "1 contra 1. Tirada de habilidad (Atletismo, o la asociada a tu característica más alta, según la configuración del mundo); gana quien consiga 3 tiradas seguidas. El aguante (Constitución) se agota con cada tirada.",
    EngineClass: PulsosGame,
    AppClass: PulsosTableApp,
    aiTurn: pulsosAI,
    allowAI: false,
    buildPlayerExtra: (actor) => {
      const { skillBonus, skillLabel } = resolvePulsosSkill(actor);
      return {
        rollBonus: skillBonus,
        skillLabel,
        conPool: getAbilityScore(actor, "con"),
      };
    },
  },
  {
    id: "potions",
    label: "Elaboración de Pociones",
    icon: "fa-solid fa-flask",
    description: "Elige una poción, paga los ingredientes y supera tres rondas de pruebas de habilidad. Lo que salga —y lo que salga mal— acaba en el objeto.",
    EngineClass: PotionCraftingGame,
    AppClass: PotionCraftingApp,
    aiTurn: potionsAI,
    allowAI: false,
    solo: true,
    kind: "crafting",
    choiceLabel: "Poción a elaborar",
    choices: potionChoices,
    buildPlayerExtra: (actor) => ({
      skillBonuses: craftingSkillBonuses(actor),
      // Para la salvación de los "Humos tóxicos" durante la elaboración.
      saveBonuses: { con: getSaveBonus(actor, "con") },
    }),
  },
];

export function getGameDef(id) {
  return GAMES.find((g) => g.id === id);
}

/** Tipo de portal al que pertenece un juego. */
export function gameKind(def) {
  return def.kind ?? "wager";
}

/**
 * Juegos de un portal. Los de elaboración desaparecen por completo si faltan
 * Midi-QOL o DAE: así no salen en el portal, no se les crea macro y no se
 * puede empezar una partida que luego no iba a poder aplicar sus efectos. Los
 * juegos de apuestas no dependen de nada y siguen disponibles.
 */
export function gamesOfKind(kind) {
  const all = GAMES.filter((g) => gameKind(g) === kind);
  if (kind === "crafting" && !craftingAvailable()) return [];
  return all;
}
