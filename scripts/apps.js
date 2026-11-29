import { actorFundsInCp, applyFundsDelta, gpToCp, cpToGpLabel } from "./currency.js";
import { GAMES, getGameDef, gamesOfKind } from "./games-registry.js";
import { MODULE_ID, getSetting } from "./settings.js";
import {
  getRemainingGamesToday, getDailyLimit, registerGamePlayed,
  getRemainingCraftsToday, getDailyCraftLimit, registerCraftDone,
} from "./daily-limit.js";
import { myPlayableActors } from "./actor-access.js";
import { RARITIES, getPotion } from "./potions-catalog.js";
import { getRoundSkills } from "./crafting-skills.js";
import { grantCraftedPotion } from "./potion-item.js";
import { applyEffectsToActor } from "./potion-consumption.js";
import { craftingAvailable, missingSummary } from "./dependencies.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const SOCKET_NAME = "module.taberna-apuestas";
const AI_ID = "ai";

/* ------------------------------------------------------------------ */
/*  Vestíbulo. Hay dos portales distintos y esta clase sirve a los dos: */
/*  - kind "wager": La Taberna, los juegos de apuestas contra alguien.  */
/*  - kind "crafting": El Taller, los juegos de elaboración en solitario*/
/*    (hoy pociones; mañana comida, armas o armaduras).                 */
/*  Con onlyGameId se muestra un único juego (para las macros directas).*/
/* ------------------------------------------------------------------ */
export class CasinoApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "taberna-casino",
    tag: "div",
    window: { icon: "fa-solid fa-dice" },
    position: { width: 380, height: "auto" },
  };

  static PARTS = {
    body: { template: "modules/taberna-apuestas/templates/casino.hbs" },
  };

  constructor({ onlyGameId, kind = "wager", ...options } = {}) {
    super(options);
    this.onlyGameId = onlyGameId ?? null;
    this.kind = kind;
  }

  get title() {
    if (this.onlyGameId) {
      const g = getGameDef(this.onlyGameId);
      if (g) return g.label;
    }
    return this.kind === "crafting"
      ? game.i18n.localize("TABERNA.WorkshopTitle")
      : game.i18n.localize("TABERNA.CasinoTitle");
  }

  async _prepareContext() {
    const myActors = myPlayableActors(game.user);
    const crafting = this.kind === "crafting";
    const pool = this.onlyGameId
      ? GAMES.filter((g) => g.id === this.onlyGameId)
      : gamesOfKind(this.kind);

    return crafting
      ? { crafting: true, actors: actorOptions(myActors), ...this._craftingContext(pool) }
      : { crafting: false, actors: actorOptions(myActors), ...this._wagerContext(pool) };
  }

  /** El Taller: cada juego trae su propio desplegable de qué elaborar. */
  _craftingContext(pool) {
    const remaining = getRemainingCraftsToday();
    return {
      games: pool.map((g) => ({
        id: g.id,
        label: g.label,
        icon: g.icon,
        description: g.description,
        choiceLabel: g.choiceLabel ?? "Qué elaborar",
        choices: typeof g.choices === "function" ? g.choices() : [],
      })),
      craftLimit: getDailyCraftLimit(),
      remainingCrafts: Number.isFinite(remaining) ? remaining : null,
      limitReached: Number.isFinite(remaining) && remaining <= 0,
    };
  }

  /** La Taberna: apuesta común y lista de rivales. */
  _wagerContext(pool) {
    const canChallengeGMs = game.user.isGM || getSetting("allowChallengingGM");
    const otherUsers = game.users
      .filter((u) => u.active && u.id !== game.user.id && (canChallengeGMs || !u.isGM))
      .map((u) => ({ id: u.id, name: u.name }));
    const aiGloballyAllowed = getSetting("allowAIOpponent");
    const games = pool.map((g) => ({
      id: g.id,
      label: g.label,
      icon: g.icon,
      description: g.description,
      allowAI: g.allowAI !== false && aiGloballyAllowed,
      users: otherUsers,
    }));

    const minWagerGp = getSetting("minWagerGp");
    const maxWagerGp = getSetting("maxWagerGp");
    let wagerDefault = Math.max(10, minWagerGp);
    if (maxWagerGp > 0) wagerDefault = Math.min(wagerDefault, maxWagerGp);
    let wagerHint = null;
    if (minWagerGp > 0 && maxWagerGp > 0) wagerHint = `Entre ${minWagerGp} y ${maxWagerGp} gp.`;
    else if (minWagerGp > 0) wagerHint = `Mínimo ${minWagerGp} gp.`;
    else if (maxWagerGp > 0) wagerHint = `Máximo ${maxWagerGp} gp.`;

    const remainingGames = getRemainingGamesToday();
    return {
      users: otherUsers,
      games,
      minWagerGp,
      maxWagerGp,
      wagerDefault,
      wagerHint,
      dailyLimit: getDailyLimit(),
      remainingGames: Number.isFinite(remainingGames) ? remainingGames : null,
      limitReached: Number.isFinite(remainingGames) && remainingGames <= 0,
    };
  }

  _onRender() {
    this.element.querySelectorAll("[data-action='challenge-ai']").forEach((btn) =>
      btn.addEventListener("click", () => this._challenge(null, btn.dataset.gameId))
    );
    this.element.querySelectorAll("[data-action='challenge-user']").forEach((btn) =>
      btn.addEventListener("click", () => this._challenge(btn.dataset.userId, btn.dataset.gameId))
    );
    this.element.querySelectorAll("[data-action='start-solo']").forEach((btn) =>
      btn.addEventListener("click", () => this._startSolo(btn.dataset.gameId))
    );
  }

  /** Juegos de elaboración: no hay rival ni apuesta común que leer. */
  _startSolo(gameType) {
    const actorId = this.element.querySelector("select[name='actorId']")?.value;
    if (!actorId) return ui.notifications.warn("Elige primero un personaje.");
    // Cada juego del taller tiene su propio desplegable dentro de su sección.
    const choiceId = this.element.querySelector(`select[data-choice-for='${gameType}']`)?.value;
    game.tabernaApuestas.startSoloGame({
      actor: game.actors.get(actorId),
      gameType,
      options: { choiceId },
    });
    this.close();
  }

  _readForm() {
    const actorId = this.element.querySelector("select[name='actorId']").value;
    const wagerGp = Number(this.element.querySelector("input[name='wager']").value);
    return { actorId, wagerGp };
  }

  async _challenge(toUserId, gameType) {
    const { actorId, wagerGp } = this._readForm();
    if (!actorId) return ui.notifications.warn("Elige primero un personaje.");
    if (!(wagerGp > 0)) return ui.notifications.warn("La apuesta debe ser mayor que 0.");

    const minWagerGp = getSetting("minWagerGp");
    const maxWagerGp = getSetting("maxWagerGp");
    if (wagerGp < minWagerGp) return ui.notifications.warn(`La apuesta mínima en este mundo es ${minWagerGp} gp.`);
    if (maxWagerGp > 0 && wagerGp > maxWagerGp) return ui.notifications.warn(`La apuesta máxima en este mundo es ${maxWagerGp} gp.`);

    const remaining = getRemainingGamesToday();
    if (Number.isFinite(remaining) && remaining <= 0) {
      return ui.notifications.warn(`Ya has jugado tus ${getDailyLimit()} partidas de hoy en La Taberna. Vuelve mañana.`);
    }

    const actor = game.actors.get(actorId);
    const wagerCp = gpToCp(wagerGp);
    if (actorFundsInCp(actor) < wagerCp) {
      return ui.notifications.error(game.i18n.localize("TABERNA.NotEnoughFunds"));
    }

    if (toUserId === null) {
      if (!getSetting("allowAIOpponent")) return ui.notifications.warn("Jugar contra la IA está desactivado en este mundo.");
      game.tabernaApuestas.startGameVsAI({ actor, wagerCp, gameType });
    } else {
      game.tabernaApuestas.sendChallenge({ toUserId, actor, wagerCp, gameType });
    }
    this.close();
  }
}

