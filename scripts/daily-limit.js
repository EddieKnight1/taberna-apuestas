import { MODULE_ID, getSetting } from "./settings.js";

const FLAG_KEY = "dailyPlay"; // se guarda en user.flags["taberna-apuestas"].dailyPlay = { date, count }

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isExempt(user) {
  return getSetting("gmExemptFromDailyLimit") && user.isGM;
}

/** Cuántas partidas le quedan hoy a este usuario (Infinity si no aplica límite). */
export function getRemainingGamesToday(user = game.user) {
  const limit = getSetting("dailyGameLimit");
  if (limit <= 0 || isExempt(user)) return Infinity;
  const data = user.getFlag(MODULE_ID, FLAG_KEY);
  const playedToday = data?.date === todayKey() ? data.count : 0;
  return Math.max(0, limit - playedToday);
}

export function getDailyLimit() {
  return getSetting("dailyGameLimit");
}

/**
 * Registra que ESTE usuario acaba de empezar/aceptar una partida (se llama
 * justo después de pagar la apuesta al bote, tanto si es el anfitrión como
 * el invitado, y tanto si es contra la IA como contra otro jugador).
 */
export async function registerGamePlayed(user = game.user) {
  const limit = getSetting("dailyGameLimit");
  if (limit <= 0 || isExempt(user)) return;
  const today = todayKey();
  const data = user.getFlag(MODULE_ID, FLAG_KEY);
  const count = data?.date === today ? data.count + 1 : 1;
  await user.setFlag(MODULE_ID, FLAG_KEY, { date: today, count });
}
