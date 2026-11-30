import { wagerGames } from "./games-registry.js";
import { MODULE_ID } from "./module-id.js";

const FOLDER_NAME = "La Taberna de las Apuestas";
const HOTBAR_DONE_FLAG = "hotbarSeeded";

/**
 * Macros del módulo: creación, organización en carpeta y limpieza.
 *
 * Historia de por qué esto está así, para que nadie lo "simplifique" de vuelta:
 *
 * 1. Antes se buscaba la macro con `m.author?.id === game.user.id`, así que la
 *    comprobación "¿ya existe?" solo veía las macros del propio usuario. Cada
 *    jugador que cargaba el mundo se creaba su juego completo, aunque se
 *    creaban con `scope: "global"` y cualquiera podía ejecutarlas. Con un GM y
 *    cuatro jugadores salían treinta macros. Ahora **solo el GM crea**, una
 *    sola copia compartida, y se les fija la propiedad para que los jugadores
 *    las vean: en Foundry, por defecto, un jugador no tiene acceso a las
 *    macros creadas por otro usuario.
 *
 * 2. El nombre llevaba dentro la etiqueta del juego y la búsqueda era por
 *    nombre, así que al renombrar un juego nacía una macro nueva y la vieja se
 *    quedaba huérfana. Ahora cada macro lleva un flag del módulo con su
 *    identidad y se busca por ese flag: renombrar un juego **renombra** su
 *    macro.
 *
 * 3. Se creaban en la raíz del directorio. Ahora van en una carpeta propia.
 *
 * 4. El hotbar se rellenaba en cada carga, así que si el usuario quitaba una
 *    macro a propósito, volvía a aparecerle. Ahora se siembra una sola vez.
 *
 * 5. (1.3.0) El Taller de Elaboración se fue a su propio módulo. Sus macros
 *    antiguas ("Taller de Elaboración", con `openWorkshop`) ya no son de La
 *    Taberna, pero **no se borran**: el Taller las adopta al arrancar para que
 *    nadie pierda su hueco del hotbar. Mientras tanto siguen funcionando,
 *    porque `openWorkshop()` redirige al Taller (ver taller-bridge.js).
 */

const OWNERSHIP = () => CONST.DOCUMENT_OWNERSHIP_LEVELS;

/** Identidad estable de cada macro, independiente de su nombre visible. */
function macroPlan() {
  const plan = [
    { key: "portal:wager", name: "Taberna de Apuestas", icon: "icons/svg/dice-target.svg",
      command: "game.tabernaApuestas.openCasino();" },
  ];

  const wager = wagerGames();
  // Una macro directa por juego solo tiene sentido si hay más de uno: con uno
  // solo sería un duplicado del portal.
  if (wager.length > 1) {
    for (const g of wager) {
      plan.push({
        key: `game:${g.id}`,
        name: `Taberna: ${g.label}`,
        icon: "icons/svg/dice-target.svg",
        command: `game.tabernaApuestas.openCasino({ onlyGameId: "${g.id}" });`,
      });
    }
  }

  return plan;
}

/**
 * ¿Es una macro del Taller de la 1.2.1? Ya no es nuestra, pero tampoco se
 * toca: la adopta el módulo del Taller (ver el punto 5 de arriba).
 */
function isWorkshopMacro(macro) {
  const key = macro.getFlag?.(MODULE_ID, "key");
  if (key === "portal:crafting" || key === "game:potions") return true;
  return typeof macro.command === "string" && macro.command.includes("game.tabernaApuestas.openWorkshop");
}

/** ¿Es una macro nuestra? Por flag si lo tiene, y si no, por el comando. */
function isOurMacro(macro) {
  if (isWorkshopMacro(macro)) return false;
  if (macro.getFlag?.(MODULE_ID, "key")) return true;
  // Las macros creadas por versiones anteriores a la 1.2.1 no llevan flag.
  // El comando es el criterio fiable: cualquiera de las nuestras lo invoca, y
  // así también se reconocen las que quedaron con nombres antiguos.
  return typeof macro.command === "string" && macro.command.includes("game.tabernaApuestas.");
}

async function ensureFolder() {
  let folder = game.folders?.find((f) => f.type === "Macro" && f.name === FOLDER_NAME);
  if (folder) return folder;
  try {
    return await Folder.create({
      name: FOLDER_NAME,
      type: "Macro",
      color: "#7a5c3e",
      // La propiedad de una carpeta se propaga a lo que contiene.
      ownership: { default: OWNERSHIP().OBSERVER },
    });
  } catch (err) {
    console.warn("Taberna de Apuestas | No se pudo crear la carpeta de macros:", err);
    return null;
  }
}

/**
 * Deja las macros del módulo como deben estar. Solo actúa en el cliente del
 * GM, que es quien puede crear carpetas y repartir propiedad.
 * @returns {{created: string[], renamed: string[], deleted: string[]}}
 */