/* ------------------------------------------------------------------ */
/*  Controlador: retos, sockets, bote y reparto — genérico para        */
/*  cualquier juego registrado en games-registry.js                    */
/* ------------------------------------------------------------------ */
export class TabernaController {
  constructor() {
    this.games = new Map(); // sessionId -> { game, type, hostUserId, guestUserId, app, settled }
  }

  init() {
    game.socket.on(SOCKET_NAME, (msg) => this._onSocketMessage(msg));
  }

  /** La Taberna: los juegos de apuestas. */
  openCasino(options = {}) {
    return this._openPortal({ ...options, kind: "wager" });
  }

  /** El Taller: los juegos de elaboración. */
  openWorkshop(options = {}) {
    if (!craftingAvailable()) {
      ui.notifications.error(
        `El Taller de Elaboración necesita ${missingSummary()}. Pídele al GM que lo resuelva.`
      );
      return null;
    }
    return this._openPortal({ ...options, kind: "crafting" });
  }

  /**
   * Abre un portal. Si el renderizado falla (una plantilla que no carga, un
   * ajuste que no está), el usuario tiene que enterarse: una ventana que no
   * aparece y no dice nada es el peor de los fallos posibles.
   */
  _openPortal(options) {
    if (options.onlyGameId && !getGameDef(options.onlyGameId)) {
      ui.notifications.warn(`No existe ningún juego con el id "${options.onlyGameId}".`);
      return null;
    }
    try {
      const app = new CasinoApp(options);
      Promise.resolve(app.render(true)).catch((err) => reportPortalError(err));
      return app;
    } catch (err) {
      reportPortalError(err);
      return null;
    }
  }

