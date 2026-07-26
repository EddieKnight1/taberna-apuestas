export const WILD_FACE = 1; // los "ases" cuentan como comodín (regla clásica de Perudo)

/**
 * Estado y reglas de una partida de Perudo para 2 jugadores.
 * No conoce nada de Foundry: es lógica de juego pura, fácil de testear
 * y de reutilizar si algún día añadís más de 2 jugadores.
 */
export class PerudoGame {
  constructor({ id, players, wagerCp, startingDice = 5 }) {
    this.id = id;
    this.wagerCp = wagerCp;
    this.startingDice = startingDice;
    this.players = players.map((p) => ({
      id: p.id, // userId de Foundry, o "ai"
      name: p.name,
      actorId: p.actorId ?? null,
      isAI: !!p.isAI,
      diceCount: startingDice,
      dice: [],
    }));
    this.turnIndex = 0;
    this.currentBid = null; // { quantity, face, playerIndex }
    this.status = "lobby"; // lobby | bidding | reveal | ended
    this.log = [];
    this.winnerId = null;
  }

  get currentPlayer() {
    return this.players[this.turnIndex];
  }

  /* ---- Interfaz común que espera el controlador (ver apps.js) ---- */

  /** Arranca la partida: reparte la primera mano. */
  start() {
    this.rollAll(0);
  }

  /** Índices de jugadores que pueden actuar ahora mismo (aquí, solo a quien le toca). */
  getActingPlayerIndices() {
    return this.status === "bidding" ? [this.turnIndex] : [];
  }

  /** Punto de entrada único de acciones: así el controlador no necesita conocer los nombres reales. */
  applyAction(playerIndex, actionType, payload = {}) {
    if (actionType === "bid") return this.placeBid(playerIndex, payload);
    if (actionType === "dudo") return this.callDudo(playerIndex);
    throw new Error(`Acción desconocida para Perudo: ${actionType}`);
  }

  activePlayers() {
    return this.players.filter((p) => p.diceCount > 0);
  }

  totalDiceInPlay() {
    return this.players.reduce((sum, p) => sum + p.diceCount, 0);
  }

  faceLabel(face) {
    return face === WILD_FACE ? "ases (comodín)" : `${face}`;
  }

  /** Tira los dados ocultos de todos los jugadores con dados restantes. */
  rollAll(startingPlayerIndex = null) {
    this.players.forEach((p) => {
      p.dice = p.diceCount > 0
        ? Array.from({ length: p.diceCount }, () => 1 + Math.floor(Math.random() * 6))
        : [];
    });
    this.currentBid = null;
    this.status = "bidding";
    if (startingPlayerIndex !== null && this.players[startingPlayerIndex].diceCount > 0) {
      this.turnIndex = startingPlayerIndex;
    } else {
      this.turnIndex = this.players.findIndex((p) => p.diceCount > 0);
    }
  }

  /** ¿Es "bid" una subida legal sobre this.currentBid? */
  isValidBid(bid) {
    if (bid.quantity < 1 || bid.face < 1 || bid.face > 6) return false;
    const cur = this.currentBid;
    if (!cur) return true;
    if (bid.face === WILD_FACE && cur.face !== WILD_FACE) {
      // Pasar a comodines: basta la mitad (redondeado hacia arriba) de la cantidad actual
      return bid.quantity >= Math.ceil(cur.quantity / 2);
    }
    if (cur.face === WILD_FACE && bid.face !== WILD_FACE) {
      // Salir de comodines a un número normal: hace falta el doble + 1
      return bid.quantity >= cur.quantity * 2 + 1;
    }
    if (bid.face === cur.face) return bid.quantity > cur.quantity;
    return bid.quantity > cur.quantity;
  }

  placeBid(playerIndex, bid) {
    if (playerIndex !== this.turnIndex) throw new Error("No es tu turno.");
    if (!this.isValidBid(bid)) throw new Error("Esa apuesta no supera a la anterior.");
    this.currentBid = { quantity: bid.quantity, face: bid.face, playerIndex };
    this.log.push(`${this.players[playerIndex].name} apuesta ${bid.quantity} × ${this.faceLabel(bid.face)}`);
    this._advanceTurn();
  }

  _advanceTurn() {
    do {
      this.turnIndex = (this.turnIndex + 1) % this.players.length;
    } while (this.players[this.turnIndex].diceCount === 0);
  }

