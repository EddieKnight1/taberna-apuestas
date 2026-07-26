import { cpToGpLabel } from "./currency.js";
import { animateDice } from "./dice3d.js";
import { colorForPlayerIndex } from "./player-colors.js";
import { getSetting } from "./settings.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Mesa de juego GENÉRICA para cualquier "duelo por rondas" (Duelo de Dados,
 * Pulsos, y cualquier otro que se añada con la misma interfaz). Al ser
 * público (sin información oculta), aquí SÍ se anima con Dice So Nice la
 * tirada de ambos jugadores en cuanto se conoce, en todos los clientes.
 *
 * Nota de diseño: esta clase NO importa games-registry.js a propósito (el
 * título se le pasa por parámetro) para no crear una dependencia circular
 * con el registro, que sí necesita importar esta clase.
 */
export class RoundDuelTableApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "taberna-round-duel",
    tag: "div",
    window: { icon: "fa-solid fa-dice" },
    position: { width: 380, height: "auto" },
  };

  static PARTS = {
    body: { template: "modules/taberna-apuestas/templates/round-duel.hbs" },
  };

  constructor(gameId, { label, ...options } = {}) {
    super(options);
    this.gameId = gameId;
    this.label = label ?? "Duelo";
    this._lastRolls = {};
  }

  get record() {
    return game.tabernaApuestas.games.get(this.gameId);
  }

  get title() {
    return this.label;
  }

  async _prepareContext() {
    const rec = this.record;
    if (!rec) return {};
    const g = rec.game;
    const meIndex = g.players.findIndex((p) => p.id === game.user.id);
    const me = g.players[meIndex];
    const showColors = !getSetting("sameDiceColorForAll");

    return {
      wagerGpEach: cpToGpLabel(g.wagerCp),
      wagerGpTotal: cpToGpLabel(g.wagerCp * 2),
      round: g.round,
      maxRounds: g.maxRounds,
      roundsToWin: g.roundsToWin,
      players: g.players.map((p, idx) => ({
        name: p.name,
        isAI: p.isAI,
        isMe: idx === meIndex,
        roundsWon: p.roundsWon,
        ready: p.ready,
        lastRoll: p.lastRoll,
        colorHex: showColors ? colorForPlayerIndex(idx).hex : null,
      })),
      canRoll: g.status === "rolling" && me && !me.ready,
      waitingForRival: g.status === "rolling" && me && me.ready,
      log: g.log.slice(-6),
      ended: g.status === "ended",
      winnerName: g.players.find((p) => p.id === g.winnerId)?.name ?? "",
    };
  }

  _onRender() {
    this.element.querySelectorAll("[data-action='roll']").forEach((btn) =>
      btn.addEventListener("click", () => game.tabernaApuestas.submitAction(this.gameId, "roll"))
    );
    this.element.querySelectorAll("[data-action='close-game']").forEach((btn) =>
      btn.addEventListener("click", () => {
        this.close();
        game.tabernaApuestas.games.delete(this.gameId);
      })
    );
    this._maybeAnimateDice();
  }

  /** Juego público: se anima la tirada de CUALQUIER jugador en cuanto se conoce, en todos los clientes. */
  _maybeAnimateDice() {
    const rec = this.record;
    if (!rec) return;
    const g = rec.game;
    const sides = g.dieSides ?? 6;
    g.players.forEach((p, idx) => {
      if (p.lastRoll != null && this._lastRolls[p.id] !== p.lastRoll) {
        this._lastRolls[p.id] = p.lastRoll;
        animateDice([p.lastRoll], sides, { colorsetId: colorForPlayerIndex(idx).colorsetId });
      } else if (p.lastRoll == null) {
        this._lastRolls[p.id] = null; // se reinicia entre rondas
      }
    });
  }
}
