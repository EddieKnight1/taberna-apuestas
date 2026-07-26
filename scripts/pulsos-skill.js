import { getSkillBonus, getAbilityScore, SKILLS_ES, ABILITIES_ES } from "./dnd5e-actor.js";
import { getSetting } from "./settings.js";

// Constitución queda fuera a propósito: esa característica ya se usa como
// el "aguante" (pool que se agota con cada tirada), no como característica
// para decidir el bono de la tirada.
const ABILITY_SKILL_SETTING = {
  str: "pulsosSkillForStr",
  dex: "pulsosSkillForDex",
  int: "pulsosSkillForInt",
  wis: "pulsosSkillForWis",
  cha: "pulsosSkillForCha",
};

/**
 * Decide qué habilidad usa un jugador de Pulsos, y con qué bono, según el
 * modo elegido por el GM en los settings:
 * - "athletics" (por defecto, la regla clásica): siempre Atletismo.
 * - "highestAbility": la característica más alta del personaje entre
 *   Fuerza, Destreza, Inteligencia, Sabiduría o Carisma, usando la
 *   habilidad que el GM haya asociado a esa característica en los ajustes.
 */
export function resolvePulsosSkill(actor) {
  const mode = getSetting("pulsosSkillMode");

  if (mode === "highestAbility") {
    let bestAbility = "str";
    let bestScore = -Infinity;
    for (const ability of Object.keys(ABILITY_SKILL_SETTING)) {
      const score = getAbilityScore(actor, ability);
      if (score > bestScore) {
        bestScore = score;
        bestAbility = ability;
      }
    }
    const skillKey = getSetting(ABILITY_SKILL_SETTING[bestAbility]);
    return {
      skillBonus: getSkillBonus(actor, skillKey),
      skillLabel: `${SKILLS_ES[skillKey] ?? skillKey} (${ABILITIES_ES[bestAbility]})`,
    };
  }

  return {
    skillBonus: getSkillBonus(actor, "ath"),
    skillLabel: SKILLS_ES.ath,
  };
}
