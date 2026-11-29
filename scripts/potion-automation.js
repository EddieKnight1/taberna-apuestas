/**
 * Convierte los resultados de las tablas en cambios reales sobre el objeto
 * clonado, para que al consumir la poción pase algo y no haya que leerse la
 * descripción y aplicarlo a mano.
 *
 * Dos mecanismos:
 *
 * 1. **Parches sobre el objeto**: cambiar el coste de activación a acción
 *    adicional, añadir o quitar un dado de curación o de daño, escalar la
 *    duración. Esto vive en `system.activities`, que es la parte de dnd5e que
 *    más ha cambiado entre versiones, así que cada parche comprueba primero
 *    que encuentra lo que espera y, si no, se rinde y devuelve `false`. Un
 *    parche que falla NO rompe la elaboración: el efecto se queda escrito en
 *    la descripción marcado como "aplícalo a mano".
 *
 * 2. **Efectos que la poción aplica a quien la bebe**: puntos de golpe
 *    temporales, condiciones como Envenenado, penalizadores de velocidad, o
 *    retirar una condición. NO se guardan como ActiveEffect del objeto
 *    enganchado a la actividad: se guardan como datos en una bandera del
 *    objeto y los aplica el módulo al consumirlo (ver potion-consumption.js).
 *
 *    El motivo es que la vía "oficial" no funciona de forma fiable. Al crear
 *    el objeto en la ficha, Foundry regenera los `_id` de los efectos
 *    embebidos, con lo que las referencias que guarda la actividad apuntan a
 *    efectos que ya no existen y no se aplica nada. Y aunque el enlace
 *    sobreviva, dnd5e ofrece los efectos contra el objetivo seleccionado: sin
 *    un token objetivo, beberse la propia poción no aplica nada. Aplicarlos
 *    nosotros sobre quien consume evita las dos cosas y no depende de
 *    Midi-QOL ni de ningún otro módulo.
 *
 * Los dados de estos efectos (los 1d6 de puntos temporales, por ejemplo) se
 * tiran AL ELABORAR, no al beber: así el objeto lleva una cifra concreta
 * ("+4 puntos de golpe temporales") en vez de una fórmula que nadie tira.
 */

const MODULE_FLAG = "taberna-apuestas";

/* ------------------------------------------------------------------ */
/*  Utilidades sobre las actividades de dnd5e                          */
/* ------------------------------------------------------------------ */

function activitiesOf(itemData) {
  const activities = itemData.system?.activities;
  if (!activities || typeof activities !== "object") return [];
  return Object.entries(activities).map(([key, value]) => ({ key, value }));
}

function firstActivity(itemData, predicate) {
  return activitiesOf(itemData).find(({ value }) => predicate(value)) ?? null;
}

/* ------------------------------------------------------------------ */
/*  Parches sobre el objeto                                            */
/* ------------------------------------------------------------------ */

/**
 * Tipo de activación de reacción que conviene usar.
 *
 * Midi-QOL añade tipos propios al CONFIG de dnd5e para distinguir el
 * disparador: uno que salta al ser impactado y otro que salta al recibir daño.
 * Para una poción el bueno es el de recibir daño, que es el momento en que uno
 * se la bebe. El nombre de esos tipos se lee del CONFIG en tiempo de ejecución
 * y nunca se quema en el código: cambian entre versiones de Midi, y un nombre
 * inventado dejaría la poción con una activación que dnd5e no entiende.
 */
function reactionActivationType() {
  const types = CONFIG?.DND5E?.activityActivationTypes ?? CONFIG?.DND5E?.abilityActivationTypes ?? {};
  for (const candidate of ["reactiondamage", "reactionDamage", "reactiontaken"]) {
    if (candidate in types) return candidate;
  }
  return "reaction";
}

