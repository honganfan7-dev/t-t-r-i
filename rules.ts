import { FORMATIONS, TECH_TREE, UNIT_MAP } from './data';
import {
  BattleUnitEntity,
  FormationId,
  SaveData,
  TerrainZone,
  UnitRole,
} from './types';

/**
 * Rock-paper-scissors counter matrix:
 * - defense (Khiên) heavily resists ranged arrows (-55%), weak to armor-piercing/special (+35%)
 * - melee (Cận chiến) shreds ranged (+25%)
 * - ranged (Tầm xa) weak in close combat vs melee, steady vs defense reduced
 * - special (Voi/Hỏa công) excels at breaking defense walls (+35%)
 */
export function getCounterMultiplier(
  attackerRole: UnitRole,
  defenderRole: UnitRole,
  attackerArmorPierce: boolean
): number {
  let mult = 1.0;

  if (defenderRole === 'defense') {
    if (attackerRole === 'ranged') mult *= attackerArmorPierce ? 0.62 : 0.45;
    if (attackerRole === 'special') mult *= 1.38;
    if (attackerRole === 'melee' && attackerArmorPierce) mult *= 1.2;
  }

  if (defenderRole === 'ranged') {
    if (attackerRole === 'melee') mult *= 1.28;
    if (attackerRole === 'special') mult *= 1.2;
  }

  if (defenderRole === 'melee') {
    if (attackerRole === 'ranged') mult *= 1.1;
  }

  if (defenderRole === 'boss' && attackerArmorPierce) {
    mult *= 1.15;
  }

  return mult;
}

export function computeDamage(params: {
  rawDamage: number;
  attackerRole: UnitRole;
  defenderRole: UnitRole;
  defenderArmor: number;
  armorPierce: boolean;
  formationAtkMult: number;
  defenderFormationDefMult: number;
  inUnity: boolean;
  unityBonus: number;
  defenderInBamboo: boolean;
  attackerInHill: boolean;
  attackerInBambooAmbush: boolean;
  isCrit: boolean;
  buffActive: boolean;
  defenderBlockChance: number;
  blockRoll: number;
}): { damage: number; blocked: boolean; crit: boolean } {
  const {
    rawDamage,
    attackerRole,
    defenderRole,
    defenderArmor,
    armorPierce,
    formationAtkMult,
    defenderFormationDefMult,
    inUnity,
    unityBonus,
    defenderInBamboo,
    attackerInHill,
    attackerInBambooAmbush,
    isCrit,
    buffActive,
    defenderBlockChance,
    blockRoll,
  } = params;

  const counterMult = getCounterMultiplier(attackerRole, defenderRole, armorPierce);
  let dmg = rawDamage * counterMult * formationAtkMult;

  if (inUnity) dmg *= 1 + unityBonus;
  if (buffActive) dmg *= 1.32;
  if (attackerInHill && attackerRole === 'ranged') dmg *= 1.18;
  if (attackerInBambooAmbush && attackerRole !== 'ranged') dmg *= 1.22;
  if (isCrit) dmg *= 1.55;

  // Armor reduction (armor piercing ignores 60% of armor)
  const effectiveArmor = Math.min(0.65, armorPierce ? defenderArmor * 0.4 : defenderArmor);
  dmg *= 1 - effectiveArmor;
  dmg /= Math.max(0.75, defenderFormationDefMult);

  // Bamboo shields occupants against ranged fire
  if (defenderInBamboo && attackerRole === 'ranged') {
    dmg *= 0.7;
  }

  // Shield block check
  const blocked = blockRoll < defenderBlockChance && !armorPierce;
  if (blocked) {
    dmg *= 0.42;
  }

  return {
    damage: Math.max(1, Math.round(dmg)),
    blocked,
    crit: isCrit && !blocked,
  };
}

export function getTechTotal(save: SaveData, effectKey: (typeof TECH_TREE)[number]['effectKey']): number {
  let total = 0;
  for (const node of TECH_TREE) {
    if (node.effectKey === effectKey) {
      total += (save.techLevels[node.id] ?? 0) * node.valuePerLevel;
    }
  }
  return total;
}