  /**
   * Informe de estado, para cuando algo no responde. Se llama desde la consola
   * con game.tabernaApuestas.diagnose().
   */
  diagnose() {
    const report = {
      version: game.modules.get(MODULE_ID)?.version ?? "?",
      foundry: game.version,
      sistema: `${game.system?.id} ${game.system?.version}`,
      juegosApuestas: gamesOfKind("wager").map((g) => g.id),
      juegosElaboracion: gamesOfKind("crafting").map((g) => g.id),
      ajustesLegibles: {},
      compendiosConfigurados: getSetting("itemPacks"),
      personajesDisponibles: myPlayableActors(game.user).map((a) => a.name),
      partidasAbiertas: this.games.size,
    };
    for (const key of ["dailyGameLimit", "dailyCraftLimit", "automatePotionEffects", "applyMishapDamage"]) {
      try {
        report.ajustesLegibles[key] = game.settings.get(MODULE_ID, key);
      } catch {
        report.ajustesLegibles[key] = "NO REGISTRADO";
      }
    }
    console.log("Taberna de Apuestas | diagnóstico:", report);
    return report;
  }

  /* ---------------- vs IA (todo local, sin red) ---------------- */
  async startGameVsAI({ actor, wagerCp, gameType }) {
    const def = getGameDef(gameType);
    if (!def) return ui.notifications.warn(`El juego "${gameType}" no está registrado.`);
    if (def.allowAI === false) return ui.notifications.warn(`${def.label} solo se puede jugar contra otro jugador.`);
    if (!getSetting("allowAIOpponent")) return ui.notifications.warn("Jugar contra la IA está desactivado en este mundo.");

    const remaining = getRemainingGamesToday();
    if (Number.isFinite(remaining) && remaining <= 0) {
      return ui.notifications.warn(`Ya has jugado tus ${getDailyLimit()} partidas de hoy en La Taberna. Vuelve mañana.`);
    }

    // El bote se cobra AHORA, al aceptar jugar: así el jugador no puede
    // "arrepentirse" y quedarse con el dinero si pierde más tarde.
    try {
      await applyFundsDelta(actor, -wagerCp);
    } catch (err) {
      return ui.notifications.error(err.message);
    }
    await registerGamePlayed(game.user);

    const id = foundry.utils.randomID();
    const g = new def.EngineClass({
      id,
      wagerCp,
      players: [
        { id: game.user.id, name: actor.name, actorId: actor.id, ...extraFor(def, actor) },
        { id: AI_ID, name: "La Casa (IA)", isAI: true },
      ],
    });
    g.start();
    const record = { game: g, type: gameType, hostUserId: game.user.id, guestUserId: AI_ID, app: null, settled: false };
    this.games.set(id, record);
    record.app = new def.AppClass(id, { label: def.label });
    record.app.render(true);
  }

  /* ---------------- juego en solitario (elaboración) ---------------- */
  /**
   * Arranca un juego de un solo jugador. No hay reto, ni socket, ni bote: se
   * cobra el coste al empezar y al terminar se liquida con la lógica propia
   * del juego (ver _settleSolo).
   */
  async startSoloGame({ actor, gameType, options = {} }) {
    if (!craftingAvailable()) {
      return ui.notifications.error(
        `El Taller de Elaboración necesita ${missingSummary()}. Pídele al GM que lo resuelva.`
      );
    }
    const def = getGameDef(gameType);
    if (!def) return ui.notifications.warn(`El juego "${gameType}" no está registrado.`);
    if (def.solo !== true) return ui.notifications.warn(`${def.label} no es un juego en solitario.`);
    if (!actor) return ui.notifications.warn("Elige primero un personaje.");

    const potion = getPotion(options.choiceId ?? options.potionId);
    if (!potion) return ui.notifications.warn("Elige qué poción quieres elaborar.");

    const remaining = getRemainingCraftsToday();
    if (Number.isFinite(remaining) && remaining <= 0) {
      return ui.notifications.warn(
        `Ya has elaborado tus ${getDailyCraftLimit()} poción(es) de hoy. Vuelve mañana.`
      );
    }

    const rarity = RARITIES[potion.rarity];
    const costCp = gpToCp(getSetting(rarity.costSetting));
    if (actorFundsInCp(actor) < costCp) {
      return ui.notifications.error(
        `${actor.name} no tiene los ${cpToGpLabel(costCp)} gp que cuestan los ingredientes.`
      );
    }

    // Los ingredientes se pagan por adelantado y no se devuelven: es el riesgo
    // que justifica que elaborar salga mucho más barato que comprar.
    try {
      await applyFundsDelta(actor, -costCp);
    } catch (err) {
      return ui.notifications.error(err.message);
    }
    await registerCraftDone(game.user);

    const id = foundry.utils.randomID();
    const g = new def.EngineClass({
      id,
      wagerCp: costCp,
      players: [{ id: game.user.id, name: actor.name, actorId: actor.id, ...extraFor(def, actor) }],
      potion,
      dc: rarity.dc,
      roundSkills: getRoundSkills(),
    });
    g.start();
    const record = {
      game: g, type: gameType, hostUserId: game.user.id, guestUserId: null,
      solo: true, app: null, settled: false,
    };
    this.games.set(id, record);
    record.app = new def.AppClass(id, { label: def.label });
    record.app.render(true);
  }

