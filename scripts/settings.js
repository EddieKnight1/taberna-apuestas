import { SKILLS_ES } from "./dnd5e-actor.js";
import { DEFAULT_ROUND_SKILLS } from "./crafting-skills.js";
import { CraftingSkillsMenu } from "./crafting-skills-menu.js";
import { ItemSourcesMenu } from "./item-sources-menu.js";
import { DEFAULT_ITEM_PACKS } from "./item-sources.js";
import { SettingsSectionApp } from "./settings-section.js";
import { craftingAvailable, missingSummary } from "./dependencies.js";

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

  /* ---------------- Elaboración de Pociones ---------------- */

  game.settings.register(MODULE_ID, "dailyCraftLimit", {
    name: "Pociones: elaboraciones por jugador al día",
    hint: "Cuántas pociones puede intentar elaborar cada jugador por día. Lleva su propia cuenta, separada del límite de partidas de apuestas: elaborar no gasta las partidas de Perudo del día. 0 = sin límite.",
    scope: "world",
    config: false,
    type: Number,
    default: 1,
    range: { min: 0, max: 20, step: 1 },
  });

  const potionCosts = {
    potionCostCommon: { label: "común", def: 12, shop: 50 },
    potionCostUncommon: { label: "poco común", def: 50, shop: 200 },
    potionCostRare: { label: "rara", def: 250, shop: 1000 },
    potionCostVeryRare: { label: "muy rara", def: 1250, shop: 5000 },
  };
  for (const [key, { label, def, shop }] of Object.entries(potionCosts)) {
    game.settings.register(MODULE_ID, key, {
      name: `Pociones: coste de elaborar una ${label} (gp)`,
      hint: `Lo que cuesta intentar elaborar una poción ${label}, ingredientes incluidos. Se cobra al empezar y no se devuelve aunque la elaboración fracase. Por defecto ${def} gp, un 25% del precio de referencia en tienda (${shop} gp).`,
      scope: "world",
      config: false,
      type: Number,
      default: def,
      range: { min: 0, max: 20000, step: 1 },
    });
  }

  const sourcesMenuOk = registerMenuSafely("itemSourcesMenu", {
    name: "Pociones: compendios de origen",
    label: "Configurar compendios",
    hint: "Elige de qué compendios se clonan las pociones y en qué orden se consultan. El del sistema dnd5e no las trae todas, así que aquí se pueden añadir módulos de objetos.",
    icon: "fa-solid fa-book-atlas",
    type: ItemSourcesMenu,
    restricted: true,
  });

  game.settings.register(MODULE_ID, "itemPacks", {
    // Normalmente se edita desde el menú de arriba. Si ese menú no se pudo
    // registrar, se muestra como campo de texto para no perder la función.
    name: "Pociones: compendios de origen (separados por comas)",
    hint: "Colecciones de compendio, en orden de preferencia. Ejemplo: dnd5e.items,dnd-item-compendium-by-gwill.items",
    scope: "world",
    config: !sourcesMenuOk,
    type: String,
    default: DEFAULT_ITEM_PACKS.join(","),
  });

  game.settings.register(MODULE_ID, "searchAllItemPacks", {
    name: "Pociones: buscar también en el resto de compendios",
    hint: "Si la poción no aparece en ninguno de los compendios configurados, buscarla en cualquier otro compendio de objetos disponible antes de darse por vencido. Útil como red de seguridad, pero puede clonar una versión del objeto que no esperabas.",
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "craftedResaleFactor", {
    name: "Pociones: multiplicador del precio de la poción elaborada",
    hint: "El precio del objeto creado se calcula como coste de elaboración × calidad (×0,5 débil, ×1 estándar, ×2,5 perfecta) × este multiplicador, en vez de heredar el precio del compendio de origen. Como los comerciantes suelen pagar la mitad del precio marcado, el valor 2 hace que el jugador recupere el coste multiplicado por la calidad. Súbelo para que elaborar sea más rentable, bájalo para lo contrario. 0 = no tocar el precio y conservar el del compendio.",
    scope: "world",
    config: false,
    type: Number,
    default: 2,
    range: { min: 0, max: 10, step: 0.5 },
  });

  game.settings.register(MODULE_ID, "automatePotionEffects", {
    name: "Pociones: aplicar los efectos automáticamente",
    hint: "Intenta que la poción elaborada HAGA lo que dicen las tablas al consumirla (coste de activación, dados de curación o daño, duración, puntos de golpe temporales, condiciones) en vez de dejarlo solo escrito en la descripción. Lo que no se pueda automatizar queda marcado como 'aplícalo a mano'. Desactívalo si prefieres controlar tú todos los efectos.",
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "applyMishapDamage", {
    name: "Pociones: aplicar el daño de los percances",
    hint: "Si un percance hace estallar el preparado, restar el daño directamente de los puntos de golpe del personaje. Si se desactiva, el daño se anuncia pero lo aplica el DM.",
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
  });

  const skillsMenuOk = registerMenuSafely("craftingSkillsMenu", {
    name: "Elaboración: habilidades por ronda",
    label: "Configurar habilidades",
    hint: "Elige con casillas qué habilidades puede usar el jugador en cada una de las tres rondas de elaboración.",
    icon: "fa-solid fa-flask",
    type: CraftingSkillsMenu,
    restricted: true,
  });

  // Las tres listas se guardan como texto (claves separadas por comas) y se
  // editan desde el menú de arriba. Si el menú no se pudo registrar, se
  // muestran como campos de texto para no quedarse sin poder cambiarlas.
  const roundNames = ["Preparación", "Elaboración", "Acabado"];
  DEFAULT_ROUND_SKILLS.forEach((defaults, i) => {
    game.settings.register(MODULE_ID, `craftSkillsRound${i + 1}`, {
      name: `Elaboración: habilidades de la ronda ${i + 1} (${roundNames[i]})`,
      hint: "Claves de habilidad de dnd5e separadas por comas. Ejemplo: arc,nat,med,his",
      scope: "world",
      config: !skillsMenuOk,
      type: String,
      default: defaults.join(","),
    });
  });

  /* ---------------- Los dos bloques ---------------- */
  // Todo lo de arriba se registró con config:false salvo los cuatro ajustes
  // comunes, que son los únicos que se quedan sueltos en la pestaña general.
  // Cada mitad del módulo se edita desde su propia ventana, que además es el
  // corte exacto del futuro split en dos módulos.

  registerMenuSafely("wagerSettingsMenu", {
    name: "La Taberna: juegos de apuestas",
    label: "Configurar La Taberna",
    hint: "Límite diario, apuestas mínima y máxima, rivales y reglas de Pulsos.",
    icon: "fa-solid fa-dice",
    type: WagerSettingsMenu,
    restricted: true,
  });

  registerMenuSafely("craftingSettingsMenu", {
    name: "El Taller: elaboración de pociones",
    label: "Configurar El Taller",
    hint: "Límite diario de elaboraciones, costes por rareza y automatización de los efectos.",
    icon: "fa-solid fa-flask",
    type: CraftingSettingsMenu,
    restricted: true,
  });
}

/** Bloque de ajustes de los juegos de apuestas. */
export class WagerSettingsMenu extends SettingsSectionApp {
  static DEFAULT_OPTIONS = { id: "taberna-settings-wager" };
  static SECTION_TITLE = "La Taberna: juegos de apuestas";
  static SECTION_INTRO =
    "Ajustes de Perudo, Duelo de Dados y Pulsos. No afectan al Taller de Elaboración.";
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

/** Bloque de ajustes del Taller de Elaboración. */
export class CraftingSettingsMenu extends SettingsSectionApp {
  static DEFAULT_OPTIONS = { id: "taberna-settings-crafting" };
  static SECTION_TITLE = "El Taller: elaboración de pociones";
  static SECTION_KEYS = [
    "dailyCraftLimit",
    "potionCostCommon",
    "potionCostUncommon",
    "potionCostRare",
    "potionCostVeryRare",
    "craftedResaleFactor",
    "searchAllItemPacks",
    "automatePotionEffects",
    "applyMishapDamage",
  ];

  static get SECTION_INTRO() {
    const base =
      "Las habilidades de cada ronda y los compendios de origen tienen su propia " +
      "pantalla en la lista de ajustes del módulo.";
    return craftingAvailable()
      ? base
      : `El Taller está desactivado ahora mismo: ${missingSummary()}. Estos ajustes se guardan igual. ${base}`;
  }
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
  dailyCraftLimit: 1,
  potionCostCommon: 12,
  potionCostUncommon: 50,
  potionCostRare: 250,
  potionCostVeryRare: 1250,
  itemPacks: "dnd5e.items",
  searchAllItemPacks: true,
  craftedResaleFactor: 2,
  automatePotionEffects: true,
  applyMishapDamage: true,
};
