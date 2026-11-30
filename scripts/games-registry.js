import { PerudoGame, aiTakeTurn as perudoAI } from "./engine-perudo.js";
import { PerudoTableApp } from "./app-perudo.js";
import { DiceDuelGame, aiTakeTurn as diceDuelAI } from "./engine-dice-duel.js";
import { PulsosGame, aiTakeTurn as pulsosAI } from "./engine-pulsos.js";
import { RoundDuelTableApp } from "./app-round-duel.js";
import { PulsosTableApp } from "./app-pulsos.js";
import { getAbilityScore } from "./dnd5e-actor.js";
import { resolvePulsosSkill } from "./pulsos-skill.js";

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
// Desde la 1.3.0 aquí solo hay juegos de apuestas. La elaboración de pociones
// se fue a su propio módulo, El Taller de Elaboración de Pociones
// (taller-elaboracion-pociones).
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
];

export function getGameDef(id) {
  return GAMES.find((g) => g.id === id);
}

/** Los juegos de apuestas registrados. */
export function wagerGames() {
  return GAMES;
}
