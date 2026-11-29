import { getSetting } from "./settings.js";
import { RARITIES } from "./potions-catalog.js";
import { searchPacks } from "./item-sources.js";
import { automateOutcomes } from "./potion-automation.js";
import { applyCraftedPrice } from "./potion-price.js";

/**
 * Crea en la ficha del jugador la poción resultante de una elaboración.
 *
 * El módulo NO trae su propio compendio de pociones: clona el objeto original
 * del compendio del sistema dnd5e (SRD) y le añade lo que haya salido en las
 * tablas. Así el objeto siempre coincide con la versión de dnd5e que tenga
 * cada mesa, y no hay que mantener copias nuestras que se queden viejas.
 *
 * Del clon se modifican el nombre, la descripción y la cantidad, y además se
 * intenta aplicar de verdad lo que haya salido en las tablas (ver
 * potion-automation.js): coste de activación, dados de curación o daño,
 * duración, y efectos activos para los puntos de golpe temporales o las
 * condiciones. Lo que no se puede automatizar queda escrito y marcado como
 * "aplícalo a mano", para que se vea de un vistazo qué hace el objeto solo y
 * qué no.
 */

function normalize(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Busca la poción del catálogo recorriendo los compendios configurados en
 * orden: gana el primero que la tenga.
 * @returns {Promise<Item|null>}
 */
export async function findSourceItem(potion) {
  const wanted = potion.srdNames.map(normalize);
  for (const pack of searchPacks()) {
    let index;
    try {
      index = await pack.getIndex();
    } catch (err) {
      console.warn(`Taberna de Apuestas | No se pudo leer el índice de ${pack.collection}:`, err);
      continue;
    }
    const entry = index.find((e) => wanted.includes(normalize(e.name)));
    if (entry) {
      try {
        return await pack.getDocument(entry._id);
      } catch (err) {
        console.warn(`Taberna de Apuestas | No se pudo cargar ${entry.name} de ${pack.collection}:`, err);
      }
    }
  }
  return null;
}

/** Bloque HTML con lo que ha salido en las tablas, para añadir a la descripción. */
function craftingBlock(game_, automation, price) {
  const potion = game_.potion;
  const rarity = RARITIES[potion.rarity];
  const rows = [];

  rows.push(
    `<p><em>Elaborada artesanalmente — ${game_.qualityLabel} ` +
      `(${game_.successes} de 3 éxitos, CD ${game_.dc}, ${rarity.label}).</em></p>`
  );

  if (price) {
    rows.push(
      `<p><em>Valorada en ${price.value} gp: una pieza casera de esta calidad vale ` +
        `${formatMultiplier(price.quality)} lo que costó elaborarla (${price.cost} gp).</em></p>`
    );
  }

  const manual = new Set(automation?.manual ?? []);
  const mark = (entry) =>
    manual.has(entry.label)
      ? ` <em class="taberna-manual">(aplícalo a mano)</em>`
      : "";

  // La automatización puede haber reescrito el texto (y la etiqueta) de un
  // resultado al saber qué pudo aplicar de verdad sobre este objeto concreto.
  const shown = (e) => ({ label: e.appliedLabel ?? e.label, text: e.appliedText ?? e.text });

  if (game_.effects.length) {
    rows.push("<p><strong>Efectos adicionales</strong></p><ul>");
    for (const e of game_.effects) {
      const v = shown(e);
      rows.push(`<li><strong>${v.label}:</strong> ${v.text}${mark(e)}</li>`);
    }
    rows.push("</ul>");
  }
  if (game_.drawbacks.length) {
    rows.push("<p><strong>Inconvenientes</strong></p><ul>");
    for (const dw of game_.drawbacks) {
      const v = shown(dw);
      rows.push(`<li><strong>${v.label}:</strong> ${v.text}${mark(dw)}</li>`);
    }
    rows.push("</ul>");
  }
  if (game_.mishaps.length) {
    rows.push("<p><strong>Percances durante la elaboración</strong></p><ul>");
    for (const m of game_.mishaps) rows.push(`<li><strong>${m.label}:</strong> ${m.text}</li>`);
    rows.push("</ul>");
  }

  return `<hr /><div class="taberna-craft-note">${rows.join("")}</div>`;
}

function formatMultiplier(multiplier) {
  if (multiplier === 1) return "exactamente";
  const text = String(multiplier).replace(".", ",");
  return `${text} veces`;
}

const QUALITY_SUFFIX = {
  perfect: "perfecta",
  standard: null, // una poción estándar es la poción de siempre: no se le cambia el nombre
  weak: "débil",
};

/**
 * Crea el objeto en la ficha. Devuelve un resumen de lo ocurrido para que la
 * ventana del juego y el mensaje de chat sepan qué contar.
 */
export async function grantCraftedPotion(actor, craftGame) {
  const potion = craftGame.potion;
  if (craftGame.quality === "failed") return { created: false, reason: "failed" };
  if (!actor) return { created: false, reason: "noActor" };

  const source = await findSourceItem(potion);
  if (!source) {
    return { created: false, reason: "notFound", searched: potion.srdNames };
  }

  const data = source.toObject();
  delete data._id;

  const suffix = QUALITY_SUFFIX[craftGame.quality];
  data.name = suffix ? `${source.name} (${suffix})` : source.name;

  // Primero se intenta que el objeto HAGA lo que dicen las tablas; después se
  // escribe la descripción, que ya sabe qué quedó automatizado y qué no.
  const outcomes = [...craftGame.effects, ...craftGame.drawbacks];
  const automation = getSetting("automatePotionEffects")
    ? automateOutcomes(data, outcomes)
    : { applied: [], manual: outcomes.map((o) => o.label), effects: [] };

  // El precio se fija a partir del coste de elaboración, NO se hereda del
  // compendio de origen (ver potion-price.js para el porqué).
  const price = applyCraftedPrice(data, craftGame);

  const description = data.system?.description?.value ?? "";
  foundry.utils.setProperty(
    data,
    "system.description.value",
    description + craftingBlock(craftGame, automation, price)
  );
  foundry.utils.setProperty(data, "system.quantity", craftGame.resultQuantity);

  // Rastro de dónde salió este objeto, por si el DM quiere auditarlo después.
  foundry.utils.setProperty(data, `flags.taberna-apuestas.crafted`, {
    potionId: potion.id,
    quality: craftGame.quality,
    successes: craftGame.successes,
    dc: craftGame.dc,
    effects: craftGame.effects.map((e) => e.label),
    drawbacks: craftGame.drawbacks.map((dw) => dw.label),
    automated: automation.applied,
    manual: automation.manual,
    price: price?.value ?? null,
    sourceUuid: source.uuid,
    craftedAt: Date.now(),
  });

  try {
    const [created] = await actor.createEmbeddedDocuments("Item", [data]);
    return {
      created: true, item: created, name: data.name,
      quantity: craftGame.resultQuantity,
      source: source.pack ?? null,
      automated: automation.applied,
      manual: automation.manual,
      price: price?.value ?? null,
    };
  } catch (err) {
    console.error("Taberna de Apuestas | No se pudo crear la poción en la ficha:", err);
    return { created: false, reason: "error", error: err.message };
  }
}