  /** Cuenta cuántos dados en la mesa cumplen una cara (contando comodines). */
  countFace(face) {
    let count = 0;
    for (const p of this.players) {
      for (const d of p.dice) {
        if (d === face || (face !== WILD_FACE && d === WILD_FACE)) count++;
      }
    }
    return count;
  }

  /** Un jugador duda de la apuesta actual. Resuelve la ronda y devuelve el resultado. */
  callDudo(playerIndex) {
    if (!this.currentBid) throw new Error("Todavía no hay apuesta que dudar.");
    const bid = this.currentBid;
    const actualCount = this.countFace(bid.face);
    const bidderWasWrong = actualCount < bid.quantity;
    const loserIndex = bidderWasWrong ? bid.playerIndex : playerIndex;
    this.players[loserIndex].diceCount -= 1;
    this.status = "reveal";
    this.log.push(
      `${this.players[playerIndex].name} duda. Había ${actualCount} × ${this.faceLabel(bid.face)} en la mesa ` +
      `(se apostaron ${bid.quantity}). ${this.players[loserIndex].name} pierde un dado.`
    );
    this.lastLoserIndex = loserIndex;
    return { actualCount, loserIndex, bidderWasWrong };
  }

  /** Tras el "reveal", continúa a la siguiente ronda o termina la partida. */
  advanceAfterReveal() {
    const alive = this.activePlayers();
    if (alive.length <= 1) {
      this.status = "ended";
      this.winnerId = alive[0]?.id ?? null;
      return;
    }
    // Empieza la ronda quien perdió el dado (si sigue vivo), regla habitual de Perudo.
    const loser = this.players[this.lastLoserIndex];
    const nextStarter = loser.diceCount > 0
      ? this.lastLoserIndex
      : this.players.findIndex((p) => p.diceCount > 0);
    this.rollAll(nextStarter);
  }

  toSummary() {
    return {
      id: this.id,
      wagerCp: this.wagerCp,
      status: this.status,
      turnIndex: this.turnIndex,
      currentBid: this.currentBid,
      log: this.log.slice(-6),
      winnerId: this.winnerId,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        diceCount: p.diceCount,
        isAI: p.isAI,
      })),
    };
  }
}

/**
 * IA sencilla basada en probabilidad esperada, no en aprendizaje.
 * Decide si duda de la apuesta actual o, si no, propone una subida razonable.
 */
export function aiTakeTurn(game, aiIndex) {
  const ai = game.players[aiIndex];
  const totalDice = game.totalDiceInPlay();
  const unknownDice = totalDice - ai.diceCount;
  const bid = game.currentBid;

  const expectedCount = (face, knownDice) => {
    const p = face === WILD_FACE ? 1 / 6 : 1 / 3; // 1/3 porque los ases también cuentan
    return knownDice + unknownDice * p;
  };

  if (bid) {
    const known = ai.dice.filter((d) => d === bid.face || (bid.face !== WILD_FACE && d === WILD_FACE)).length;
    const expected = expectedCount(bid.face, known);
    // Cuanto más se aleje la apuesta de lo esperado, más ganas de dudar.
    const overBid = bid.quantity - expected;
    const doubtChance = Math.max(0, Math.min(0.9, (overBid - 0.5) / totalDice + 0.15));
    if (bid.quantity > totalDice || Math.random() < doubtChance) {
      return { action: "dudo" };
    }
  }

  // Generar una subida "creíble": preferir la cara de la que más tiene en su propia mano.
  const counts = [0, 0, 0, 0, 0, 0, 0];
  ai.dice.forEach((d) => counts[d]++);
  let bestFace = 2;
  for (let f = 2; f <= 6; f++) if (counts[f] > counts[bestFace]) bestFace = f;

  let quantity, face;
  if (!bid) {
    face = bestFace;
    quantity = Math.max(1, counts[bestFace]);
  } else if (bid.face === WILD_FACE) {
    face = WILD_FACE;
    quantity = bid.quantity + 1;
  } else if (Math.random() < 0.3) {
    face = WILD_FACE;
    quantity = Math.ceil(bid.quantity / 2);
  } else if (bid.face < 6 && Math.random() < 0.5) {
    face = bid.face + 1;
    quantity = bid.quantity;
  } else {
    face = bid.face;
    quantity = bid.quantity + 1;
  }
  if (!game.isValidBid({ quantity, face })) {
    // Red de seguridad: si el heurístico falla, sube en 1 la cantidad de la cara actual.
    quantity = (bid?.quantity ?? 0) + 1;
    face = bid?.face ?? bestFace;
  }
  return { action: "bid", quantity, face };
}