const PATCHERS = {
  /**
   * Acelera el uso de la poción un escalón.
   *
   * En reglas de 2024 beber una poción YA es una acción adicional (regla
   * general de la categoría en el SRD 5.2.1), así que convertir acción en
   * acción adicional no hacía nada y el resultado se anunciaba como "aplícalo
   * a mano". Ahora: si cuesta una acción, baja a acción adicional; si ya es
   * acción adicional, sube a reacción, que sí es una mejora real.
   */
  bonusActivation(itemData, _auto, outcome) {
    let changed = false;
    let toReaction = false;

    for (const { value } of activitiesOf(itemData)) {
      const type = value.activation?.type;
      if (type === "action") {
        value.activation.type = "bonus";
        changed = true;
      } else if (type === "bonus") {
        value.activation.type = reactionActivationType();
        changed = true;
        toReaction = true;
      }
    }

    if (toReaction && outcome) {
      outcome.appliedText =
        "Ya se bebía en un instante, así que la elaboración va más allá: puedes beberla como una reacción.";
      outcome.appliedLabel = "De reflejo";
    }
    return changed;
  },

  /** Un dado más (o menos) de curación, mínimo uno. */
  healingDice(itemData, auto) {
    const activity = firstActivity(itemData, (a) => a.type === "heal" && a.healing);
    if (!activity) return false;
    const healing = activity.value.healing;
    if (!Number.isFinite(healing.number)) return false;
    healing.number = Math.max(1, healing.number + auto.delta);
    return true;
  },

  /** Un dado más (o menos) en la primera parte de daño. */
  damageDice(itemData, auto) {
    const activity = firstActivity(itemData, (a) => Array.isArray(a.damage?.parts) && a.damage.parts.length);
    if (!activity) return false;
    const part = activity.value.damage.parts[0];
    if (!Number.isFinite(part.number)) return false;
    part.number = Math.max(1, part.number + auto.delta);
    return true;
  },

  /** La curación no se tira: se aplica el máximo posible. */
  maximizeHealing(itemData) {
    const activity = firstActivity(itemData, (a) => a.type === "heal" && a.healing);
    if (!activity) return false;
    const healing = activity.value.healing;
    const sides = Number(String(healing.denomination ?? "").replace(/\D/g, ""));
    if (!Number.isFinite(healing.number) || !sides) return false;
    // Se sustituyen los dados por su valor máximo, conservando el bono fijo.
    const flat = healing.number * sides;
    healing.number = 0;
    healing.denomination = null;
    healing.bonus = String(Number(healing.bonus || 0) + flat);
    return true;
  },

  /** El daño no se tira: se aplica el máximo posible. */
  maximizeDamage(itemData) {
    const activity = firstActivity(itemData, (a) => Array.isArray(a.damage?.parts) && a.damage.parts.length);
    if (!activity) return false;
    const part = activity.value.damage.parts[0];
    const sides = Number(String(part.denomination ?? "").replace(/\D/g, ""));
    if (!Number.isFinite(part.number) || !sides) return false;
    const flat = part.number * sides;
    part.number = 0;
    part.denomination = null;
    part.bonus = String(Number(part.bonus || 0) + flat);
    return true;
  },

  /** Duplica o reduce a la mitad la duración de la actividad. */
  durationScale(itemData, auto) {
    let changed = false;
    for (const { value } of activitiesOf(itemData)) {
      const duration = value.duration;
      const current = Number(duration?.value);
      if (!Number.isFinite(current) || current <= 0) continue;
      duration.value = Math.max(1, Math.round(current * auto.factor));
      changed = true;
    }
    return changed;
  },
};

/* ------------------------------------------------------------------ */
/*  Efectos activos que aplica la poción a quien la consume            */
/* ------------------------------------------------------------------ */

function baseEffect({ name, icon, seconds, description }) {
  return {
    name,
    img: icon ?? "icons/svg/aura.svg",
    description: description ?? "",
    disabled: false,
    duration: seconds ? { seconds } : {},
    changes: [],
    statuses: [],
    flags: { [MODULE_FLAG]: { fromCrafting: true } },
  };
}

const MODES = () => CONST.ACTIVE_EFFECT_MODES;