export async function syncMacros({ verbose = false } = {}) {
  const report = { created: [], renamed: [], deleted: [], moved: [] };
  if (!game.user?.isGM) return report;

  const folder = await ensureFolder();
  const plan = macroPlan();
  const planned = new Set(plan.map((p) => p.key));

  // Todas las nuestras, agrupadas por identidad. Las sin flag van a un cubo
  // aparte para intentar emparejarlas con el plan por comando.
  const ours = game.macros.filter((m) => isOurMacro(m));

  for (const entry of plan) {
    const byFlag = ours.filter((m) => m.getFlag(MODULE_ID, "key") === entry.key);
    const byCommand = ours.filter(
      (m) => !m.getFlag(MODULE_ID, "key") && m.command?.trim() === entry.command.trim()
    );
    const candidates = [...byFlag, ...byCommand];
    const keep = candidates[0];

    if (!keep) {
      try {
        const macro = await Macro.create({
          name: entry.name,
          type: "script",
          img: entry.icon,
          scope: "global",
          command: entry.command,
          folder: folder?.id ?? null,
          ownership: { default: OWNERSHIP().OBSERVER },
          flags: { [MODULE_ID]: { key: entry.key } },
        });
        if (macro) report.created.push(macro.name);
      } catch (err) {
        console.error(`Taberna de Apuestas | No se pudo crear la macro "${entry.name}":`, err);
      }
      continue;
    }

    // Poner al día la que se conserva: nombre, comando, carpeta y flag.
    const update = {};
    if (keep.name !== entry.name) update.name = entry.name;
    if (keep.command !== entry.command) update.command = entry.command;
    // `folder` puede llegar como documento (lo normal al leerlo) o como id
    // suelto. Si solo se compara `.id`, con un id suelto nunca coincide y la
    // macro se "mueve" en cada carga, para siempre.
    const currentFolderId = keep.folder?.id ?? (typeof keep.folder === "string" ? keep.folder : null);
    if (currentFolderId !== (folder?.id ?? null)) update.folder = folder?.id ?? null;
    if (keep.getFlag(MODULE_ID, "key") !== entry.key) {
      update[`flags.${MODULE_ID}.key`] = entry.key;
    }
    if (Object.keys(update).length) {
      const oldName = keep.name;
      try {
        await keep.update(update);
        if (update.name) report.renamed.push(`${oldName} → ${entry.name}`);
        else if (update.folder !== undefined) report.moved.push(keep.name);
      } catch (err) {
        console.warn(`Taberna de Apuestas | No se pudo actualizar la macro "${oldName}":`, err);
      }
    }

    // Duplicadas: las copias de más de esta misma macro.
    for (const extra of candidates.slice(1)) {
      try {
        report.deleted.push(extra.name);
        await extra.delete();
      } catch (err) {
        console.warn(`Taberna de Apuestas | No se pudo borrar la macro duplicada "${extra.name}":`, err);
      }
    }
  }

  // Obsoletas: nuestras, pero que ya no corresponden a nada del plan. Es el
  // caso de las macros por juego que dejamos de crear, y de las que quedaron
  // de etiquetas antiguas.
  const stillOurs = game.macros.filter((m) => isOurMacro(m));
  for (const macro of stillOurs) {
    const key = macro.getFlag(MODULE_ID, "key");
    if (key && planned.has(key)) continue;
    const matchesPlan = plan.some((e) => macro.command?.trim() === e.command.trim());
    if (!key && matchesPlan) continue; // ya se emparejó arriba
    try {
      report.deleted.push(macro.name);
      await macro.delete();
    } catch (err) {
      console.warn(`Taberna de Apuestas | No se pudo borrar la macro obsoleta "${macro.name}":`, err);
    }
  }

  reportToUser(report, verbose);
  return report;
}

/**
 * Borrar es destructivo, así que nunca en silencio: lo que se ha tocado va a
 * la consola siempre, y a una notificación cuando hay borrados o cuando la
 * limpieza se ha pedido a mano.
 */
function reportToUser(report, verbose) {
  const touched = report.created.length + report.renamed.length + report.deleted.length + report.moved.length;
  if (!touched && !verbose) return;

  console.log("Taberna de Apuestas | macros:", report);

  const bits = [];
  if (report.created.length) bits.push(`${report.created.length} creada(s)`);
  if (report.renamed.length) bits.push(`${report.renamed.length} renombrada(s)`);
  if (report.moved.length) bits.push(`${report.moved.length} movida(s) a la carpeta`);
  if (report.deleted.length) bits.push(`${report.deleted.length} borrada(s)`);

  if (!bits.length) {
    if (verbose) ui.notifications?.info?.("Macros de La Taberna: nada que limpiar, ya estaban en orden.");
    return;
  }

  const detail = report.deleted.length ? ` Borradas: ${report.deleted.join(", ")}.` : "";
  ui.notifications?.info?.(`Macros de La Taberna: ${bits.join(", ")}.${detail} Detalle en la consola (F12).`);
}

/**
 * Coloca las macros del portal en el hotbar del usuario, una sola vez. Si
 * luego las quita, no se le vuelven a poner.
 */
export async function seedHotbar() {
  if (game.user.getFlag(MODULE_ID, HOTBAR_DONE_FLAG)) return;

  const portalKeys = ["portal:wager"];
  const macros = portalKeys
    .map((key) => game.macros.find((m) => m.getFlag(MODULE_ID, "key") === key))
    .filter(Boolean);

  for (const macro of macros) {
    const hotbar = game.user.hotbar ?? {};
    if (Object.values(hotbar).includes(macro.id)) continue;
    const free = Array.from({ length: 50 }, (_, i) => i + 1).find((slot) => !hotbar[slot]);
    if (!free) break;
    try {
      await game.user.assignHotbarMacro(macro, free);
    } catch (err) {
      console.warn("Taberna de Apuestas | No se pudo asignar la macro al hotbar:", err);
    }
  }

  await game.user.setFlag(MODULE_ID, HOTBAR_DONE_FLAG, true);
}

/** Limpieza a mano, desde la consola: game.tabernaApuestas.cleanupMacros() */
export async function cleanupMacros() {
  if (!game.user?.isGM) {
    ui.notifications?.warn?.("Solo el GM puede limpiar las macros del módulo.");
    return null;
  }
  return syncMacros({ verbose: true });
}