  /* ---------------- retar a otro jugador ---------------- */
  sendChallenge({ toUserId, actor, wagerCp, gameType }) {
    const def = getGameDef(gameType);
    if (!def) return ui.notifications.warn(`El juego "${gameType}" no está registrado.`);

    const targetUser = game.users.get(toUserId);
    if (targetUser?.isGM && !game.user.isGM && !getSetting("allowChallengingGM")) {
      return ui.notifications.warn("Los jugadores no pueden retar a Gamemasters en este mundo.");
    }

    const remaining = getRemainingGamesToday();
    if (Number.isFinite(remaining) && remaining <= 0) {
      return ui.notifications.warn(`Ya has jugado tus ${getDailyLimit()} partidas de hoy en La Taberna. Vuelve mañana.`);
    }

    const sessionId = foundry.utils.randomID();
    // Todavía NO se cobra nada aquí: el rival puede rechazar el reto.
    this._pendingChallenge = { sessionId, gameType, toUserId, actor, wagerCp };
    game.socket.emit(SOCKET_NAME, {
      type: "challenge",
      toUserId,
      fromUserId: game.user.id,
      fromUserName: game.user.name,
      fromActorId: actor.id,
      fromActorName: actor.name,
      sessionId,
      gameType,
      gameLabel: def.label,
      wagerCp,
    });
    ui.notifications.info("Reto enviado. Esperando respuesta…");
  }

  async _onSocketMessage(msg) {
    if (msg.toUserId && msg.toUserId !== game.user.id) return; // no es para mí

    switch (msg.type) {
      case "challenge":
        return this._handleIncomingChallenge(msg);
      case "challengeResponse":
        return this._handleChallengeResponse(msg);
      case "challengeCancelled":
        return ui.notifications.warn("La partida se canceló: tu rival no pudo cubrir la apuesta.");
      case "state":
        return this._handleStateUpdate(msg);
      case "action":
        return this._handleIncomingAction(msg);
    }
  }

