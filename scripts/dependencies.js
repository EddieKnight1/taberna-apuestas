/**
 * Comprobación de las dependencias obligatorias del Taller de Elaboración.
 *
 * `relationships.requires` del manifiesto cubre un solo caso: que el módulo
 * no esté **instalado**, y entonces Foundry no deja habilitar el nuestro. No
 * cubre de forma fiable que esté instalado pero **desactivado**, ni que esté
 * por **debajo de la versión mínima**. Por eso esto se comprueba aquí, en
 * tiempo de ejecución, antes de registrar nada del Taller.
 *
 * Si falta algo, el Taller no se registra: no aparece en el portal, no se le
 * crea macro y su ajuste no se ofrece. La Taberna de apuestas sigue
 * funcionando, porque no necesita ninguna de las dos.
 */

export const REQUIRED_MODULES = [
  {
    id: "midi-qol",
    label: "Midi-QOL",
    minimum: "14.7.0",
    reason: "resuelve las salvaciones, aplica el daño a los objetivos y ofrece las pociones como reacción",
  },
  {
    id: "dae",
    label: "Dynamic Active Effects (DAE)",
    minimum: "14.6.4",
    reason: "amplía lo que pueden cambiar los efectos de las pociones elaboradas",
  },
];

/**
 * Compara dos versiones "a.b.c". Devuelve <0, 0 o >0.
 * Tolera sufijos no numéricos (1.2.3-beta) quedándose con la parte numérica.
 */
export function compareVersions(a, b) {
  const parts = (v) =>
    String(v ?? "")
      .split(".")
      .map((chunk) => Number.parseInt(chunk, 10) || 0);
  const pa = parts(a);
  const pb = parts(b);
  const length = Math.max(pa.length, pb.length);
  for (let i = 0; i < length; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * Revisa las dependencias obligatorias.
 * @returns {{ok: boolean, problems: {label: string, detail: string}[]}}
 */
export function checkRequiredModules() {
  const problems = [];

  for (const dep of REQUIRED_MODULES) {
    const mod = game.modules?.get(dep.id);
    if (!mod) {
      problems.push({ label: dep.label, detail: `no está instalado (hace falta ${dep.minimum} o superior)` });
      continue;
    }
    if (!mod.active) {
      problems.push({ label: dep.label, detail: "está instalado pero desactivado en este mundo" });
      continue;
    }
    const version = mod.version ?? mod.data?.version;
    if (version && compareVersions(version, dep.minimum) < 0) {
      problems.push({ label: dep.label, detail: `está en ${version} y hace falta ${dep.minimum} o superior` });
    }
  }

  return { ok: problems.length === 0, problems };
}

/**
 * Comprueba las dependencias y avisa si falta algo. Se llama una sola vez al
 * arrancar; el resultado queda cacheado para que el resto del módulo pueda
 * preguntarlo sin repetir el trabajo ni repetir el aviso.
 */
let cached = null;

export function craftingAvailable() {
  if (cached === null) cached = checkRequiredModules();
  return cached.ok;
}

export function craftingProblems() {
  if (cached === null) cached = checkRequiredModules();
  return cached.problems;
}

/** Texto de una línea con lo que falta, para notificaciones y avisos. */
export function missingSummary() {
  return craftingProblems()
    .map((p) => `${p.label} ${p.detail}`)
    .join("; ");
}

/**
 * Informa al usuario de que el Taller queda desactivado. Solo al GM: un
 * jugador no puede arreglarlo y no gana nada con el aviso.
 */
export function reportMissingDependencies() {
  if (craftingAvailable()) return;
  const summary = missingSummary();
  console.warn(
    "Taberna de Apuestas | El Taller de Elaboración queda desactivado porque faltan dependencias: " + summary
  );
  if (game.user?.isGM) {
    ui.notifications?.error?.(
      `El Taller de Elaboración de La Taberna está desactivado: ${summary}. ` +
        "Los juegos de apuestas siguen funcionando."
    );
  }
}