export function getUnitScaledStats(
  defId: string,
  level: number,
  save?: SaveData
): { maxHp: number; damage: number; armor: number; range: number } {
  const def = UNIT_MAP[defId];
  if (!def) return { maxHp: 100, damage: 10, armor: 0, range: 40 };
  const lvlMult = 1 + (Math.max(1, level) - 1) * 0.1;

  let dmgBonus = 0;
  let armorBonus = 0;
  if (save) {
    if (def.role === 'melee') dmgBonus = getTechTotal(save, 'melee_dmg');
    if (def.role === 'ranged') dmgBonus = getTechTotal(save, 'ranged_dmg');
    if (def.role === 'special') dmgBonus = getTechTotal(save, 'special_dmg');
    if (def.role === 'defense') armorBonus = getTechTotal(save, 'shield_armor');
  }

  return {
    maxHp: Math.round(def.maxHp * lvlMult),
    damage: Math.round(def.damage * lvlMult * (1 + dmgBonus)),
    armor: Math.min(0.65, def.armor + armorBonus),
    range: def.range,
  };
}

export function getUnitUpgradeCost(level: number): number {
  return Math.round(80 * Math.pow(1.42, Math.max(0, level - 1)));
}

export function getTechUpgradeCost(nodeId: string, currentLevel: number): number {
  const node = TECH_TREE.find((t) => t.id === nodeId);
  if (!node) return 9999;
  return node.baseCostGold + currentLevel * node.costPerLevel;
}

export function getFormationModifiers(formation: FormationId, save?: SaveData) {
  const base = FORMATIONS[formation];
  const bonus = save ? getTechTotal(save, 'formation_bonus') : 0;
  return {
    atkMult: base.atkMult + (base.atkMult > 1 ? bonus : 0),
    defMult: base.defMult + (base.defMult > 1 ? bonus : 0),
    speedMult: base.speedMult,
    critBonus: base.critBonus + bonus * 0.5,
    holdForward: base.holdForward,
  };
}

/**
 * Đoàn Kết (Unity Aura): activated when player fields at least 3 distinct combat classes
 * (melee, ranged, defense, special, hero) close together.
 */
export function evaluateUnityAura(units: Pick<BattleUnitEntity, 'faction' | 'role' | 'hp' | 'x'>[]): {
  active: boolean;
  classCount: number;
} {
  const roles = new Set<string>();
  const combat = units.filter(
    (u) => u.faction === 'player' && u.hp > 0 && u.role !== 'farmer'
  );
  for (const u of combat) {
    roles.add(u.role);
  }
  return {
    active: roles.size >= 3 && combat.length >= 3,
    classCount: roles.size,
  };
}

/**
 * Bạch Đằng tide oscillator:
 * Returns 0 (low tide — stakes fully exposed & deal heavy pierce damage!) to 1 (high tide).
 * Full cycle is 26 seconds so players actively plan pushes around the ebb tide.
 */
export function computeTideLevel(battleTime: number): number {
  const phase = (battleTime / 26) * Math.PI * 2;
  return 0.5 + 0.5 * Math.cos(phase);
}

export function isTideLow(tideLevel: number): boolean {
  return tideLevel <= 0.36;
}

export function getZoneAt(zones: TerrainZone[], x: number): TerrainZone | null {
  for (const z of zones) {
    if (x >= z.xStart && x <= z.xEnd) return z;
  }
  return null;
}

export function computeStakeDamagePerSec(tideLevel: number, isBoss: boolean): number {
  if (!isTideLow(tideLevel)) return 0;
  const intensity = 1 - tideLevel / 0.36; // 0..1
  return Math.round((isBoss ? 72 : 42) * (0.45 + 0.55 * intensity));
}

export function computeEconUpgradeCost(econLevel: number): number {
  return 75 + (econLevel - 1) * 65;
}

export function computeStars(
  won: boolean,
  playerBaseHp: number,
  playerBaseMaxHp: number,
  clearTime: number
): number {
  if (!won) return 0;
  const hpRatio = playerBaseMaxHp > 0 ? playerBaseHp / playerBaseMaxHp : 0;
  let stars = 1;
  if (hpRatio >= 0.45) stars = 2;
  if (hpRatio >= 0.72 || clearTime <= 95) stars = 3;
  return stars;
}

export function selectTarget<T extends { uid: number; x: number; hp: number; role: UnitRole }>(
  attacker: Pick<BattleUnitEntity, 'x' | 'faction' | 'role' | 'range'>,
  enemies: T[]
): T | null {
  if (enemies.length === 0) return null;
  let best: T | null = null;
  let bestScore = Infinity;

  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const dist = Math.abs(e.x - attacker.x);
    let score = dist;

    // Slight threat prioritization without ignoring nearby frontliners
    if (attacker.role === 'ranged' && e.role === 'melee' && dist <= attacker.range + 40) {
      score -= 35;
    }
    if (attacker.role === 'special' && e.role === 'defense' && dist <= attacker.range + 60) {
      score -= 55;
    }
    if (e.role === 'boss' && dist <= attacker.range + 40) {
      score -= 25;
    }
    if (e.role === 'farmer') {
      score += 40;
    }

    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}
