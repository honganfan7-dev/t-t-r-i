import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDamage,
  computeStakeDamagePerSec,
  computeStars,
  computeTideLevel,
  evaluateUnityAura,
  getCounterMultiplier,
  isTideLow,
  selectTarget,
} from './rules';
import { STAGES, PLAYER_UNITS, HEROES, TECH_TREE } from './data';

test('game content contains 3 eras, 15 stages, 12 player units, and 2+ heroes', () => {
  assert.equal(STAGES.length, 15);
  assert.equal(PLAYER_UNITS.length, 12);
  assert.ok(Object.keys(HEROES).length >= 2);
  assert.equal(TECH_TREE.length, 12);
  assert.equal(STAGES.filter((s) => s.missionType === 'boss').length, 3);
});

test('counter matrix makes shields resist ranged and fear special armor-pierce', () => {
  const rangedVsShield = getCounterMultiplier('ranged', 'defense', false);
  const specialVsShield = getCounterMultiplier('special', 'defense', true);
  const meleeVsRanged = getCounterMultiplier('melee', 'ranged', false);
  assert.ok(rangedVsShield < 0.6, `Expected ranged vs shield < 0.6, got ${rangedVsShield}`);
  assert.ok(specialVsShield > 1.25, `Expected special vs shield > 1.25, got ${specialVsShield}`);
  assert.ok(meleeVsRanged > 1.2, `Expected melee vs ranged > 1.2, got ${meleeVsRanged}`);
});

test('computeDamage respects bamboo stealth cover and hill height bonus', () => {
  const normal = computeDamage({
    rawDamage: 40,
    attackerRole: 'ranged',
    defenderRole: 'melee',
    defenderArmor: 0.1,
    armorPierce: false,
    formationAtkMult: 1,
    defenderFormationDefMult: 1,
    inUnity: false,
    unityBonus: 0,
    defenderInBamboo: false,
    attackerInHill: false,
    attackerInBambooAmbush: false,
    isCrit: false,
    buffActive: false,
    defenderBlockChance: 0,
    blockRoll: 1,
  });
  const bambooCovered = computeDamage({
    rawDamage: 40,
    attackerRole: 'ranged',
    defenderRole: 'melee',
    defenderArmor: 0.1,
    armorPierce: false,
    formationAtkMult: 1,
    defenderFormationDefMult: 1,
    inUnity: false,
    unityBonus: 0,
    defenderInBamboo: true,
    attackerInHill: false,
    attackerInBambooAmbush: false,
    isCrit: false,
    buffActive: false,
    defenderBlockChance: 0,
    blockRoll: 1,
  });
  const hillBoost = computeDamage({
    rawDamage: 40,
    attackerRole: 'ranged',
    defenderRole: 'melee',
    defenderArmor: 0.1,
    armorPierce: false,
    formationAtkMult: 1,
    defenderFormationDefMult: 1,
    inUnity: false,
    unityBonus: 0,
    defenderInBamboo: false,
    attackerInHill: true,
    attackerInBambooAmbush: false,
    isCrit: false,
    buffActive: false,
    defenderBlockChance: 0,
    blockRoll: 1,
  });

  assert.ok(bambooCovered.damage < normal.damage);
  assert.ok(hillBoost.damage > normal.damage);
});

test('Bach Dang tide exposes stakes at low tide and deals zero damage at high tide', () => {
  const highTide = computeTideLevel(0); // cos(0) = 1
  const lowTide = computeTideLevel(13); // cos(pi) = -1 -> 0
  assert.equal(isTideLow(highTide), false);
  assert.equal(isTideLow(lowTide), true);
  assert.equal(computeStakeDamagePerSec(highTide, false), 0);
  assert.ok(computeStakeDamagePerSec(lowTide, false) > 30);
  assert.ok(computeStakeDamagePerSec(lowTide, true) > computeStakeDamagePerSec(lowTide, false));
});

test('Unity aura activates only with 3+ distinct player combat roles', () => {
  const twoRoles = evaluateUnityAura([
    { faction: 'player', role: 'melee', hp: 100, x: 400 },
    { faction: 'player', role: 'melee', hp: 100, x: 410 },
    { faction: 'player', role: 'ranged', hp: 80, x: 350 },
    { faction: 'player', role: 'farmer', hp: 50, x: 200 },
  ]);
  assert.equal(twoRoles.active, false);

  const threeRoles = evaluateUnityAura([
    { faction: 'player', role: 'melee', hp: 100, x: 400 },
    { faction: 'player', role: 'ranged', hp: 80, x: 350 },
    { faction: 'player', role: 'defense', hp: 200, x: 440 },
  ]);
  assert.equal(threeRoles.active, true);
  assert.equal(threeRoles.classCount, 3);
});

test('target selection favors closest frontliner and prioritizes shields for specials', () => {
  const target = selectTarget(
    { x: 500, faction: 'player', role: 'special', range: 90 },
    [
      { uid: 1, x: 545, hp: 100, role: 'melee' },
      { uid: 2, x: 575, hp: 200, role: 'defense' },
    ]
  );
  assert.equal(target?.uid, 2);
});

test('star rating scales cleanly with win state and base HP remaining', () => {
  assert.equal(computeStars(false, 500, 1000, 60), 0);
  assert.equal(computeStars(true, 200, 1000, 140), 1);
  assert.equal(computeStars(true, 550, 1000, 140), 2);
  assert.equal(computeStars(true, 900, 1000, 140), 3);
});