  async _handleIncomingChallenge(msg) {
    const remaining = getRemainingGamesToday();
    if (Number.isFinite(remaining) && remaining <= 0) {
      ui.notifications.warn(`${msg.fromUserName} te reta a ${msg.gameLabel}, pero ya has jugado tus ${getDailyLimit()} partidas de hoy.`);
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeResponse", toUserId: msg.fromUserId, sessionId: msg.sessionId, accepted: false, reason: "dailyLimit",
      });
    }

    if (game.user.isGM && !game.users.get(msg.fromUserId)?.isGM && !getSetting("allowChallengingGM")) {
      // Refuerzo por si alguien retó a un GM saltándose la interfaz (macro/consola).
      ui.notifications.warn(`${msg.fromUserName} intentó retarte, pero los jugadores no pueden retar a Gamemasters en este mundo.`);
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeResponse", toUserId: msg.fromUserId, sessionId: msg.sessionId, accepted: false, reason: "gmChallengeDisabled",
      });
    }

    const myActors = myPlayableActors(game.user);
    if (!myActors.length) {
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeResponse", toUserId: msg.fromUserId, sessionId: msg.sessionId, accepted: false,
      });
    }
    const content = `
      <p><strong>${msg.fromUserName}</strong> (${msg.fromActorName}) te reta a <strong>${msg.gameLabel}</strong> apostando
      <strong>${cpToGpLabel(msg.wagerCp)} gp</strong>.</p>
      <div class="form-group">
        <label>Responde con tu personaje:</label>
        <select name="myActor">
          ${myActors.map((a) => `<option value="${a.id}">${a.name}</option>`).join("")}
        </select>
      </div>`;
    const choice = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("TABERNA.ChallengeReceivedTitle") },
      content,
      buttons: [
        {
          action: "accept",
          label: game.i18n.localize("TABERNA.Accept"),
          callback: (event, button) => button.form.elements.myActor.value,
        },
        { action: "decline", label: game.i18n.localize("TABERNA.Decline") },
      ],
    });

    if (!choice || choice === "decline") {
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeResponse", toUserId: msg.fromUserId, sessionId: msg.sessionId, accepted: false,
      });
    }

    const myActor = game.actors.get(choice);
    const hasFunds = actorFundsInCp(myActor) >= msg.wagerCp;
    if (!hasFunds) {
      ui.notifications.error(game.i18n.localize("TABERNA.NotEnoughFunds"));
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeResponse", toUserId: msg.fromUserId, sessionId: msg.sessionId, accepted: false, reason: "funds",
      });
    }

    // Guardamos el reto pendiente para poder cobrar el bote en cuanto
    // recibamos el primer estado de la partida (ver _handleStateUpdate).
    this._pendingAcceptedChallenge = { sessionId: msg.sessionId, actor: myActor, wagerCp: msg.wagerCp };
    game.socket.emit(SOCKET_NAME, {
      type: "challengeResponse",
      toUserId: msg.fromUserId,
      sessionId: msg.sessionId,
      accepted: true,
      guestActorId: myActor.id,
      guestActorName: myActor.name,
      guestUserId: game.user.id,
      guestUserName: game.user.name,
    });
  }

  async _handleChallengeResponse(msg) {
    const pending = this._pendingChallenge;
    if (!pending || pending.sessionId !== msg.sessionId) return;
    this._pendingChallenge = null;

    if (!msg.accepted) {
      let reason = "El reto fue rechazado.";
      if (msg.reason === "funds") reason = game.i18n.localize("TABERNA.OpponentNotEnoughFunds");
      else if (msg.reason === "dailyLimit") reason = "Tu rival ya ha jugado sus partidas de hoy en La Taberna.";
      else if (msg.reason === "gmChallengeDisabled") reason = "Los jugadores no pueden retar a Gamemasters en este mundo.";
      return ui.notifications.warn(reason);
    }

    // Vuelvo a comprobar mis propios fondos (pudieron cambiar mientras esperaba)
    // y cobro mi apuesta AHORA, antes de repartir/empezar la partida.
    if (actorFundsInCp(pending.actor) < pending.wagerCp) {
      ui.notifications.error(game.i18n.localize("TABERNA.NotEnoughFunds"));
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeCancelled", toUserId: msg.guestUserId, sessionId: pending.sessionId,
      });
    }
    try {
      await applyFundsDelta(pending.actor, -pending.wagerCp);
    } catch (err) {
      ui.notifications.error(err.message);
      return game.socket.emit(SOCKET_NAME, {
        type: "challengeCancelled", toUserId: msg.guestUserId, sessionId: pending.sessionId,
      });
    }
    await registerGamePlayed(game.user);

    // Soy el anfitrión: creo la partida y la arranco.
    const def = getGameDef(pending.gameType);
    const guestActor = game.actors.get(msg.guestActorId);
    const g = new def.EngineClass({
      id: pending.sessionId,
      wagerCp: pending.wagerCp,
      players: [
        { id: game.user.id, name: pending.actor.name, actorId: pending.actor.id, ...extraFor(def, pending.actor) },
        { id: msg.guestUserId, name: msg.guestActorName, actorId: msg.guestActorId, ...extraFor(def, guestActor) },
      ],
    });
    g.start();
    const record = {
      game: g,
      type: pending.gameType,
      hostUserId: game.user.id,
      guestUserId: msg.guestUserId,
      settled: false,
    };
    this.games.set(g.id, record);
    record.app = new def.AppClass(g.id, { label: def.label });
    record.app.render(true);
    this._broadcastState(record);
  }

  _broadcastState(record) {
    // En solitario no hay a quién enviar el estado; y emitirlo sin
    // destinatario haría que lo procesaran TODOS los clientes conectados.
    if (record.solo) return void record.app?.render();
    game.socket.emit(SOCKET_NAME, {
      type: "state",
      toUserId: record.guestUserId,
      fromUserId: game.user.id,
      gameId: record.game.id,
      state: this._serializeFullGame(record),
    });
    record.app?.render();
  }

  _serializeFullGame(record) {
    // Copiamos TODAS las propiedades propias del motor (status, round, log,
    // players con sus dados/tiradas/rachas/etc.) tal cual: así cada juego
    // puede tener sus propios campos sin que el controlador necesite
    // conocerlos uno a uno. Esto es un juego "de confianza" entre amigos,
    // no un sistema anti-trampas a prueba de balas.
    return { type: record.type, ...record.game };
  }

  async _handleStateUpdate(msg) {
    // Soy el invitado: reconstruyo (o actualizo) mi copia local de la partida.
    let record = this.games.get(msg.gameId);
    if (!record) {
      const def = getGameDef(msg.state.type);
      if (!def) return console.error(`Taberna de Apuestas | Juego desconocido: ${msg.state.type}`);

      const pendingAccept = this._pendingAcceptedChallenge;
      if (pendingAccept?.sessionId === msg.gameId) {
        // Esta es la primera noticia de la partida: cobro mi apuesta al bote
        // antes de mostrar la mesa, exactamente igual que hace el anfitrión.
        try {
          await applyFundsDelta(pendingAccept.actor, -pendingAccept.wagerCp);
        } catch (err) {
          return ui.notifications.error(err.message);
        }
        await registerGamePlayed(game.user);
        this._pendingAcceptedChallenge = null;
      }
      const g = Object.assign(Object.create(def.EngineClass.prototype), msg.state);
      record = { game: g, type: msg.state.type, hostUserId: msg.fromUserId, guestUserId: game.user.id, isGuest: true, settled: false };
      record.app = new def.AppClass(g.id, { label: def.label });
      this.games.set(g.id, record);
      record.app.render(true);
    } else {
      Object.assign(record.game, msg.state);
      record.app?.render();
    }
    if (record.game.status === "ended") await this._settlePot(record);
  }

  /* ---------------- acciones de juego ---------------- */
  submitAction(gameId, actionType, payload = {}) {
    const record = this.games.get(gameId);
    if (!record) return;
    if (record.isGuest) {
      // Envío la acción al anfitrión para que la resuelva.
      game.socket.emit(SOCKET_NAME, { type: "action", toUserId: record.hostUserId, fromUserId: game.user.id, gameId, actionType, payload });
      return;
    }
    this._applyAction(record, game.user.id, actionType, payload);
  }

  _handleIncomingAction(msg) {
    const record = this.games.get(msg.gameId);
    if (!record || record.isGuest) return; // solo el anfitrión resuelve
    this._applyAction(record, msg.fromUserId, msg.actionType, msg.payload);
  }

  _applyAction(record, byUserId, actionType, payload) {
    const g = record.game;
    const playerIndex = g.players.findIndex((p) => p.id === byUserId);
    if (playerIndex === -1) {
      return console.error(
        `Taberna de Apuestas | No se encontró al jugador "${byUserId}" en la partida ${g.id}. ` +
          `Mensaje recibido:`, { byUserId, actionType, payload }
      );
    }
    const logLengthBefore = g.log.length;
    try {
      g.applyAction(playerIndex, actionType, payload);
    } catch (err) {
      return ui.notifications.warn(err.message);
    }
    this._announceNewLogEntries(record, logLengthBefore);

    record.app?.render();
    this._broadcastState(record);
    this._afterHostMove(record);
  }

  /** Tras cada movimiento resuelto por el anfitrión: gestiona revelado, IA y fin de partida. */
  _afterHostMove(record) {
    const g = record.game;
    if (g.status === "reveal") {
      setTimeout(async () => {
        const logLengthBefore = g.log.length;
        g.advanceAfterReveal();
        this._announceNewLogEntries(record, logLengthBefore);
        record.app?.render();
        this._broadcastState(record);
        if (g.status === "ended") await this._settlePot(record);
        else this._maybeRunAI(record);
      }, 2200);
    } else {
      this._maybeRunAI(record);
    }
  }

  /**
   * Publica en el chat del mundo las líneas del registro de la partida que
   * se hayan añadido desde `previousLength` (una tirada, una apuesta, un
   * "¡Dudo!", etc.). Solo lo hace el anfitrión, que es quien resuelve todas
   * las acciones, así el invitado nunca duplica el mensaje. Controlado por
   * el ajuste "Mostrar todas las tiradas en el chat" (desactivado por
   * defecto para no llenar el chat de mensajes).
   */
  _announceNewLogEntries(record, previousLength) {
    if (!getSetting("announceAllRollsInChat")) return;
    const newEntries = record.game.log.slice(previousLength);
    if (!newEntries.length) return;
    const def = getGameDef(record.type);
    for (const entry of newEntries) {
      ChatMessage.create({ content: `🎲 <strong>${def?.label ?? "La Taberna"}</strong>: ${entry}` }).catch((e) =>
        console.error("Taberna de Apuestas | No se pudo publicar la tirada en el chat:", e)
      );
    }
  }

  _maybeRunAI(record) {
    const g = record.game;
    const def = getGameDef(record.type);
    const actingIndices = g.getActingPlayerIndices?.() ?? [];
    const aiIndex = actingIndices.find((i) => g.players[i].isAI);
    if (aiIndex === undefined) return;
    setTimeout(() => {
      const decision = def.aiTurn(g, aiIndex);
      const logLengthBefore = g.log.length;
      try {
        g.applyAction(aiIndex, decision.action, decision);
      } catch (err) {
        return console.error("Taberna de Apuestas | Error en el turno de la IA:", err);
      }
      record.app?.render();
      this._announceNewLogEntries(record, logLengthBefore);
      this._broadcastState(record);
      this._afterHostMove(record);
    }, 1200);
  }

  /* ---------------- reparto del bote ---------------- */
  async _settlePot(record) {
    if (record.settled) return; // evita cobrar/pagar dos veces
    record.settled = true;

    if (record.solo) return this._settleSolo(record);

    const g = record.game;
    const meIndex = g.players.findIndex((p) => p.id === game.user.id);
    if (meIndex === -1) return; // no soy parte de esta partida

    const iWon = g.players[meIndex].id === g.winnerId;
    const def = getGameDef(record.type);
    if (iWon) {
      // El bote (mi apuesta + la del rival) ya estaba "guardado" desde el
      // principio: solo el ganador necesita tocar su ficha al final.
      const actor = game.actors.get(g.players[meIndex].actorId);
      if (actor) {
        await applyFundsDelta(actor, g.wagerCp * 2).catch((e) => ui.notifications.error(e.message));
      }
      ui.notifications.info(`¡Ganas el bote de ${cpToGpLabel(g.wagerCp * 2)} gp en ${def?.label ?? "el juego"}!`);

      if (getSetting("announceResultsInChat")) {
        const loser = g.players.find((p) => p.id !== g.winnerId);
        ChatMessage.create({
          content: `🎲 <strong>${def?.label ?? "La Taberna"}</strong>: ` +
            `<strong>${g.players[meIndex].name}</strong> gana la partida y se lleva ${cpToGpLabel(g.wagerCp * 2)} gp ` +
            `de <strong>${loser?.name ?? "su rival"}</strong>.`,
        }).catch((e) => console.error("Taberna de Apuestas | No se pudo publicar el resultado en el chat:", e));
      }
    } else {
      // El dinero ya se descontó al empezar la partida; no hay nada más que hacer.
      ui.notifications.warn(`Pierdes ${cpToGpLabel(g.wagerCp)} gp en ${def?.label ?? "el juego"}. Tu rival se lleva el bote.`);

      const winner = g.players.find((p) => p.id === g.winnerId);
      if (winner?.isAI && getSetting("announceResultsInChat")) {
        // La Casa (IA) no tiene cliente propio: lo anuncia el perdedor.
        ChatMessage.create({
          content: `🎲 <strong>${def?.label ?? "La Taberna"}</strong>: ` +
            `<strong>${winner.name}</strong> gana la partida y se lleva ${cpToGpLabel(g.wagerCp * 2)} gp ` +
            `de <strong>${g.players[meIndex].name}</strong>.`,
        }).catch((e) => console.error("Taberna de Apuestas | No se pudo publicar el resultado en el chat:", e));
      }
    }
  }

  /**
   * Cierre de un juego en solitario. De momento solo lo usa la elaboración de
   * pociones: no hay bote que repartir, lo que hay que hacer es entregar (o
   * no) el objeto resultante y contarlo en el chat.
   */
  async _settleSolo(record) {
    const g = record.game;
    const def = getGameDef(record.type);
    const actor = game.actors.get(g.players[0].actorId);

    await applyMishapDamage(actor, g);
    await applyMishapStatuses(actor, g);

    const result = await grantCraftedPotion(actor, g);
    record.craftResult = describeCraftResult(result, g);
    record.app?.render();

    if (result.created) ui.notifications.info(record.craftResult);
    else ui.notifications.warn(record.craftResult);

    if (getSetting("announceResultsInChat")) {
      const lines = [
        `⚗️ <strong>${def?.label ?? "Elaboración"}</strong>: <strong>${g.players[0].name}</strong> ` +
          `intenta elaborar ${g.potion.name} (CD ${g.dc}) y obtiene <strong>${g.qualityLabel}</strong> ` +
          `con ${g.successes} de 3 éxitos.`,
      ];
      for (const e of g.effects) lines.push(`<em>Efecto adicional — ${e.label}:</em> ${e.text}`);
      for (const dw of g.drawbacks) lines.push(`<em>Inconveniente — ${dw.label}:</em> ${dw.text}`);
      for (const m of g.mishaps) lines.push(`<em>Percance — ${m.label}:</em> ${m.text}`);
      ChatMessage.create({ content: lines.join("<br />") }).catch((e) =>
        console.error("Taberna de Apuestas | No se pudo publicar el resultado en el chat:", e)
      );
    }
  }
}

