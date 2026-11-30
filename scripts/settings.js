import { SKILLS_ES } from "./dnd5e-actor.js";
import { SettingsSectionApp } from "./settings-section.js";

export { MODULE_ID } from "./module-id.js";
import { MODULE_ID } from "./module-id.js";

/**
 * Registra los ajustes del módulo en el menú estándar de Foundry
 * (Configurar ajustes → Módulos → La Taberna de las Apuestas). Todos son de
 * ámbito "world" (los fija el GM, los lee cualquiera) y con config:true para
 * que aparezcan sin necesidad de una pantalla propia.
 */
export function registerSettings() {
  game.settings.register(MODULE_ID, "dailyGameLimit", {
    name: "Partidas máximas por jugador al día",
    hint: "Cuántas partidas (de cualquier juego de la Taberna, la que el jugador elija) puede iniciar o aceptar cada jugador por día. 0 = sin límite.",
    scope: "world",
    config: false,
    type: Number,
    default: 3,
    range: { min: 0, max: 50, step: 1 },
  });

  game.settings.register(MODULE_ID, "gmExemptFromDailyLimit", {
    name: "El GM no cuenta para el límite diario",
    hint: "Si está activado, el límite de partidas diarias no se aplica a usuarios con rol de Game Master.",
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "minWagerGp", {
    name: "Apuesta mínima (gp)",
    hint: "Cantidad mínima que se puede apostar en cualquier juego de la Taberna.",
    scope: "world",
    config: false,
    type: Number,
    default: 1,
    range: { min: 0, max: 1000, step: 1 },
  });

  game.settings.register(MODULE_ID, "maxWagerGp", {
    name: "Apuesta máxima (gp)",
    hint: "Cantidad máxima que se puede apostar en cualquier juego de la Taberna. 0 = sin límite.",
    scope: "world",
    config: false,
    type: Number,
    default: 0,
    range: { min: 0, max: 100000, step: 1 },
  });

  game.settings.register(MODULE_ID, "allowAIOpponent", {
    name: "Permitir jugar contra la IA",
    hint: "Interruptor general: si se desactiva, ningún juego ofrece la opción de jugar contra la IA, aunque el juego en concreto la admita.",
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "announceResultsInChat", {
    name: "Anunciar resultados en el chat",
    hint: "Publica un mensaje en el chat del mundo cuando termina una partida, indicando quién ganó y cuánto oro se llevó del bote.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "announceAllRollsInChat", {
    name: "Mostrar todas las tiradas en el chat",
    hint: "Si está marcada, cada tirada/jugada de la partida (no solo el resultado final) se publica en el chat del mundo. Desmarcada por defecto para no llenar el chat de mensajes.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, "allowChallengingGM", {
    name: "Los jugadores pueden retar a Gamemasters",
    hint: "Si está desactivado (por defecto), los jugadores no ven a los usuarios con rol de Gamemaster en la lista de rivales a los que retar. El GM sí puede retar a cualquiera, esté esto activado o no.",
    scope: "world",
    config: false,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, "useDiceSoNice", {
    name: "Usar Dice So Nice",
    hint: "Si está marcada y el módulo 'Dice So Nice' está instalado y activo, las tiradas se animan en pantalla en vez de mostrar solo el número. Desmárcala si prefieres que la Taberna nunca dispare animaciones, aunque Dice So Nice esté instalado.",
    scope: "world",
    config: true,
    type: Boolean,
    default: game.modules?.get?.("dice-so-nice")?.active ?? false,
  });

  game.settings.register(MODULE_ID, "sameDiceColorForAll", {
    name: "Mismo color de dados para todos",
    hint: "Por defecto, cada jugador tiene un color distinto para identificar sus dados (se ve junto a su nombre en la mesa, y también colorea sus dados 3D si Dice So Nice está activo). Marca esta casilla si prefieres que todos los dados se vean del mismo color — sobre todo útil si no tienes Dice So Nice instalado y el color por jugador no te aporta nada.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, "pulsosSkillMode", {
    name: "Pulsos: característica a usar",
    hint: "'Siempre Atletismo' es la regla clásica de pulsos. 'Característica más alta' mira la Fuerza, Destreza, Inteligencia, Sabiduría y Carisma del personaje (la Constitución no cuenta aquí: esa es el aguante) y usa la habilidad asociada a la más alta, según los 5 ajustes de más abajo.",
    scope: "world",
    config: false,
    type: String,
    default: "athletics",
    choices: {
      athletics: "Siempre Atletismo (clásico)",
      highestAbility: "Característica más alta del personaje",
    },
  });

  const abilitySkillDefaults = {
    pulsosSkillForStr: { label: "Fuerza", def: "ath" },
    pulsosSkillForDex: { label: "Destreza", def: "slt" },
    pulsosSkillForInt: { label: "Inteligencia", def: "his" },
    pulsosSkillForWis: { label: "Sabiduría", def: "prc" },
    pulsosSkillForCha: { label: "Carisma", def: "per" },
  };
  for (const [key, { label, def }] of Object.entries(abilitySkillDefaults)) {
    game.settings.register(MODULE_ID, key, {
      name: `Pulsos: habilidad asociada a ${label}`,
      hint: `Solo se usa si "Pulsos: característica a usar" está en modo "Característica más alta". Qué habilidad tira un jugador cuando ${label} es su característica más alta.`,
      scope: "world",
      config: false,
      type: String,
      default: def,
      choices: SKILLS_ES,
    });
  }

  /* ---------------- El bloque de La Taberna ---------------- */
  // Todo lo de arriba se registró con config:false salvo los cuatro ajustes
  // comunes, que se quedan sueltos en la pestaña general. Los ajustes del
  // Taller de Elaboración se fueron con él a su propio módulo en la 1.3.0:
  // sus valores siguen guardados en el mundo bajo este id y el Taller los
  // copia la primera vez que arranca.

  registerMenuSafely("wagerSettingsMenu", {
    name: "La Taberna: juegos de apuestas",
    label: "Configurar La Taberna",
    hint: "Límite diario, apuestas mínima y máxima, rivales y reglas de Pulsos.",
    icon: "fa-solid fa-dice",
    type: WagerSettingsMenu,
    restricted: true,
  });
}

/** Bloque de ajustes de los juegos de apuestas. */
export class WagerSettingsMenu extends SettingsSectionApp {
  static DEFAULT_OPTIONS = { id: "taberna-settings-wager" };
  static SECTION_TITLE = "La Taberna: juegos de apuestas";
  static SECTION_INTRO =
    "Ajustes de Perudo, Duelo de Dados y Pulsos.";
  static SECTION_KEYS = [
    "dailyGameLimit",
    "gmExemptFromDailyLimit",
    "minWagerGp",
    "maxWagerGp",
    "allowAIOpponent",
    "allowChallengingGM",
    "pulsosSkillMode",
    "pulsosSkillForStr",
    "pulsosSkillForDex",
    "pulsosSkillForInt",
    "pulsosSkillForWis",
    "pulsosSkillForCha",
  ];
}

/**
 * Registra una pantalla de ajustes sin que su fallo arrastre al resto.
 * Foundry rechaza el menú si la clase no le encaja, y ese error, sin capturar,
 * abortaba todo el registro de ajustes.
 */
function registerMenuSafely(key, data) {
  try {
    game.settings.registerMenu(MODULE_ID, key, data);
    return true;
  } catch (err) {
    console.error(
      `Taberna de Apuestas | No se pudo registrar la pantalla de ajustes "${key}". ` +
        "Se usarán campos de texto en su lugar.",
      err
    );
    return false;
  }
}

/**
 * Atajo para leer un ajuste sin repetir el MODULE_ID por todo el código.
 *
 * Nunca lanza: si un ajuste no llegó a registrarse (porque su registro falló),
 * devolver un valor de reserva es mucho mejor que reventar la ventana que lo
 * estaba leyendo y dejar al usuario sin ver nada.
 */
export function getSetting(key) {
  try {
    return game.settings.get(MODULE_ID, key);
  } catch (err) {
    console.warn(`Taberna de Apuestas | El ajuste "${key}" no está disponible; se usa el valor por defecto.`, err);
    return FALLBACKS[key] ?? null;
  }
}

const FALLBACKS = {
  dailyGameLimit: 3,
  gmExemptFromDailyLimit: true,
  minWagerGp: 1,
  maxWagerGp: 0,
  allowAIOpponent: true,
  announceResultsInChat: true,
  announceAllRollsInChat: false,
  allowChallengingGM: false,
  useDiceSoNice: false,
  sameDiceColorForAll: false,
  pulsosSkillMode: "athletics",
};
