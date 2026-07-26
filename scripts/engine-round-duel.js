/**
 * Base para minijuegos de "los dos tiran a la vez, gana el más alto".
 * Sin información oculta ni turnos: cada jugador tira cuando quiere, y en
 * cuanto los dos han tirado se resuelve la ronda. Se sigue jugando hasta que
 * alguien llega a `roundsToWin` rondas ganadas (empates no cuentan como
 * ronda, se repiten).
 *
 * `DiceDuelGame` (mejor de 5) y `PulsosGame` (una sola tirada) son
 * simplemente configuraciones distintas de esta misma clase.
 */
export class RoundDuelGame {
  constructor({ id, players, wagerCp, roundsToWin = 1, dieSides = 6 }) {
    this.id = id;
    this.wagerCp = wagerCp;
    this.roundsToWin = roundsToWin;
    this.maxRounds = roundsToWin * 2 - 1; // p.ej. al mejor de 5 = hasta 5 rondas decisivas
    this.dieSides = dieSides;
    this.players = players.map((p) => ({
      id: p.id,
      name: p.name,
      actorId: p.actorId ?? null,
      isAI: !!p.isAI,
      roundsWon: 0,
      ready: false,
      lastRoll: null,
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
    throw new Error(`Acción desconocida: ${actionType}`);
  }

  /* ---- Reglas propias ---- */

  markReady(playerIndex) {
    if (this.status !== "rolling") throw new Error("No se puede tirar ahora mismo.");
    const p = this.players[playerIndex];
    if (p.ready) throw new Error("Ya has tirado esta ronda; espera a tu rival.");
    p.ready = true;
    p.lastRoll = 1 + Math.floor(Math.random() * this.dieSides);
    this.log.push(`${p.name} tira un ${p.lastRoll}.`);
    if (this.players.every((pl) => pl.ready)) this._resolveRound();
  }

  _resolveRound() {
    const [a, b] = this.players;
    this.status = "reveal";
    if (a.lastRoll === b.lastRoll) {
      this._tie = true;
      this.log.push(`Empate a ${a.lastRoll}. Se repite la ronda.`);
    } else {
      this._tie = false;
      const winner = a.lastRoll > b.lastRoll ? a : b;
      winner.roundsWon += 1;
      this.log.push(`${winner.name} gana la ronda ${this.round} (${a.lastRoll} vs ${b.lastRoll}).`);
    }
  }

  /** Tras la breve pausa de revelado: siguiente ronda, o fin de la partida. */
  advanceAfterReveal() {
    const [a, b] = this.players;
    if (!this._tie) {
      if (a.roundsWon >= this.roundsToWin || b.roundsWon >= this.roundsToWin || this.round >= this.maxRounds) {
        this.status = "ended";
        this.winnerId = a.roundsWon > b.roundsWon ? a.id : b.id;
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

/** La IA aquí no tiene decisiones que tomar: siempre está lista a tirar en cuanto puede. */
export function aiTakeTurn() {
  return { action: "roll" };
}