/**
 * Aplica a la ficha el daño de los percances (la explosión). La cifra ya viene
 * tirada por el motor; aquí solo se resta.
 *
 * dnd5e ha cambiado la firma de applyDamage entre versiones: la moderna acepta
 * una lista de {value, type} y la antigua un número. Se prueban las dos antes
 * de rendirse y avisar de que hay que restarlo a mano.
 */
async function applyMishapDamage(actor, g) {
  if (!getSetting("applyMishapDamage")) return;
  const pending = g.mishapDamage ?? [];
  if (!actor || !pending.length) return;

  for (const damage of pending) {
    if (!(damage.total > 0)) continue;
    try {
      if (typeof actor.applyDamage !== "function") throw new Error("applyDamage no disponible");
      try {
        await actor.applyDamage([{ value: damage.total, type: damage.type }]);
      } catch {
        await actor.applyDamage(damage.total);
      }
      ui.notifications.warn(`${actor.name} sufre ${damage.total} de daño por la explosión.`);
    } catch (err) {
      console.warn("Taberna de Apuestas | No se pudo aplicar el daño del percance:", err);
      ui.notifications.warn(
        `La explosión hace ${damage.total} de daño de ${damage.type}, pero no se pudo aplicar automáticamente: réstalo a mano.`
      );
    }
  }
}

