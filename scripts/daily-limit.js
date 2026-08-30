import { MODULE_ID, getSetting } from "./settings.js";

// Cada contador diario se guarda en su propia flag del usuario, p.ej.
// user.flags["taberna-apuestas"].dailyPlay = { date, count }.
// Las partidas de apuestas y las elaboraciones de pociones llevan cuentas
// SEPARADAS a propósito: elaborar una poción no debería gastarte las partidas
// de Perudo del día, ni al revés.
const FLAG_KEY = "dailyPlay";
const CRAFT_FLAG_KEY = "dailyCraft";

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isExempt(user) {
  return getSetting("gmExemptFromDailyLimit") && user.isGM;
}

/** Usos que le quedan hoy a este usuario para un contador concreto (Infinity si no aplica límite). */
function remainingToday(user, flagKey, limit) {
  if (limit <= 0 || isExempt(user)) return Infinity;
  const data = user.getFlag(MODULE_ID, flagKey);
  const usedToday = data?.date === todayKey() ? data.count : 0;
  return Math.max(0, limit - usedToday);
}

async function registerUse(user, flagKey, limit) {
  if (limit <= 0 || isExempt(user)) return;
  const today = todayKey();
  const data = user.getFlag(MODULE_ID, flagKey);
  const count = data?.date === today ? data.count + 1 : 1;
  await user.setFlag(MODULE_ID, flagKey, { date: today, count });
}

/** Cuántas partidas de apuestas le quedan hoy a este usuario. */
export function getRemainingGamesToday(user = game.user) {
  return remainingToday(user, FLAG_KEY, getSetting("dailyGameLimit"));
}

export function getDailyLimit() {
  return getSetting("dailyGameLimit");
}

/** Cuántas elaboraciones de pociones le quedan hoy a este usuario. */
export function getRemainingCraftsToday(user = game.user) {
  return remainingToday(user, CRAFT_FLAG_KEY, getSetting("dailyCraftLimit"));
}

export function getDailyCraftLimit() {
  return getSetting("dailyCraftLimit");
}

/** Registra que este usuario acaba de empezar una elaboración de poción. */
export async function registerCraftDone(user = game.user) {
  await registerUse(user, CRAFT_FLAG_KEY, getSetting("dailyCraftLimit"));
}

/**
 * Registra que ESTE usuario acaba de empezar/aceptar una partida (se llama
 * justo después de pagar la apuesta al bote, tanto si es el anfitrión como
 * el invitado, y tanto si es contra la IA como contra otro jugador).
 */
export async function registerGamePlayed(user = game.user) {
  await registerUse(user, FLAG_KEY, getSetting("dailyGameLimit"));
}
