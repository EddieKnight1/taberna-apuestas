import { RoundDuelGame } from "./engine-round-duel.js";

/**
 * Duelo de Dados: al mejor de 5 rondas (como un set de tenis), 1d6 cada
 * ronda. Primero en ganar 3 rondas se lleva el duelo.
 */
export class DiceDuelGame extends RoundDuelGame {
  constructor(config) {
    super({ ...config, roundsToWin: 3, dieSides: 6 });
  }
}

export { aiTakeTurn } from "./engine-round-duel.js";