/**
 * Aplica al alquimista las condiciones que se haya ganado durante la
 * elaboración (los "Humos tóxicos" cuya salvación ha fallado). La tirada ya la
 * ha resuelto el motor; aquí solo se pone la condición en la ficha.
 */
async function applyMishapStatuses(actor, g) {
  if (!getSetting("applyMishapDamage")) return;
  const pending = g.mishapStatuses ?? [];
  if (!actor || !pending.length) return;

  const effects = pending.map((entry) => ({
    name: `${entry.label} — ${entry.condition}`,
    img: "icons/svg/poison.svg",
    statuses: [...entry.statuses],
    duration: entry.seconds ? { seconds: entry.seconds } : {},
    description: `Percance durante la elaboración: ${entry.condition}.`,
  }));

  const ok = await applyEffectsToActor(actor, effects);
  if (ok) {
    ui.notifications.warn(`${actor.name} queda ${pending.map((p) => p.condition).join(", ")} por el percance.`);
  } else {
    ui.notifications.warn(
      `El percance deja a ${actor.name} ${pending.map((p) => p.condition).join(", ")}, pero no se pudo aplicar: hazlo a mano.`
    );
  }
}

/** Mensaje para el jugador sobre qué ha pasado con el objeto resultante. */
function describeCraftResult(result, g) {
  if (result.created) {
    const many = result.quantity > 1 ? ` (x${result.quantity})` : "";
    const manual = result.manual?.length
      ? ` Aplica a mano: ${result.manual.join(", ")}.`
      : "";
    return `${result.name}${many} se añade a tu inventario.${manual}`;
  }
  switch (result.reason) {
    case "failed":
      return "La elaboración se echó a perder: no hay ninguna poción que añadir.";
    case "notFound":
      return `No se encontró "${result.searched[0]}" en los compendios configurados, así que la poción no se ` +
        `ha creado en la ficha. Añade el compendio que la contenga en "Pociones: compendios de origen".`;
    case "noActor":
      return "No se pudo encontrar la ficha del personaje para añadirle la poción.";
    default:
      return `No se pudo crear la poción en la ficha: ${result.error ?? "error desconocido"}.`;
  }
}

function reportPortalError(err) {
  console.error("Taberna de Apuestas | No se pudo abrir el portal:", err);
  ui.notifications.error(
    "La Taberna no pudo abrir la ventana. Abre la consola (F12) para ver el error."
  );
}

function actorOptions(actors) {
  return actors.map((a) => ({ id: a.id, name: a.name }));
}

/** Datos extra (p.ej. bono de Atletismo) que un juego pida calcular a partir de la ficha de un jugador. */
function extraFor(def, actor) {
  return actor && def.buildPlayerExtra ? def.buildPlayerExtra(actor) : {};
}
