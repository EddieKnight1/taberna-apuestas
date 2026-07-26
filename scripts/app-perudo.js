import { WILD_FACE } from "./engine-perudo.js";
import { cpToGpLabel } from "./currency.js";
import { animateDice } from "./dice3d.js";
import { colorForPlayerIndex } from "./player-colors.js";
import { getSetting } from "./settings.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Mesa de juego de Perudo. Los dados de cada jugador son PRIVADOS hasta el "¡Dudo!". */
export class PerudoTableApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "taberna-perudo",
    tag: "div",
    window: { title: "TABERNA.PerudoTitle", icon: "fa-solid fa-dice-six" },
    position: { width: 420, height: "auto" },
  };

  static PARTS = {
    body: { template: "modules/taberna-apuestas/templates/perudo.hbs" },
  };

  constructor(gameId, { label, ...options } = {}) {
    super(options);
    this.gameId = gameId;
    this._lastOwnDiceKey = null;
    this._lastRevealLogLength = 0;
  }

  get record() {
    return game.tabernaApuestas.games.get(this.gameId);
  }

  async _prepareContext() {
    const rec = this.record;
    if (!rec) return {};
    const g = rec.game;
    const meIndex = g.players.findIndex((p) => p.id === game.user.id);
    const myTurn = g.status === "bidding" && g.turnIndex === meIndex;
    const revealPhase = g.status === "reveal" || g.status === "ended";
    const showColors = !getSetting("sameDiceColorForAll");

    const players = g.players.map((p, idx) => ({
      name: p.name,
      isAI: p.isAI,
      isMe: idx === meIndex,
      isTurn: g.status === "bidding" && idx === g.turnIndex,
      diceCount: p.diceCount,
      visibleDice: idx === meIndex || revealPhase ? p.dice : [],
      hiddenCount: idx === meIndex || revealPhase ? 0 : p.dice.length,
      colorHex: showColors ? colorForPlayerIndex(idx).hex : null,
    }));

    const faceOptions = [WILD_FACE, 2, 3, 4, 5, 6].map((f) => ({
      value: f,
      label: f === WILD_FACE ? "Ases (comodín)" : String(f),
    }));

    return {
      wagerGpEach: cpToGpLabel(g.wagerCp),
      wagerGpTotal: cpToGpLabel(g.wagerCp * 2),
      players,
      currentBid: g.currentBid
        ? {
            quantity: g.currentBid.quantity,
            faceLabel: g.faceLabel(g.currentBid.face),
            playerName: g.players[g.currentBid.playerIndex].name,
          }
        : null,
      firstPlayerName: g.players[g.turnIndex]?.name,
      turnPlayerName: g.players[g.turnIndex]?.name,
      myTurn,
      suggestedQuantity: (g.currentBid?.quantity ?? 0) + 1,
      faceOptions,
      log: g.log.slice(-6),
      ended: g.status === "ended",
      winnerName: g.players.find((p) => p.id === g.winnerId)?.name ?? "",
    };
  }

  _onRender() {
    this.element.querySelectorAll("[data-action='place-bid']").forEach((btn) =>
      btn.addEventListener("click", () => {
        const quantity = Number(this.element.querySelector("input[name='bid-quantity']").value);
        const face = Number(this.element.querySelector("select[name='bid-face']").value);
        game.tabernaApuestas.submitAction(this.gameId, "bid", { quantity, face });
      })
    );
    this.element.querySelectorAll("[data-action='call-dudo']").forEach((btn) =>
      btn.addEventListener("click", () => game.tabernaApuestas.submitAction(this.gameId, "dudo"))
    );
    this.element.querySelectorAll("[data-action='close-game']").forEach((btn) =>
      btn.addEventListener("click", () => {
        this.close();
        game.tabernaApuestas.games.delete(this.gameId);
      })
    );
    this._maybeAnimateDice();
  }

  /** Anima con Dice So Nice: mi mano es privada (solo yo la veo); la del rival, solo al "revelarse". */
  _maybeAnimateDice() {
    const rec = this.record;
    if (!rec) return;
    const g = rec.game;
    const meIndex = g.players.findIndex((p) => p.id === game.user.id);
    if (meIndex === -1) return;
    const me = g.players[meIndex];

    const ownKey = `${g.round ?? 0}:${me.dice.join(",")}`;
    if (me.dice.length && ownKey !== this._lastOwnDiceKey) {
      this._lastOwnDiceKey = ownKey;
      // Tirada PRIVADA: solo se llama en mi propio cliente.
      animateDice(me.dice, 6, { colorsetId: colorForPlayerIndex(meIndex).colorsetId });
    }

    if ((g.status === "reveal" || g.status === "ended") && g.log.length !== this._lastRevealLogLength) {
      this._lastRevealLogLength = g.log.length;
      const opponentIndex = g.players.findIndex((_, i) => i !== meIndex);
      const opponent = g.players[opponentIndex];
      if (opponent?.dice?.length) {
        // Ya se ha destapado: ahora es pública.
        animateDice(opponent.dice, 6, { colorsetId: colorForPlayerIndex(opponentIndex).colorsetId });
      }
    }
  }
}