const EFFECT_BUILDERS = {
  /** Puntos de golpe temporales, con la cifra ya tirada al elaborar. */
  tempHp(auto, ctx) {
    const value = ctx.rolledValue;
    if (!Number.isFinite(value)) return null;
    const effect = baseEffect({
      name: `${ctx.label} (+${value} PG temporales)`,
      icon: "icons/svg/heal.svg",
      seconds: auto.seconds,
      description: `Otorga ${value} puntos de golpe temporales.`,
    });
    effect.changes.push({
      key: "system.attributes.hp.temp",
      mode: MODES().UPGRADE,
      value: String(value),
      priority: 20,
    });
    return effect;
  },

  /** Una condición estándar (Envenenado, Cegado…). */
  status(auto, ctx) {
    const effect = baseEffect({
      name: ctx.label,
      icon: "icons/svg/poison.svg",
      seconds: auto.seconds,
      description: ctx.text,
    });
    effect.statuses = [...auto.statuses];
    return effect;
  },

  /** Penalizador de velocidad. */
  speedPenalty(auto, ctx) {
    const effect = baseEffect({
      name: ctx.label,
      icon: "icons/svg/downgrade.svg",
      seconds: auto.seconds,
      description: ctx.text,
    });
    effect.changes.push({
      key: "system.attributes.movement.walk",
      mode: MODES().ADD,
      value: String(-auto.feet),
      priority: 20,
    });
    return effect;
  },

  /** Desventaja en una habilidad concreta (bandera de tiradas de dnd5e). */
  skillDisadvantage(auto, ctx) {
    const effect = baseEffect({
      name: ctx.label,
      icon: "icons/svg/downgrade.svg",
      seconds: auto.seconds,
      description: ctx.text,
    });
    effect.changes.push({
      key: `flags.dnd5e.disadvantage.skill.${auto.skill}`,
      mode: MODES().OVERRIDE,
      value: "1",
      priority: 20,
    });
    return effect;
  },

  /**
   * Recordatorio sin efecto mecánico: casos que dependen del criterio del DM
   * ("desventaja en tu SIGUIENTE tirada", "agotamiento al TERMINAR el efecto")
   * y que ninguna automatización puede decidir por él. Al menos queda visible
   * en la ficha y con un cronómetro, en vez de olvidarse.
   */
  marker(auto, ctx) {
    return baseEffect({
      name: `${ctx.label} (recordatorio)`,
      icon: auto.icon,
      seconds: auto.seconds,
      description: ctx.text,
    });
  },
};

/** Tipos que no crean un ActiveEffect, sino que actúan sobre la ficha al beber. */
const REMOVES_STATUS = "removeStatus";
const EXHAUSTION = "exhaustion";

/* ------------------------------------------------------------------ */
/*  Entrada principal                                                  */
/* ------------------------------------------------------------------ */

/**
 * Aplica al objeto clonado todo lo que se pueda automatizar.
 *
 * @param {object} itemData - Datos del objeto clonado (se modifican in situ).
 * @param {object[]} outcomes - Efectos e inconvenientes ya resueltos.
 * @returns {{applied: string[], manual: string[], effects: object[]}}
 */
export function automateOutcomes(itemData, outcomes) {
  const applied = [];
  const manual = [];
  const effects = [];
  const removeStatuses = [];
  let exhaustion = 0;

  for (const outcome of outcomes) {
    const auto = outcome.auto;
    if (!auto) {
      manual.push(outcome.label);
      continue;
    }

    // La cantidad ya la aplica potion-item.js sobre system.quantity.
    if (auto.type === "quantity") {
      applied.push(outcome.label);
      continue;
    }

    if (auto.type === REMOVES_STATUS) {
      removeStatuses.push(...auto.statuses);
      applied.push(outcome.label);
      continue;
    }

    if (auto.type === EXHAUSTION) {
      exhaustion += auto.levels ?? 1;
      applied.push(outcome.label);
      continue;
    }

    const ctx = {
      label: outcome.label,
      text: outcome.text,
      rolledValue: outcome.rolledValue ?? null,
    };

    try {
      if (PATCHERS[auto.type]) {
        if (PATCHERS[auto.type](itemData, auto, outcome)) applied.push(outcome.label);
        else manual.push(outcome.label);
        continue;
      }

      if (EFFECT_BUILDERS[auto.type]) {
        const effect = EFFECT_BUILDERS[auto.type](auto, ctx);
        if (effect) {
          effects.push(effect);
          applied.push(outcome.label);
        } else {
          manual.push(outcome.label);
        }
        continue;
      }

      manual.push(outcome.label);
    } catch (err) {
      console.warn(`Taberna de Apuestas | No se pudo automatizar "${outcome.label}":`, err);
      manual.push(outcome.label);
    }
  }

  // Todo lo que debe pasarle a quien beba la poción se guarda como datos en
  // el propio objeto. potion-consumption.js lo lee y lo aplica al usarlo.
  const onConsume = {
    effects,
    removeStatuses: [...new Set(removeStatuses)],
    exhaustion,
  };
  if (effects.length || onConsume.removeStatuses.length || exhaustion) {
    foundry.utils.setProperty(itemData, `flags.${MODULE_FLAG}.onConsume`, onConsume);
  }

  return { applied, manual, effects, onConsume };
}

