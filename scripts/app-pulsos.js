import { cpToGpLabel } from "./currency.js";
import { animateDice } from "./dice3d.js";
import { STREAK_TARGET } from "./engine-pulsos.js";
import { colorForPlayerIndex } from "./player-colors.js";
import { getSetting } from "./settings.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Mesa de Pulsos: sin información oculta, así que toda tirada se anima públicamente. */
export class PulsosTableApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "taberna-pulsos",
    tag: "div",
    window: { icon: "fa-solid fa-hand-fist" },
    position: { width: 400, height: "auto" },
  };

  static PARTS = {
    body: { template: "modules/taberna-apuestas/templates/pulsos.hbs" },
  };

  constructor(gameId, { label, ...options } = {}) {
    super(options);
    this.gameId = gameId;
    this.label = label ?? "Pulsos";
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
      streakTarget: STREAK_TARGET,
      mySkillLabel: me?.skillLabel ?? "Atletismo",
      players: g.players.map((p, idx) => ({
        name: p.name,
        isMe: idx === meIndex,
        streak: p.streak,
        streakDots: Array.from({ length: STREAK_TARGET }, (_, i) => i < p.streak),
        conPool: p.conPool,
        fatigued: p.conPool <= 0,
        skillLabel: p.skillLabel,
        rollBonusLabel: p.rollBonus >= 0 ? `+${p.rollBonus}` : `${p.rollBonus}`,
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

  /** Juego público: se anima el d20 de cualquier jugador en cuanto se conoce, en todos los clientes. */
  _maybeAnimateDice() {
    const rec = this.record;
    if (!rec) return;
    const g = rec.game;
    g.players.forEach((p, idx) => {
      const natural = p.lastRoll?.natural ?? null;
      if (natural != null && this._lastRolls[p.id] !== natural) {
        this._lastRolls[p.id] = natural;
        animateDice([natural], 20, { colorsetId: colorForPlayerIndex(idx).colorsetId });
      } else if (natural == null) {
        this._lastRolls[p.id] = null; // se reinicia entre rondas
      }
    });
  }
}
