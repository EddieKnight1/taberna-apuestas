import { TabernaController } from "./apps.js";
import { registerSettings } from "./settings.js";
import { PLAYER_COLORS } from "./player-colors.js";
import { registerConsumptionHooks } from "./potion-consumption.js";
import { syncMacros, seedHotbar, cleanupMacros } from "./macros.js";
import { tallerActive } from "./taller-bridge.js";

Hooks.once("init", () => {
  // ORDEN IMPORTANTE: el controlador se crea PRIMERO y fuera de cualquier
  // riesgo. Antes se registraban los ajustes antes que él, así que si el
  // registro de un solo ajuste fallaba, `game.tabernaApuestas` no llegaba a
  // existir y TODAS las macros dejaban de hacer nada, sin ningún mensaje.
  // Un fallo en una parte no puede tumbar el módulo entero.
  game.tabernaApuestas = new TabernaController();

  // Limpieza de macros a mano desde la consola, por si hay que repetirla.
  game.tabernaApuestas.cleanupMacros = cleanupMacros;

  guard("registrar los ajustes", registerSettings);
  // CÓDIGO PUENTE: las pociones elaboradas con la 1.2.1 aplican sus efectos al
  // beberlas. Si El Taller de Elaboración está activo, lo hace él y La
  // Taberna se aparta, para no aplicarlos dos veces (ver taller-bridge.js).
  if (!tallerActive()) guard("registrar los hooks de consumo", registerConsumptionHooks);
});

/**
 * Ejecuta un paso de arranque sin dejar que su fallo detenga a los demás.
 * Avisa en pantalla y deja el error completo en la consola, porque un módulo
 * que falla en silencio es mucho peor que uno que falla ruidosamente.
 */
function guard(what, fn) {
  try {
    fn();
    return true;
  } catch (err) {
    console.error(`Taberna de Apuestas | Error al ${what}:`, err);
    ui.notifications?.error?.(
      `La Taberna de las Apuestas no pudo ${what}. Mira la consola (F12) para el detalle.`
    );
    return false;
  }
}

// Registra los colores de la Taberna como "colorsets" de Dice So Nice, para
// que los dados 3D de cada jugador salgan pintados de su color asignado
// (ver player-colors.js). Solo tiene efecto si Dice So Nice está instalado.
Hooks.once("diceSoNiceReady", (dice3d) => {
  for (const color of PLAYER_COLORS) {
    dice3d.addColorset({
      name: color.colorsetId,
      description: `Taberna de Apuestas — ${color.label}`,
      category: "Taberna de Apuestas",
      foreground: [color.foreground],
      background: [color.hex],
      outline: "#222222",
      texture: "none",
    });
  }
});

Hooks.once("ready", async () => {
  guard("iniciar el controlador", () => game.tabernaApuestas.init());

  // Las macros las crea y ordena SOLO el GM (ver macros.js). El hotbar se
  // siembra una vez por usuario.
  try {
    await syncMacros();
    await seedHotbar();
  } catch (err) {
    console.error("Taberna de Apuestas | Error al sincronizar las macros:", err);
  }

  const version = game.modules.get("taberna-apuestas")?.version ?? "?";
  console.log(
    `Taberna de Apuestas | v${version} lista. ` +
      "game.tabernaApuestas.openCasino() para las apuestas, " +
      "game.tabernaApuestas.diagnose() si algo no responde, " +
      "game.tabernaApuestas.cleanupMacros() para reordenar las macros."
  );
});
