const STREAK_TO_WIN = 3;
const FATIGUE_PENALTY = -1;

/**
 * Pulsos: 1 contra 1 (nunca contra la IA). Cada ronda ambos tiran
 * 1d20 + su bono de habilidad (Atletismo por defecto; o la habilidad
 * asociada a su característica más alta, según el modo configurado por el
 * GM — ver pulsos-skill.js). Gana quien consiga 3 tiradas ganadoras
 * SEGUIDAS (una derrota reinicia la racha propia a 0).
 *
 * Cansancio: cada tirada (gane, pierda o empate) gasta 1 punto del "pool"
 * de Constitución de ese jugador (por defecto, su puntuación de Constitución).
 * En cuanto el pool llega a 0, todas sus tiradas siguientes llevan -1.
 *
 * No hereda de RoundDuelGame porque su condición de victoria (racha) y sus
 * modificadores (ficha real) son distintos; aun así implementa la misma
 * interfaz común (start/getActingPlayerIndices/applyAction/status/...)
 * para poder usar el mismo controlador genérico.
 */
export class PulsosGame {
  constructor({ id, wagerCp, players }) {
    if (players.length !== 2) throw new Error("Pulsos solo se puede jugar entre dos jugadores.");
    this.id = id;
    this.wagerCp = wagerCp;
    this.players = players.map((p) => ({
      id: p.id,
      name: p.name,
      actorId: p.actorId ?? null,
      isAI: false, // Pulsos nunca admite IA.
      rollBonus: p.rollBonus ?? 0,
      skillLabel: p.skillLabel ?? "Atletismo",
      conPool: p.conPool ?? 10,
      streak: 0,
      ready: false,
      lastRoll: null, // { natural, total, fatigued }
    }));
    this.round = 1;
    this.status = "rolling"; // rolling | reveal | ended
    this.log = [];
    this.winnerId = null;
  }

  /* ---- Interfaz común que espera el controlador (ver apps.js) ---- */

  start() {
    this.status = "rolling";
  }

  getActingPlayerIndices() {
    if (this.status !== "rolling") return [];
    return this.players.reduce((acc, p, i) => (p.ready ? acc : [...acc, i]), []);
  }

  applyAction(playerIndex, actionType) {
    if (actionType === "roll") return this.markReady(playerIndex);
    throw new Error(`Acción desconocida para Pulsos: ${actionType}`);
  }

  /* ---- Reglas propias ---- */

  markReady(playerIndex) {
    if (this.status !== "rolling") throw new Error("No se puede tirar ahora mismo.");
    const p = this.players[playerIndex];
    if (p.ready) throw new Error("Ya has tirado esta ronda; espera a tu rival.");

    const fatigued = p.conPool <= 0;
    const natural = 1 + Math.floor(Math.random() * 20);
    const total = natural + p.rollBonus + (fatigued ? FATIGUE_PENALTY : 0);
    p.conPool = Math.max(0, p.conPool - 1);
    p.ready = true;
    p.lastRoll = { natural, total, fatigued };
    this.log.push(
      `${p.name} tira ${p.skillLabel}: ${natural} + ${p.rollBonus}` +
        `${fatigued ? " - 1 (cansancio)" : ""} = ${total}.`
    );
    if (this.players.every((pl) => pl.ready)) this._resolveRound();
  }

  _resolveRound() {
    const [a, b] = this.players;
    this.status = "reveal";
    if (a.lastRoll.total === b.lastRoll.total) {
      this._tie = true;
      this.log.push(`Empate a ${a.lastRoll.total}. Se repite la ronda (las rachas no cambian).`);
    } else {
      this._tie = false;
      const winner = a.lastRoll.total > b.lastRoll.total ? a : b;
      const loser = winner === a ? b : a;
      winner.streak += 1;
      loser.streak = 0;
      this.log.push(
        `${winner.name} gana la ronda ${this.round} (${a.lastRoll.total} vs ${b.lastRoll.total}). ` +
          `Racha: ${winner.streak}/${STREAK_TO_WIN}.`
      );
    }
  }

  /** Tras la breve pausa de revelado: siguiente ronda, o fin de la partida si alguien llegó a la racha. */
  advanceAfterReveal() {
    if (!this._tie) {
      const winner = this.players.find((p) => p.streak >= STREAK_TO_WIN);
      if (winner) {
        this.status = "ended";
        this.winnerId = winner.id;
        return;
      }
      this.round += 1;
    }
    this.players.forEach((p) => {
      p.ready = false;
      p.lastRoll = null;
    });
    this.status = "rolling";
  }
}

export const STREAK_TARGET = STREAK_TO_WIN;

/** Pulsos no admite IA; se exporta igualmente por si el registro la invoca alguna vez por error. */
export function aiTakeTurn() {
  return { action: "roll" };
}
