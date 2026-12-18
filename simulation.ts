import {
  ENEMY_BASE_X,
  ERAS,
  FARMER_UNIT,
  HEROES,
  PLAYER_BASE_X,
  SKINS,
  UNIT_MAP,
  WORLD_WIDTH,
  getPlayerUnitsForEra,
  getStageById,
} from './data';
import {
  clamp,
  computeDamage,
  computeEconUpgradeCost,
  computeStakeDamagePerSec,
  computeStars,
  computeTideLevel,
  evaluateUnityAura,
  getFormationModifiers,
  getTechTotal,
  getUnitScaledStats,
  getZoneAt,
  isTideLow,
  selectTarget,
} from './rules';
import { soundEngine } from './audio';
import {
  BattlePhase,
  BattleUnitEntity,
  FloatingTextEntity,
  FormationId,
  HeroId,
  HudSnapshot,
  ParticleEntity,
  ProjectileEntity,
  SaveData,
  StageDefinition,
  UnitDefinition,
} from './types';

export interface BattleResult {
  won: boolean;
  stars: number;
  rewardGold: number;
  rewardGems: number;
  rewardShards?: { heroId: HeroId; amount: number };
  kills: number;
  unitsSpawned: number;
  heroSkillsUsed: number;
  bossKilled: boolean;
  clearTime: number;
}

const MAX_PROJECTILES = 120;
const MAX_PARTICLES = 260;
const MAX_FLOATING_TEXTS = 80;

export class BattleSimulation {
  public stage: StageDefinition;
  public save: SaveData;
  public phase: BattlePhase = 'playing';
  public time = 0;
  public hitstop = 0;
  public trauma = 0;
  public shakeX = 0;
  public shakeY = 0;
  public speedMultiplier: 1 | 2 = 1;

  public rice = 160;
  public riceCap = 450;
  public econLevel = 1;
  public passiveRiceRate = 9;
  public riceAccum = 0;

  public playerBaseHp = 900;
  public playerBaseMaxHp = 900;
  public enemyBaseHp = 620;
  public enemyBaseMaxHp = 620;
  public playerBaseFlash = 0;
  public enemyBaseFlash = 0;
  public towerArrowTimer = 0;

  public formation: FormationId = 'vanguard';
  public unityActive = false;
  public unityClasses = 0;

  public tideLevel = 1;
  public stakeTickAccum = 0;

  public units: BattleUnitEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public particles: ParticleEntity[] = [];
  public floatingTexts: FloatingTextEntity[] = [];

  public unitCooldowns: Record<string, number> = {};
  public farmerCooldown = 0;

  public heroId: HeroId = 'thanh_giong';
  public heroUid: number | null = null;
  public heroRespawn = 0;
  public heroActiveCd = 0;
  public heroActiveMaxCd = 11;
  public heroUltCd = 0;
  public heroUltMaxCd = 28;
  public armyBuffTimer = 0;

  public bossUid: number | null = null;
  public bossSpawned = false;
  public bossKilled = false;
  public bossWarningTimer = 0;

  public escortUid: number | null = null;

  public kills = 0;
  public unitsSpawned = 0;
  public heroSkillsUsed = 0;
  public starsEarned = 0;
  public bannerMessage: string | null = null;
  public bannerTimer = 0;

  public cameraX = 0;
  public viewportWorldW = 1280;
  public userDraggedCamera = false;

  private uidSeq = 1;
  private waveCursor = 0;
  private spawnQueue: { time: number; unitId: string; isElite?: boolean }[] = [];
  private projPoolIdx = 0;
  private partPoolIdx = 0;
  private textPoolIdx = 0;
  private resultSent = false;
  private endBeatTimer = 0;
  private pendingResult: 'victory' | 'defeat' | null = null;
  private onFinish?: (result: BattleResult) => void;
  private trailColor = '#f5d284';

  constructor(stageId: number, save: SaveData, onFinish?: (result: BattleResult) => void) {
    this.stage = getStageById(stageId);
    this.save = save;
    this.onFinish = onFinish;

    const skin = SKINS.find((s) => s.id === save.selectedSkin) ?? SKINS[0];
    this.trailColor = skin.trailColor;

    // Pre-allocate object pools (Zero-GC during combat)
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        faction: 'player',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        targetX: 0,
        damage: 0,
        armorPierce: false,
        splashRadius: 0,
        knockback: 0,
        kind: 'arrow',
        color: '#fff',
        life: 0,
        maxLife: 1,
        hitUids: [],
      });
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#fff',
        alpha: 1,
        life: 0,
        maxLife: 0.5,
        gravity: 0,
        kind: 'spark',
        rotation: 0,
        vRot: 0,
      });
    }
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -30,
        text: '',
        color: '#fff',
        scale: 1,
        life: 0,
        maxLife: 0.9,
      });
    }

    this.reset(stageId, save);
  }

  public reset(stageId: number, save: SaveData) {
    this.stage = getStageById(stageId);
    this.save = save;
    this.phase = 'playing';
    this.time = 0;
    this.hitstop = 0;
    this.trauma = 0;
    this.speedMultiplier = 1;
    this.pendingResult = null;
    this.endBeatTimer = 0;
    this.resultSent = false;

    const riceCapBonus = this.stage.missionType === 'limited_resource' ? 0 : getTechTotal(save, 'rice_cap');
    const riceRateBonus = getTechTotal(save, 'rice_rate');
    const baseHpBonus = getTechTotal(save, 'base_hp');

    this.rice = this.stage.startRice;
    this.riceCap = this.stage.riceCap + riceCapBonus;
    this.econLevel = 1;
    this.passiveRiceRate = this.stage.passiveRiceRate * (1 + riceRateBonus);
    this.playerBaseMaxHp = Math.round(this.stage.playerBaseHp * (1 + baseHpBonus));
    this.playerBaseHp = this.playerBaseMaxHp;
    this.enemyBaseMaxHp = this.stage.enemyBaseHp;
    this.enemyBaseHp = this.enemyBaseMaxHp;
    this.playerBaseFlash = 0;
    this.enemyBaseFlash = 0;
    this.towerArrowTimer = 0;

    this.formation = 'vanguard';
    this.unityActive = false;
    this.unityClasses = 0;
    this.tideLevel = 1;
    this.stakeTickAccum = 0;

    this.units = [];
    this.projectiles.forEach((p) => (p.active = false));
    this.particles.forEach((p) => (p.active = false));
    this.floatingTexts.forEach((t) => (t.active = false));

    this.unitCooldowns = {};
    this.farmerCooldown = 0;
    this.armyBuffTimer = 0;
    this.bossUid = null;
    this.bossSpawned = false;
    this.bossKilled = false;
    this.bossWarningTimer = 0;
    this.escortUid = null;
    this.kills = 0;
    this.unitsSpawned = 0;
    this.heroSkillsUsed = 0;
    this.starsEarned = 0;

    // Hero setup
    this.heroId = save.unlockedHeroes.includes(save.selectedHero)
      ? save.selectedHero
      : 'thanh_giong';
    const heroDef = HEROES[this.heroId];
    const cdRed = Math.min(0.4, getTechTotal(save, 'hero_cd'));
    this.heroActiveMaxCd = +(heroDef.active.cooldown * (1 - cdRed)).toFixed(1);
    this.heroUltMaxCd = +(heroDef.ultimate.cooldown * (1 - cdRed)).toFixed(1);
    this.heroActiveCd = 0;
    this.heroUltCd = 0;
    this.heroRespawn = 0;

    // Build wave spawn queue
    this.spawnQueue = [];
    for (const w of this.stage.waves) {
      for (let i = 0; i < w.count; i++) {
        this.spawnQueue.push({
          time: w.time + i * w.spacing,
          unitId: w.unitId,
          isElite: w.isElite,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.time - b.time);
    this.waveCursor = 0;

    // Spawn starting Farmer + Hero + Escort cart if needed
    this.spawnFarmerInternal(true);
    this.spawnHero();

    if (this.stage.missionType === 'escort') {
      this.spawnEscortCart();
    }

    this.showBanner(`${this.stage.name} · ${this.stage.missionLabel}`, 3.2);
    this.cameraX = 0;
    this.userDraggedCamera = false;

    const era = ERAS[this.stage.era];
    soundEngine.startBgm(era.id, era.musicScale);
  }

  public getEraUnits(): UnitDefinition[] {
    return getPlayerUnitsForEra(this.stage.era);
  }

  public setFormation(f: FormationId) {
    this.formation = f;
    soundEngine.playClick();
    const labelMap: Record<FormationId, string> = {
      vanguard: 'Đội hình: Tiên Phong',
      defense: 'Đội hình: Phòng Thủ',
      flank: 'Đội hình: Bao Vây',
      all_out: 'Đội hình: Tổng Lực',
    };
    this.showBanner(labelMap[f], 1.8);
  }

  public toggleSpeed() {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
    soundEngine.playClick();
  }

  public setPaused(paused: boolean) {
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.phase = paused ? 'paused' : 'playing';
  }

  public panCamera(dx: number) {
    const maxCam = Math.max(0, WORLD_WIDTH - this.viewportWorldW);
    this.cameraX = clamp(this.cameraX + dx, 0, maxCam);
    this.userDraggedCamera = true;
  }

  public setCameraX(x: number) {
    const maxCam = Math.max(0, WORLD_WIDTH - this.viewportWorldW);
    this.cameraX = clamp(x, 0, maxCam);
    this.userDraggedCamera = true;
  }

  public upgradeEconomy(): boolean {
    if (this.phase !== 'playing') return false;
    const cost = computeEconUpgradeCost(this.econLevel);
    if (this.rice < cost || this.econLevel >= 5) return false;
    this.rice -= cost;
    this.econLevel += 1;
    this.passiveRiceRate += 4.2;
    this.riceCap += 80;
    this.spawnFloatingText(PLAYER_BASE_X + 20, -110, `Kinh tế Cấp ${this.econLevel}!`, '#f2be49', 1.15);
    this.spawnBurst(PLAYER_BASE_X + 20, -50, '#f2be49', 14, 'gold');
    soundEngine.playHarvest();
    return true;
  }

  public spawnFarmer(): boolean {
    if (this.phase !== 'playing') return false;
    const farmerCount = this.units.filter((u) => u.faction === 'player' && u.role === 'farmer' && u.hp > 0).length;
    if (farmerCount >= 5) return false;
    if (this.farmerCooldown > 0 || this.rice < FARMER_UNIT.cost) return false;
    this.rice -= FARMER_UNIT.cost;
    this.farmerCooldown = FARMER_UNIT.cooldown;
    this.spawnFarmerInternal(false);
    soundEngine.playSpawn();
    return true;
  }

  private spawnFarmerInternal(free: boolean) {
    const farmerSpeedBonus = getTechTotal(this.save, 'farmer_speed');
    const ent: BattleUnitEntity = {
      uid: this.uidSeq++,
      defId: FARMER_UNIT.id,
      faction: 'player',
      role: 'farmer',
      x: PLAYER_BASE_X + 35 + Math.random() * 20,
      y: 0,
      vx: 0,
      vy: 0,
      laneOffset: -6 + Math.random() * 12,
      facing: 1,
      hp: FARMER_UNIT.maxHp,
      maxHp: FARMER_UNIT.maxHp,
      damage: FARMER_UNIT.damage,
      moveSpeed: FARMER_UNIT.moveSpeed * (1 + farmerSpeedBonus),
      range: FARMER_UNIT.range,
      attackInterval: FARMER_UNIT.attackInterval,
      armor: 0,
      armorPierce: false,
      splashRadius: 0,
      knockback: 0,
      blockChance: 0,
      height: FARMER_UNIT.height,
      width: FARMER_UNIT.width,
      primaryColor: FARMER_UNIT.primaryColor,
      secondaryColor: FARMER_UNIT.secondaryColor,
      weaponColor: FARMER_UNIT.weaponColor,
      visualKey: 'farmer',
      anim: 'walk',
      animTimer: 0,
      walkCycle: Math.random() * 6,
      attackCooldown: 0,
      attackWindup: 0,
      attackDidHit: false,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      buffTimer: 0,
      deathTimer: 0,
      squashX: 1,
      squashY: 1,
      inBamboo: false,
      inHill: false,
      inUnity: false,
      farmerState: 'to_field',
      farmerCarry: 0,
      farmerTimer: 0,
      weaponTrailAlpha: 0,
      attackToken: false,
    };
    this.units.push(ent);
    if (!free) {
      this.unitsSpawned += 1;
    }
  }

  public spawnPlayerUnit(unitId: string): boolean {
    if (this.phase !== 'playing') return false;
    const def = UNIT_MAP[unitId];
    if (!def) return false;
    const cd = this.unitCooldowns[unitId] ?? 0;
    if (cd > 0 || this.rice < def.cost) return false;

    this.rice -= def.cost;
    this.unitCooldowns[unitId] = def.cooldown;
    this.unitsSpawned += 1;

    const lvl = this.save.unitLevels[unitId] ?? 1;
    const scaled = getUnitScaledStats(unitId, lvl, this.save);
    const skin = SKINS.find((s) => s.id === this.save.selectedSkin) ?? SKINS[0];

    const ent: BattleUnitEntity = {
      uid: this.uidSeq++,
      defId: def.id,
      faction: 'player',
      role: def.role,
      x: PLAYER_BASE_X + 46 + Math.random() * 18,
      y: 0,
      vx: 0,
      vy: 0,
      laneOffset: -10 + Math.random() * 20,
      facing: 1,
      hp: scaled.maxHp,
      maxHp: scaled.maxHp,
      damage: scaled.damage,
      moveSpeed: def.moveSpeed,
      range: scaled.range,
      attackInterval: def.attackInterval,
      armor: scaled.armor,
      armorPierce: def.armorPierce,
      splashRadius: def.splashRadius,
      knockback: def.knockback,
      blockChance: def.blockChance,
      height: def.height,
      width: def.width,
      primaryColor: skin.primaryTint || def.primaryColor,
      secondaryColor: skin.accentTint || def.secondaryColor,
      weaponColor: def.weaponColor,
      visualKey: def.visualKey,
      projectileSpeed: def.projectileSpeed,
      projectileType: def.projectileType,
      anim: 'walk',
      animTimer: 0,
      walkCycle: Math.random() * 6,
      attackCooldown: 0.2,
      attackWindup: 0,
      attackDidHit: false,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      buffTimer: this.armyBuffTimer > 0 ? this.armyBuffTimer : 0,
      deathTimer: 0,
      squashX: 0.9,
      squashY: 1.1,
      inBamboo: false,
      inHill: false,
      inUnity: false,
      weaponTrailAlpha: 0,
      attackToken: false,
    };
    this.units.push(ent);
    this.spawnBurst(ent.x, -10, '#cbb893', 6, 'dust');
    soundEngine.playSpawn();
    return true;
  }

  private spawnHero() {
    const heroDef = HEROES[this.heroId];
    const lvl = this.save.heroLevels[this.heroId] ?? 1;
    const mult = 1 + (lvl - 1) * 0.12;
    const ent: BattleUnitEntity = {
      uid: this.uidSeq++,
      defId: `hero_${this.heroId}`,
      faction: 'player',
      role: 'hero',
      x: PLAYER_BASE_X + 75,
      y: 0,
      vx: 0,
      vy: 0,
      laneOffset: 0,
      facing: 1,
      hp: Math.round(heroDef.maxHp * mult),
      maxHp: Math.round(heroDef.maxHp * mult),
      damage: Math.round(heroDef.damage * mult),
      moveSpeed: heroDef.moveSpeed,
      range: heroDef.range,
      attackInterval: heroDef.attackInterval,
      armor: heroDef.armor,
      armorPierce: true,
      splashRadius: 58,
      knockback: 46,
      blockChance: 0.22,
      height: 78,
      width: 38,
      primaryColor: heroDef.primaryColor,
      secondaryColor: heroDef.accentColor,
      weaponColor: '#f2d388',
      visualKey: `hero_${this.heroId}`,
      anim: 'idle',
      animTimer: 0,
      walkCycle: 0,
      attackCooldown: 0.15,
      attackWindup: 0,
      attackDidHit: false,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      buffTimer: 0,
      deathTimer: 0,
      squashX: 1,
      squashY: 1,
      inBamboo: false,
      inHill: false,
      inUnity: false,
      isHero: true,
      heroId: this.heroId,
      weaponTrailAlpha: 0,
      attackToken: false,
    };
    this.units.push(ent);
    this.heroUid = ent.uid;
    this.spawnBurst(ent.x, -30, '#f2be49', 16, 'gold');
  }

  private spawnEscortCart() {
    const cart: BattleUnitEntity = {
      uid: this.uidSeq++,
      defId: 'escort_cart',
      faction: 'player',
      role: 'defense',
      x: PLAYER_BASE_X + 120,
      y: 0,
      vx: 0,
      vy: 0,
      laneOffset: 4,
      facing: 1,
      hp: Math.round(this.stage.playerBaseHp * 0.65),
      maxHp: Math.round(this.stage.playerBaseHp * 0.65),
      damage: 0,
      moveSpeed: 20,
      range: 0,
      attackInterval: 99,
      armor: 0.25,
      armorPierce: false,
      splashRadius: 0,
      knockback: 0,
      blockChance: 0,
      height: 62,
      width: 74,
      primaryColor: '#7a522a',
      secondaryColor: '#f2be49',
      weaponColor: '#d99b26',
      visualKey: 'escort_cart',
      anim: 'walk',
      animTimer: 0,
      walkCycle: 0,
      attackCooldown: 99,
      attackWindup: 0,
      attackDidHit: false,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      buffTimer: 0,
      deathTimer: 0,
      squashX: 1,
      squashY: 1,
      inBamboo: false,
      inHill: false,
      inUnity: false,
      isEscort: true,
      weaponTrailAlpha: 0,
      attackToken: false,
    };
    this.units.push(cart);
    this.escortUid = cart.uid;
  }

  private spawnEnemyUnit(unitId: string, isElite = false, xOverride?: number) {
    const def = UNIT_MAP[unitId];
    if (!def) return;
    const diffScale = 1 + (this.stage.id - 1) * 0.045;
    const eliteMult = isElite ? 1.45 : 1;

    const ent: BattleUnitEntity = {
      uid: this.uidSeq++,
      defId: def.id,
      faction: 'enemy',
      role: def.role,
      x: xOverride ?? ENEMY_BASE_X - 44 - Math.random() * 20,
      y: 0,
      vx: 0,
      vy: 0,
      laneOffset: -10 + Math.random() * 20,
      facing: -1,
      hp: Math.round(def.maxHp * (def.isBoss ? 1 : diffScale * eliteMult)),
      maxHp: Math.round(def.maxHp * (def.isBoss ? 1 : diffScale * eliteMult)),
      damage: Math.round(def.damage * (def.isBoss ? 1 : 1 + (this.stage.id - 1) * 0.03) * (isElite ? 1.25 : 1)),
      moveSpeed: def.moveSpeed,
      range: def.range,
      attackInterval: def.attackInterval,
      armor: def.armor,
      armorPierce: def.armorPierce,
      splashRadius: def.splashRadius,
      knockback: def.knockback,
      blockChance: def.blockChance,
      height: def.height * (isElite ? 1.12 : 1),
      width: def.width * (isElite ? 1.12 : 1),
      primaryColor: def.primaryColor,
      secondaryColor: isElite ? '#d99b26' : def.secondaryColor,
      weaponColor: def.weaponColor,
      visualKey: def.visualKey,
      projectileSpeed: def.projectileSpeed,
      projectileType: def.projectileType,
      anim: 'walk',
      animTimer: 0,
      walkCycle: Math.random() * 6,
      attackCooldown: 0.35,
      attackWindup: 0,
      attackDidHit: false,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      buffTimer: 0,
      deathTimer: 0,
      squashX: 1,
      squashY: 1,
      inBamboo: false,
      inHill: false,
      inUnity: false,
      isElite,
      isBoss: def.isBoss,
      bossPhase: 1,
      bossSpecialCd: 7.5,
      bossTelegraphTimer: 0,
      bossName: def.isBoss ? def.name : undefined,
      weaponTrailAlpha: 0,
      attackToken: false,
    };
    this.units.push(ent);
    if (def.isBoss) {
      this.bossUid = ent.uid;
      this.bossSpawned = true;
      this.bossWarningTimer = 3.5;
      this.showBanner(`Cảnh báo: ${def.name} xuất hiện!`, 3.5);
      this.trauma = Math.min(1, this.trauma + 0.65);
      soundEngine.playBossRoar();
    }
  }

  public triggerHeroSkill(which: 'active' | 'ultimate'): boolean {
    if (this.phase !== 'playing') return false;
    const hero = this.units.find((u) => u.uid === this.heroUid && u.hp > 0);
    if (!hero) return false;
    const heroDef = HEROES[this.heroId];
    const skillDef = which === 'active' ? heroDef.active : heroDef.ultimate;
    const cd = which === 'active' ? this.heroActiveCd : this.heroUltCd;
    if (cd > 0 || this.rice < skillDef.riceCost) return false;

    this.rice -= skillDef.riceCost;
    if (which === 'active') this.heroActiveCd = this.heroActiveMaxCd;
    else this.heroUltCd = this.heroUltMaxCd;
    this.heroSkillsUsed += 1;

    hero.anim = 'heavyAttack';
    hero.animTimer = 0.6;
    hero.weaponTrailAlpha = 1;
    soundEngine.playSkill(which === 'ultimate');
    this.trauma = Math.min(1, this.trauma + (which === 'ultimate' ? 0.85 : 0.45));
    this.hitstop = which === 'ultimate' ? 0.065 : 0.04;

    if (this.heroId === 'thanh_giong') {
      if (which === 'active') {
        this.showBanner('Thánh Gióng: Dậm Chân Thần Lực!', 2.2);
        this.spawnBurst(hero.x + 70, -10, '#f2be49', 24, 'shockwave');
        this.spawnBurst(hero.x + 70, -25, '#e87f38', 22, 'spark');
        for (const e of this.units) {
          if (e.faction === 'enemy' && e.hp > 0 && Math.abs(e.x - (hero.x + 70)) < 220) {
            this.applyDirectDamage(hero, e, hero.damage * 2.6, 105, true);
            e.stunTimer = Math.max(e.stunTimer, 1.8);
            e.anim = 'stun';
            e.vy = -150;
          }
        }
      } else {
        this.showBanner('ULTIMATE: Thần Uy Xung Thiên!', 2.8);
        this.armyBuffTimer = 8.0;
        for (const a of this.units) {
          if (a.faction === 'player' && a.hp > 0) {
            a.buffTimer = 8.0;
            this.spawnBurst(a.x, -30, '#f2be49', 8, 'gold');
          }
        }
        for (const e of this.units) {
          if (e.faction === 'enemy' && e.hp > 0 && Math.abs(e.x - hero.x) < 380) {
            this.applyDirectDamage(hero, e, hero.damage * 3.8, 120, true);
            e.stunTimer = Math.max(e.stunTimer, 1.2);
          }
        }
      }
    } else if (this.heroId === 'tran_hung_dao') {
      if (which === 'active') {
        this.showBanner('Trần Hưng Đạo: Phục Binh Bạch Đằng!', 2.4);
        const ambushX = clamp(hero.x + 180, PLAYER_BASE_X + 80, ENEMY_BASE_X - 180);
        for (let i = 0; i < 3; i++) {
          const def = UNIT_MAP['tr_halberd'];
          this.units.push({
            uid: this.uidSeq++,
            defId: def.id,
            faction: 'player',
            role: 'melee',
            x: ambushX + (i - 1) * 28,
            y: 0,
            vx: 0,
            vy: 0,
            laneOffset: (i - 1) * 7,
            facing: 1,
            hp: Math.round(def.maxHp * 0.95),
            maxHp: Math.round(def.maxHp * 0.95),
            damage: Math.round(def.damage * 1.1),
            moveSpeed: def.moveSpeed * 1.1,
            range: def.range,
            attackInterval: def.attackInterval,
            armor: def.armor,
            armorPierce: true,
            splashRadius: 20,
            knockback: 26,
            blockChance: 0.15,
            height: def.height,
            width: def.width,
            primaryColor: '#1f4252',
            secondaryColor: '#f2be49',
            weaponColor: def.weaponColor,
            visualKey: def.visualKey,
            anim: 'walk',
            animTimer: 0,
            walkCycle: 0,
            attackCooldown: 0.1,
            attackWindup: 0,
            attackDidHit: false,
            hitFlash: 0,
            stunTimer: 0,
            slowTimer: 0,
            buffTimer: 4,
            deathTimer: 0,
            squashX: 0.85,
            squashY: 1.2,
            inBamboo: false,
            inHill: false,
            inUnity: false,
            weaponTrailAlpha: 0,
            attackToken: false,
          });
          this.spawnBurst(ambushX + (i - 1) * 28, -20, '#48a6b8', 10, 'water');
        }
        for (const e of this.units) {
          if (e.faction === 'enemy' && e.hp > 0 && Math.abs(e.x - ambushX) < 260) {
            e.slowTimer = Math.max(e.slowTimer, 3.5);
          }
        }
      } else {
        this.showBanner('ULTIMATE: Sát Thát Tổng Công!', 2.8);
        this.armyBuffTimer = 9.0;
        for (const a of this.units) {
          if (a.faction === 'player' && a.hp > 0) {
            a.buffTimer = 9.0;
            a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.25));
            this.spawnFloatingText(a.x, -a.height - 10, 'HỒI!', '#53d18d', 0.9);
          }
        }
        for (let i = 0; i < 8; i++) {
          this.spawnProjectile({
            faction: 'player',
            x: PLAYER_BASE_X + 60 + i * 35,
            y: -180 - Math.random() * 60,
            vx: 520,
            vy: 140,
            targetX: hero.x + 280 + i * 48,
            damage: Math.round(hero.damage * 1.45),
            armorPierce: true,
            splashRadius: 36,
            knockback: 22,
            kind: 'bolt',
            color: '#f2be49',
          });
        }
      }
    } else {
      // Quang Trung
      if (which === 'active') {
        this.showBanner('Quang Trung: Hỏa Tiễn Đống Đa!', 2.3);
        for (let i = 0; i < 5; i++) {
          this.spawnProjectile({
            faction: 'player',
            x: hero.x + 15,
            y: -48,
            vx: 460 + i * 35,
            vy: -90 - i * 18,
            targetX: hero.x + 240 + i * 55,
            damage: Math.round(hero.damage * 1.6),
            armorPierce: true,
            splashRadius: 72,
            knockback: 35,
            kind: 'fire_lance',
            color: '#f29f38',
          });
        }
      } else {
        this.showBanner('ULTIMATE: Chiến Công Thần Tốc!', 2.8);
        this.armyBuffTimer = 9.0;
        for (const a of this.units) {
          if (a.faction === 'player' && a.hp > 0) {
            a.buffTimer = 9.0;
            this.spawnBurst(a.x, -26, '#f29f38', 10, 'ember');
          }
        }
      }
    }

    return true;
  }

  public showBanner(msg: string, duration: number) {
    this.bannerMessage = msg;
    this.bannerTimer = duration;
  }

  public step(rawDt: number) {
    const dt = Math.min(rawDt, 0.05);
    // Camera shake decays even during hitstop/pause
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const shakePow = this.trauma * this.trauma;
    this.shakeX = (Math.random() * 2 - 1) * 14 * shakePow;
    this.shakeY = (Math.random() * 2 - 1) * 10 * shakePow;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerMessage = null;
    }

    if (this.playerBaseFlash > 0) this.playerBaseFlash = Math.max(0, this.playerBaseFlash - dt * 4);
    if (this.enemyBaseFlash > 0) this.enemyBaseFlash = Math.max(0, this.enemyBaseFlash - dt * 4);
    if (this.bossWarningTimer > 0) this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);

    if (this.phase === 'paused') return;

    // Handle end-of-match brief beat before firing callback
    if (this.pendingResult) {
      this.endBeatTimer -= dt;
      this.updateParticlesAndTexts(dt);
      if (this.endBeatTimer <= 0 && !this.resultSent) {
        this.resultSent = true;
        this.phase = this.pendingResult;
        soundEngine.stopBgm();
        const won = this.pendingResult === 'victory';
        this.starsEarned = computeStars(won, this.playerBaseHp, this.playerBaseMaxHp, this.time);
        if (won) soundEngine.playVictory();
        else soundEngine.playDefeat();
        this.onFinish?.({
          won,
          stars: this.starsEarned,
          rewardGold: won ? this.stage.rewardGold : Math.round(this.stage.rewardGold * 0.2),
          rewardGems: won ? this.stage.rewardGems : 0,
          rewardShards: won ? this.stage.rewardShards : undefined,
          kills: this.kills,
          unitsSpawned: this.unitsSpawned,
          heroSkillsUsed: this.heroSkillsUsed,
          bossKilled: this.bossKilled,
          clearTime: this.time,
        });
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.updateParticlesAndTexts(dt * 0.35);
      return;
    }

    const simDt = dt * this.speedMultiplier;
    this.time += simDt;

    // Passive rice generation
    this.rice = Math.min(this.riceCap, this.rice + this.passiveRiceRate * simDt);

    // Cooldowns
    for (const key of Object.keys(this.unitCooldowns)) {
      if (this.unitCooldowns[key] > 0) {
        this.unitCooldowns[key] = Math.max(0, this.unitCooldowns[key] - simDt);
      }
    }
    if (this.farmerCooldown > 0) this.farmerCooldown = Math.max(0, this.farmerCooldown - simDt);
    if (this.heroActiveCd > 0) this.heroActiveCd = Math.max(0, this.heroActiveCd - simDt);
    if (this.heroUltCd > 0) this.heroUltCd = Math.max(0, this.heroUltCd - simDt);
    if (this.armyBuffTimer > 0) this.armyBuffTimer = Math.max(0, this.armyBuffTimer - simDt);

    // Hero respawn
    const aliveHero = this.units.find((u) => u.uid === this.heroUid && u.hp > 0);
    if (!aliveHero) {
      if (this.heroRespawn <= 0) {
        this.heroRespawn = 12;
      } else {
        this.heroRespawn -= simDt;
        if (this.heroRespawn <= 0) {
          this.spawnHero();
          this.showBanner(`${HEROES[this.heroId].name} tái xuất trận tiền!`, 2.2);
        }
      }
    } else if (this.heroId === 'thanh_giong') {
      // Passive regeneration for Thánh Gióng
      aliveHero.hp = Math.min(aliveHero.maxHp, aliveHero.hp + 7 * simDt);
    }

    // Bạch Đằng Tide
    const hasStakes = this.stage.terrainZones.some((z) => z.type === 'bach_dang_stakes');
    if (hasStakes) {
      this.tideLevel = computeTideLevel(this.time);
      this.stakeTickAccum += simDt;
      if (this.stakeTickAccum >= 0.85) {
        this.stakeTickAccum = 0;
        if (isTideLow(this.tideLevel)) {
          for (const e of this.units) {
            if (e.faction === 'enemy' && e.hp > 0) {
              const z = getZoneAt(this.stage.terrainZones, e.x);
              if (z && z.type === 'bach_dang_stakes') {
                const stakeDmg = computeStakeDamagePerSec(this.tideLevel, Boolean(e.isBoss));
                e.hp -= stakeDmg;
                e.hitFlash = 0.25;
                e.slowTimer = Math.max(e.slowTimer, 1.0);
                this.spawnFloatingText(e.x, -e.height - 6, `-${stakeDmg} CỌC!`, '#7fd4e6', 0.92);
                this.spawnBurst(e.x, -10, '#85d6e6', 6, 'water');
              }
            }
          }
        }
      }
    }

    // Unity aura evaluation
    const unity = evaluateUnityAura(this.units);
    this.unityActive = unity.active;
    this.unityClasses = unity.classCount;

    // Enemy wave spawner
    while (this.waveCursor < this.spawnQueue.length && this.spawnQueue[this.waveCursor].time <= this.time) {
      const next = this.spawnQueue[this.waveCursor++];
      this.spawnEnemyUnit(next.unitId, next.isElite);
    }

    // Boss spawn check
    if (
      this.stage.bossUnitId &&
      !this.bossSpawned &&
      (this.waveCursor >= Math.max(4, Math.floor(this.spawnQueue.length * 0.45)) || this.enemyBaseHp < this.enemyBaseMaxHp * 0.72)
    ) {
      this.spawnEnemyUnit(this.stage.bossUnitId, false, ENEMY_BASE_X - 90);
    }

    // Player base tower arrow tech
    const towerDmg = getTechTotal(this.save, 'tower_arrow');
    if (towerDmg > 0) {
      this.towerArrowTimer -= simDt;
      if (this.towerArrowTimer <= 0) {
        const intruder = this.units.find(
          (u) => u.faction === 'enemy' && u.hp > 0 && u.x < PLAYER_BASE_X + 430
        );
        if (intruder) {
          this.towerArrowTimer = 1.35;
          this.spawnProjectile({
            faction: 'player',
            x: PLAYER_BASE_X + 20,
            y: -115,
            vx: 560,
            vy: -40,
            targetX: intruder.x,
            damage: towerDmg,
            armorPierce: true,
            splashRadius: 0,
            knockback: 10,
            kind: 'bolt',
            color: '#f2be49',
          });
        }
      }
    }

    // Update all units
    this.updateUnits(simDt);
    this.updateProjectiles(simDt);
    this.updateParticlesAndTexts(simDt);

    // Subtle auto-follow camera early if user hasn't panned
    if (!this.userDraggedCamera && this.time > 1) {
      const frontline = this.units
        .filter((u) => u.faction === 'player' && u.role !== 'farmer' && u.hp > 0)
        .reduce((maxX, u) => Math.max(maxX, u.x), PLAYER_BASE_X + 260);
      const maxCam = Math.max(0, WORLD_WIDTH - this.viewportWorldW);
      const targetCam = clamp(frontline - this.viewportWorldW * 0.42, 0, maxCam);
      this.cameraX += (targetCam - this.cameraX) * Math.min(1, simDt * 1.4);
    }

    // Check Win / Loss conditions
    this.checkOutcome();
  }

  private updateUnits(dt: number) {
    const formMods = getFormationModifiers(this.formation, this.save);
    const unityBonus = 0.14 + getTechTotal(this.save, 'unity_bonus');
    const heroEnt = this.units.find((u) => u.uid === this.heroUid && u.hp > 0);
    const players = this.units.filter((u) => u.faction === 'player' && u.hp > 0);
    const enemies = this.units.filter((u) => u.faction === 'enemy' && u.hp > 0);

    // Attack token pool: cap simultaneous enemy melee attackers for readability
    let activeEnemyAttackers = 0;
    for (const u of enemies) {
      if (u.anim === 'attack' || u.anim === 'heavyAttack') activeEnemyAttackers++;
    }

    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      u.animTimer += dt;
      u.hitFlash = Math.max(0, u.hitFlash - dt * 5.2);
      u.weaponTrailAlpha = Math.max(0, u.weaponTrailAlpha - dt * 4.5);
      u.squashX += (1 - u.squashX) * Math.min(1, dt * 11);
      u.squashY += (1 - u.squashY) * Math.min(1, dt * 11);

      // Vertical physics for knock-up / jumps
      if (u.y < 0 || u.vy < 0) {
        u.y += u.vy * dt;
        u.vy += 520 * dt;
        if (u.y >= 0) {
          u.y = 0;
          u.vy = 0;
          u.squashX = 1.18;
          u.squashY = 0.82;
        }
      }

      // Knockback velocity damping
      if (Math.abs(u.vx) > 2) {
        u.x = clamp(u.x + u.vx * dt, PLAYER_BASE_X - 10, ENEMY_BASE_X + 10);
        u.vx *= Math.pow(0.06, dt);
      } else {
        u.vx = 0;
      }

      // Death transition
      if (u.hp <= 0) {
        if (u.anim !== 'death') {
          u.anim = 'death';
          u.deathTimer = u.isBoss ? 1.2 : 0.45;
          u.vx = u.faction === 'player' ? -65 : 65;
          u.vy = -85;
          this.spawnBurst(u.x, -u.height * 0.5, u.faction === 'enemy' ? '#cbb893' : '#d93b30', u.isBoss ? 32 : 10, 'dust');
          if (u.faction === 'enemy') {
            this.kills += 1;
            // Small rice bounty on kill
            const bounty = u.isBoss ? 120 : u.role === 'special' ? 28 : u.role === 'defense' ? 18 : 11;
            this.rice = Math.min(this.riceCap, this.rice + bounty);
            this.spawnFloatingText(u.x, -u.height - 14, `+${bounty} Lúa`, '#f2be49', u.isBoss ? 1.3 : 0.85);
            if (u.isBoss) {
              this.bossKilled = true;
              this.hitstop = 0.08;
              this.trauma = 0.9;
              this.showBanner(`ĐÃ HẠ GỤC ${u.bossName ?? 'BOSS'}!`, 3.2);
              soundEngine.playSkill(true);
            }
          }
        }
        u.deathTimer -= dt;
        if (u.deathTimer <= 0) {
          this.units.splice(i, 1);
        }
        continue;
      }

      // Terrain checks
      const zone = getZoneAt(this.stage.terrainZones, u.x);
      u.inBamboo = zone?.type === 'bamboo_grove';
      u.inHill = zone?.type === 'hill';
      u.inUnity = u.faction === 'player' && u.role !== 'farmer' && this.unityActive;

      if (u.slowTimer > 0) u.slowTimer -= dt;
      if (u.buffTimer > 0) u.buffTimer -= dt;

      if (u.stunTimer > 0) {
        u.stunTimer -= dt;
        u.anim = 'stun';
        continue;
      }

      // Farmer economic loop
      if (u.role === 'farmer') {
        this.updateFarmer(u, dt);
        continue;
      }

      // Escort cart simply advances safely toward enemy base
      if (u.isEscort) {
        u.anim = 'walk';
        u.x += u.moveSpeed * dt;
        u.walkCycle += u.moveSpeed * dt * 0.08;
        if (u.x >= ENEMY_BASE_X - 75) {
          this.triggerEnd('victory');
        }
        continue;
      }

      const slowMult = u.slowTimer > 0 ? 0.58 : 1;
      const buffMult = u.buffTimer > 0 ? 1.24 : 1;
      const heroSpeedAura =
        u.faction === 'player' && this.heroId === 'quang_trung' && heroEnt ? 1.15 : 1;
      const effectiveSpeed =
        u.moveSpeed *
        slowMult *
        buffMult *
        heroSpeedAura *
        (u.faction === 'player' ? formMods.speedMult : 1);

      const effectiveRange = u.range + (u.inHill && u.role === 'ranged' ? 62 : 0);

      // Boss special telegraphed attack
      if (u.isBoss) {
        this.updateBossSpecial(u, dt, players);
        if (u.bossTelegraphTimer && u.bossTelegraphTimer > 0) continue;
      }

      // Pick target
      const foes = u.faction === 'player' ? enemies : players;
      const target = selectTarget(u, foes);
      const foeBaseX = u.faction === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
      const distToBase = Math.abs(foeBaseX - u.x);
      const distToTarget = target ? Math.abs(target.x - u.x) : Infinity;

      u.attackCooldown = Math.max(0, u.attackCooldown - dt);

      // Attack swing resolution
      if (u.anim === 'attack' || u.anim === 'heavyAttack') {
        const windupDone = u.animTimer >= u.attackWindup;
        if (windupDone && !u.attackDidHit) {
          u.attackDidHit = true;
          u.weaponTrailAlpha = 1;
          this.executeUnitAttack(u, target, foeBaseX, distToBase <= effectiveRange + 36, formMods, unityBonus, heroEnt);
        }
        if (u.animTimer >= u.attackWindup + 0.24) {
          u.anim = 'idle';
          u.animTimer = 0;
          u.attackToken = false;
        }
        continue;
      }

      // Determine whether to engage target, engage base, hold formation, or advance
      const canHitTarget = target && distToTarget <= effectiveRange;
      const canHitBase = distToBase <= effectiveRange + 32;

      if (canHitTarget || canHitBase) {
        u.facing = target ? (target.x >= u.x ? 1 : -1) : u.faction === 'player' ? 1 : -1;
        if (u.attackCooldown <= 0) {
          // Crowd token cap for non-boss enemies
          if (u.faction === 'enemy' && !u.isBoss && u.role === 'melee' && activeEnemyAttackers >= 6) {
            u.anim = 'idle';
            continue;
          }
          if (u.faction === 'enemy' && !u.isBoss && u.role === 'melee') activeEnemyAttackers++;

          u.anim = u.role === 'special' || u.isBoss || u.isHero ? 'heavyAttack' : 'attack';
          u.animTimer = 0;
          u.attackWindup = u.role === 'ranged' ? 0.22 : u.role === 'special' || u.isBoss ? 0.34 : 0.18;
          u.attackDidHit = false;
          u.attackCooldown = u.attackInterval / (u.buffTimer > 0 ? 1.25 : 1);
          u.squashX = 0.88;
          u.squashY = 1.12;
          u.attackToken = true;
        } else {
          u.anim = 'idle';
        }
        continue;
      }

      // Defense formation hold behavior for player units
      if (u.faction === 'player' && this.formation === 'defense' && !u.isHero) {
        const holdX =
          u.role === 'ranged'
            ? PLAYER_BASE_X + formMods.holdForward - 165
            : u.role === 'defense'
            ? PLAYER_BASE_X + formMods.holdForward
            : PLAYER_BASE_X + formMods.holdForward - 55;
        if (Math.abs(u.x - holdX) < 18 && distToTarget > effectiveRange + 150) {
          u.anim = 'idle';
          u.facing = 1;
          continue;
        }
        if (u.x > holdX + 18 && distToTarget > effectiveRange + 150) {
          u.x -= effectiveSpeed * 0.7 * dt;
          u.facing = -1;
          u.walkCycle += effectiveSpeed * 0.7 * dt * 0.085;
          u.anim = 'walk';
          continue;
        }
      }

      // Soft separation steering so squads form natural depth instead of stacking into 1 pixel
      let sepForce = 0;
      const allies = u.faction === 'player' ? players : enemies;
      for (const ally of allies) {
        if (ally.uid === u.uid || ally.role === 'farmer') continue;
        const dx = u.x - ally.x;
        const minGap = (u.width + ally.width) * 0.42;
        if (Math.abs(dx) < minGap && Math.abs(u.laneOffset - ally.laneOffset) < 16) {
          sepForce += dx >= 0 ? 22 : -22;
        }
      }

      const dir = u.faction === 'player' ? 1 : -1;
      u.facing = dir;
      u.x = clamp(u.x + (dir * effectiveSpeed + clamp(sepForce, -38, 38)) * dt, PLAYER_BASE_X + 12, ENEMY_BASE_X - 12);
      u.walkCycle += effectiveSpeed * dt * 0.085;
      u.anim = effectiveSpeed > 102 ? 'run' : 'walk';
    }
  }

  private updateFarmer(u: BattleUnitEntity, dt: number) {
    const paddy = this.stage.terrainZones.find((z) => z.type === 'rice_paddy');
    const fieldX = paddy ? (paddy.xStart + paddy.xEnd) * 0.5 + (u.uid % 5) * 18 - 36 : PLAYER_BASE_X + 240;
    const baseX = PLAYER_BASE_X + 28;
    const rateBonus = getTechTotal(this.save, 'rice_rate');
    const farmerBonus = getTechTotal(this.save, 'farmer_speed');

    if (u.farmerState === 'to_field') {
      u.facing = 1;
      u.anim = 'walk';
      u.x += u.moveSpeed * dt;
      u.walkCycle += u.moveSpeed * dt * 0.09;
      if (u.x >= fieldX) {
        u.farmerState = 'harvest';
        u.farmerTimer = 2.0 / (1 + farmerBonus * 0.5);
        u.anim = 'attack';
      }
    } else if (u.farmerState === 'harvest') {
      u.farmerTimer = (u.farmerTimer ?? 0) - dt;
      u.anim = 'attack';
      if ((u.farmerTimer ?? 0) <= 0) {
        u.farmerCarry = Math.round((24 + this.econLevel * 5) * (1 + rateBonus + farmerBonus * 0.4));
        u.farmerState = 'to_base';
      }
    } else {
      u.facing = -1;
      u.anim = 'walk';
      u.x -= u.moveSpeed * 0.92 * dt;
      u.walkCycle += u.moveSpeed * dt * 0.09;
      if (u.x <= baseX) {
        const amt = u.farmerCarry ?? 22;
        this.rice = Math.min(this.riceCap, this.rice + amt);
        this.spawnFloatingText(baseX, -62, `+${amt} Lúa`, '#f2be49', 0.9);
        u.farmerState = 'to_field';
        u.farmerCarry = 0;
      }
    }
  }

  private updateBossSpecial(boss: BattleUnitEntity, dt: number, players: BattleUnitEntity[]) {
    // Phase shifts
    const ratio = boss.hp / boss.maxHp;
    const nextPhase = ratio < 0.35 ? 3 : ratio < 0.68 ? 2 : 1;
    if (nextPhase > (boss.bossPhase ?? 1)) {
      boss.bossPhase = nextPhase;
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.showBanner(`${boss.bossName} NỔI GIẬN (Giai đoạn ${nextPhase})!`, 2.6);
      soundEngine.playBossRoar();
      this.spawnBurst(boss.x, -60, '#d93b30', 22, 'shockwave');
      if (nextPhase === 3 && boss.defId === 'boss_o_ma_nhi') {
        this.spawnEnemyUnit('en_yuan_lancer', false, ENEMY_BASE_X - 60);
        this.spawnEnemyUnit('en_yuan_archer', false, ENEMY_BASE_X - 40);
      }
    }

    if (boss.bossTelegraphTimer && boss.bossTelegraphTimer > 0) {
      boss.bossTelegraphTimer -= dt;
      boss.anim = 'heavyAttack';
      if (boss.bossTelegraphTimer <= 0) {
        // Release telegraphed boss attack
        this.trauma = Math.min(1, this.trauma + 0.5);
        this.hitstop = 0.045;
        if (boss.bossTelegraphType === 'volley') {
          for (let i = 0; i < 4; i++) {
            this.spawnProjectile({
              faction: 'enemy',
              x: boss.x - 20,
              y: -90,
              vx: -430 - i * 40,
              vy: -60 - i * 20,
              targetX: boss.x - 240 - i * 60,
              damage: Math.round(boss.damage * 0.72),
              armorPierce: true,
              splashRadius: 48,
              knockback: 28,
              kind: 'fire_lance',
              color: '#e0573d',
            });
          }
          soundEngine.playShoot('fire_lance');
        } else {
          this.spawnBurst(boss.x - 65, -18, '#e85b3f', 24, 'shockwave');
          soundEngine.playHit(true, true);
          for (const p of players) {
            if (Math.abs(p.x - (boss.x - 60)) < 190) {
              this.applyDirectDamage(boss, p, Math.round(boss.damage * 1.45), 90, true);
              p.vy = -125;
              p.stunTimer = Math.max(p.stunTimer, 0.8);
            }
          }
        }
      }
      return;
    }

    boss.bossSpecialCd = (boss.bossSpecialCd ?? 7) - dt;
    if (boss.bossSpecialCd <= 0 && players.some((p) => Math.abs(p.x - boss.x) < 360)) {
      boss.bossSpecialCd = boss.bossPhase === 3 ? 6.2 : 8.5;
      boss.bossTelegraphType = boss.defId === 'boss_ma_vien' && Math.random() < 0.5 ? 'volley' : 'slam';
      boss.bossTelegraphTimer = 0.95;
      soundEngine.playBossRoar();
    }
  }

  private executeUnitAttack(
    u: BattleUnitEntity,
    target: BattleUnitEntity | null,
    foeBaseX: number,
    hitBase: boolean,
    formMods: ReturnType<typeof getFormationModifiers>,
    unityBonus: number,
    heroEnt: BattleUnitEntity | undefined
  ) {
    // Ranged projectile fire
    if (u.projectileSpeed && u.projectileType) {
      soundEngine.playShoot(u.projectileType);
      const tx = target ? target.x : foeBaseX;
      const dist = Math.max(40, Math.abs(tx - u.x));
      const speed = u.projectileSpeed;
      const flight = dist / speed;
      const vy = u.projectileType === 'fire_lance' ? -130 : -Math.min(130, flight * 180);
      this.spawnProjectile({
        faction: u.faction,
        x: u.x + u.facing * 18,
        y: -u.height * 0.65,
        vx: u.facing * speed,
        vy,
        targetX: tx,
        damage: u.damage,
        armorPierce: u.armorPierce,
        splashRadius: u.splashRadius,
        knockback: u.knockback,
        kind: u.projectileType,
        color: u.projectileType === 'fire_lance' ? '#f29f38' : u.faction === 'player' ? this.trailColor : '#c7c2d6',
      });
      // Slight recoil squash
      u.squashX = 0.9;
      u.squashY = 1.06;
      return;
    }

    // Melee / Elephant / Hero splash strike
    const foes = this.units.filter((f) => f.faction !== u.faction && f.hp > 0);
    if (u.splashRadius > 0) {
      let landed = false;
      for (const f of foes) {
        if (Math.abs(f.x - (u.x + u.facing * 26)) <= u.range + u.splashRadius * 0.55) {
          this.applyCombatHit(u, f, formMods, unityBonus, heroEnt);
          landed = true;
        }
      }
      if (landed) {
        if (u.role === 'special' || u.isBoss || u.isHero) {
          this.spawnBurst(u.x + u.facing * 44, -12, '#e6b850', 10, 'shockwave');
          this.hitstop = Math.max(this.hitstop, 0.032);
          this.trauma = Math.min(1, this.trauma + 0.24);
        }
        soundEngine.playHit(u.role === 'special' || u.isBoss || u.isHero, false);
      }
      if (hitBase) {
        this.damageBase(u.faction === 'player' ? 'enemy' : 'player', u.damage, u.x + u.facing * 20);
      }
    } else if (target && Math.abs(target.x - u.x) <= u.range + 22) {
      this.applyCombatHit(u, target, formMods, unityBonus, heroEnt);
    } else if (hitBase) {
      this.damageBase(u.faction === 'player' ? 'enemy' : 'player', u.damage, u.x + u.facing * 20);
    }
  }

  private applyCombatHit(
    attacker: BattleUnitEntity,
    defender: BattleUnitEntity,
    formMods: ReturnType<typeof getFormationModifiers>,
    unityBonus: number,
    heroEnt: BattleUnitEntity | undefined
  ) {
    const critChance =
      (attacker.faction === 'player' ? formMods.critBonus : 0.04) +
      (attacker.faction === 'player' && this.heroId === 'quang_trung' && heroEnt ? 0.1 : 0);
    const isCrit = Math.random() < critChance;

    const tranAura =
      defender.faction === 'player' &&
      this.heroId === 'tran_hung_dao' &&
      heroEnt &&
      Math.abs(heroEnt.x - defender.x) < 260;

    const res = computeDamage({
      rawDamage: attacker.damage,
      attackerRole: attacker.role,
      defenderRole: defender.role,
      defenderArmor: defender.armor + (tranAura ? 0.12 : 0),
      armorPierce: attacker.armorPierce,
      formationAtkMult: attacker.faction === 'player' ? formMods.atkMult : 1,
      defenderFormationDefMult:
        defender.faction === 'player' ? formMods.defMult * (tranAura ? 1.15 : 1) : 1,
      inUnity: attacker.inUnity,
      unityBonus,
      defenderInBamboo: defender.inBamboo,
      attackerInHill: attacker.inHill,
      attackerInBambooAmbush: attacker.inBamboo,
      isCrit,
      buffActive: attacker.buffTimer > 0,
      defenderBlockChance: defender.blockChance,
      blockRoll: Math.random(),
    });

    defender.hp -= res.damage;
    defender.hitFlash = res.blocked ? 0.45 : 1;
    defender.squashX = 1.16;
    defender.squashY = 0.85;

    const kbAura =
      attacker.faction === 'player' && this.heroId === 'thanh_giong' && heroEnt ? 1.25 : 1;
    const kbResist = defender.isBoss ? 0.2 : defender.role === 'special' ? 0.4 : 1;
    const push = attacker.knockback * kbAura * kbResist * (res.blocked ? 0.4 : 1);
    defender.vx += attacker.facing * push * 2.4;

    if (res.blocked) {
      defender.anim = defender.anim === 'attack' ? defender.anim : 'block';
      this.spawnFloatingText(defender.x, -defender.height - 6, 'ĐỠ ĐÒN!', '#9ac2d9', 0.85);
      this.spawnBurst(defender.x, -defender.height * 0.5, '#cbd8e6', 5, 'spark');
      soundEngine.playBlock();
    } else {
      const color = res.crit ? '#ffd452' : defender.faction === 'enemy' ? '#fcf0d2' : '#ff7b6b';
      const label = res.crit ? `${res.damage}!` : `${res.damage}`;
      this.spawnFloatingText(defender.x, -defender.height - 6, label, color, res.crit ? 1.22 : 0.92);
      this.spawnBurst(defender.x, -defender.height * 0.55, res.crit ? '#ffd452' : '#fff0c4', res.crit ? 12 : 6, 'spark');
      if (res.crit) {
        this.hitstop = Math.max(this.hitstop, 0.03);
        this.trauma = Math.min(1, this.trauma + 0.16);
      }
      soundEngine.playHit(attacker.role === 'special' || attacker.isHero, res.crit);
    }
  }

  private applyDirectDamage(
    attacker: BattleUnitEntity,
    defender: BattleUnitEntity,
    rawDmg: number,
    knockback: number,
    armorPierce: boolean
  ) {
    const mult = armorPierce ? 1 : 1 - defender.armor;
    const dmg = Math.max(1, Math.round(rawDmg * mult));
    defender.hp -= dmg;
    defender.hitFlash = 1;
    defender.vx += (defender.x >= attacker.x ? 1 : -1) * knockback * (defender.isBoss ? 0.35 : 2.1);
    this.spawnFloatingText(defender.x, -defender.height - 10, `${dmg}!`, '#ffd452', 1.18);
    this.spawnBurst(defender.x, -defender.height * 0.5, '#f2be49', 9, 'spark');
  }

  private damageBase(which: 'player' | 'enemy', dmg: number, hitX: number) {
    const amount = Math.max(1, Math.round(dmg));
    if (which === 'enemy') {
      this.enemyBaseHp = Math.max(0, this.enemyBaseHp - amount);
      this.enemyBaseFlash = 1;
      this.spawnFloatingText(ENEMY_BASE_X - 20, -110, `-${amount}`, '#ffd452', 1.05);
    } else {
      this.playerBaseHp = Math.max(0, this.playerBaseHp - amount);
      this.playerBaseFlash = 1;
      this.trauma = Math.min(1, this.trauma + 0.2);
      this.spawnFloatingText(PLAYER_BASE_X + 20, -110, `-${amount}`, '#ff6b5b', 1.05);
    }
    this.spawnBurst(hitX, -42, '#d9b584', 8, 'dust');
    soundEngine.playHit(true, false);
  }

  private updateProjectiles(dt: number) {
    const formMods = getFormationModifiers(this.formation, this.save);
    const unityBonus = 0.14 + getTechTotal(this.save, 'unity_bonus');

    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'fire_lance' ? 320 : 380) * dt;

      if (p.kind === 'fire_lance' && Math.random() < 0.65) {
        this.spawnSingleParticle(p.x, p.y, -p.vx * 0.1, -15, '#f29f38', 4, 0.25, 'ember', 0);
      }

      // Ground or expiry
      if (p.y >= -6 || p.life >= p.maxLife || p.x < PLAYER_BASE_X - 40 || p.x > ENEMY_BASE_X + 40) {
        if (p.splashRadius > 0) {
          this.spawnBurst(p.x, -12, p.color, 14, p.kind === 'fire_lance' ? 'ember' : 'dust');
          for (const u of this.units) {
            if (u.faction !== p.faction && u.hp > 0 && Math.abs(u.x - p.x) <= p.splashRadius) {
              this.applyProjectileHit(p, u, formMods, unityBonus);
            }
          }
        }
        p.active = false;
        continue;
      }

      // Hit enemy base / player base
      if (p.faction === 'player' && p.x >= ENEMY_BASE_X - 24) {
        this.damageBase('enemy', p.damage, ENEMY_BASE_X - 20);
        p.active = false;
        continue;
      }
      if (p.faction === 'enemy' && p.x <= PLAYER_BASE_X + 24) {
        this.damageBase('player', p.damage, PLAYER_BASE_X + 20);
        p.active = false;
        continue;
      }

      // Hit units
      for (const u of this.units) {
        if (u.faction === p.faction || u.hp <= 0 || p.hitUids.includes(u.uid)) continue;
        if (Math.abs(u.x - p.x) <= u.width * 0.62 && p.y >= -u.height - 10) {
          if (p.splashRadius > 0) {
            this.spawnBurst(p.x, -20, '#f29f38', 16, 'ember');
            for (const splashTarget of this.units) {
              if (splashTarget.faction !== p.faction && splashTarget.hp > 0 && Math.abs(splashTarget.x - p.x) <= p.splashRadius) {
                this.applyProjectileHit(p, splashTarget, formMods, unityBonus);
              }
            }
          } else {
            this.applyProjectileHit(p, u, formMods, unityBonus);
          }
          p.active = false;
          break;
        }
      }
    }
  }

  private applyProjectileHit(
    p: ProjectileEntity,
    defender: BattleUnitEntity,
    formMods: ReturnType<typeof getFormationModifiers>,
    unityBonus: number
  ) {
    p.hitUids.push(defender.uid);
    const res = computeDamage({
      rawDamage: p.damage,
      attackerRole: p.kind === 'fire_lance' ? 'special' : 'ranged',
      defenderRole: defender.role,
      defenderArmor: defender.armor,
      armorPierce: p.armorPierce,
      formationAtkMult: p.faction === 'player' ? formMods.atkMult : 1,
      defenderFormationDefMult: defender.faction === 'player' ? formMods.defMult : 1,
      inUnity: p.faction === 'player' && this.unityActive,
      unityBonus,
      defenderInBamboo: defender.inBamboo,
      attackerInHill: false,
      attackerInBambooAmbush: false,
      isCrit: Math.random() < (p.faction === 'player' ? formMods.critBonus * 0.6 : 0.03),
      buffActive: p.faction === 'player' && this.armyBuffTimer > 0,
      defenderBlockChance: defender.role === 'defense' ? Math.max(0.55, defender.blockChance) : defender.blockChance,
      blockRoll: Math.random(),
    });
    defender.hp -= res.damage;
    defender.hitFlash = 0.85;
    defender.vx += (p.vx >= 0 ? 1 : -1) * p.knockback * (defender.isBoss ? 0.1 : 1);
    this.spawnFloatingText(
      defender.x,
      -defender.height - 8,
      res.blocked ? `Đỡ ${res.damage}` : `${res.damage}`,
      res.blocked ? '#9ac2d9' : res.crit ? '#ffd452' : '#fcf0d2',
      res.crit ? 1.12 : 0.84
    );
    this.spawnBurst(defender.x, -defender.height * 0.55, p.color, 5, 'spark');
  }

  private checkOutcome() {
    if (this.pendingResult) return;

    // Defeat: Player base destroyed OR escort cart destroyed
    if (this.playerBaseHp <= 0) {
      this.triggerEnd('defeat');
      return;
    }
    if (this.stage.missionType === 'escort' && this.escortUid !== null) {
      const cart = this.units.find((u) => u.uid === this.escortUid && u.hp > 0);
      if (!cart) {
        this.triggerEnd('defeat');
        return;
      }
    }

    // Victory conditions
    if (this.enemyBaseHp <= 0) {
      if (this.stage.bossUnitId && !this.bossKilled) {
        // Must kill boss if spawned
        if (!this.bossSpawned) {
          this.spawnEnemyUnit(this.stage.bossUnitId, false, ENEMY_BASE_X - 80);
          return;
        }
        return;
      }
      this.triggerEnd('victory');
      return;
    }

    if ((this.stage.missionType === 'survival' || this.stage.missionType === 'escort') && this.stage.survivalTime) {
      if (this.time >= this.stage.survivalTime) {
        this.triggerEnd('victory');
        return;
      }
    }

    if (this.stage.missionType === 'defense') {
      const anyEnemyAlive = this.units.some((u) => u.faction === 'enemy' && u.hp > 0);
      if (this.waveCursor >= this.spawnQueue.length && !anyEnemyAlive) {
        this.triggerEnd('victory');
      }
    }
  }

  private triggerEnd(outcome: 'victory' | 'defeat') {
    this.pendingResult = outcome;
    this.endBeatTimer = 0.55;
    this.showBanner(outcome === 'victory' ? 'ĐẠI THẮNG!' : 'THẤT THỦ!', 2.5);
    if (outcome === 'victory') {
      for (const u of this.units) {
        if (u.faction === 'player' && u.hp > 0) u.anim = 'victory';
      }
    }
  }

  private spawnProjectile(opts: Omit<ProjectileEntity, 'active' | 'life' | 'maxLife' | 'hitUids'>) {
    const p = this.projectiles[this.projPoolIdx];
    this.projPoolIdx = (this.projPoolIdx + 1) % MAX_PROJECTILES;
    p.active = true;
    p.faction = opts.faction;
    p.x = opts.x;
    p.y = opts.y;
    p.vx = opts.vx;
    p.vy = opts.vy;
    p.targetX = opts.targetX;
    p.damage = opts.damage;
    p.armorPierce = opts.armorPierce;
    p.splashRadius = opts.splashRadius;
    p.knockback = opts.knockback;
    p.kind = opts.kind;
    p.color = opts.color;
    p.life = 0;
    p.maxLife = 2.6;
    p.hitUids.length = 0;
  }

  private spawnBurst(x: number, y: number, color: string, count: number, kind: ParticleEntity['kind']) {
    const qualityMult =
      this.save.settings.effectQuality === 'low'
        ? 0.4
        : this.save.settings.effectQuality === 'medium'
        ? 0.7
        : 1;
    const total = Math.max(1, Math.round(count * qualityMult));
    for (let i = 0; i < total; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = kind === 'shockwave' ? 0 : 40 + Math.random() * 140;
      this.spawnSingleParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - (kind === 'dust' ? 40 : 60),
        color,
        kind === 'shockwave' ? 18 : 3 + Math.random() * 4.5,
        kind === 'shockwave' ? 0.36 : 0.35 + Math.random() * 0.35,
        kind,
        kind === 'dust' || kind === 'ember' ? -30 : 280
      );
    }
  }

  private spawnSingleParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    size: number,
    maxLife: number,
    kind: ParticleEntity['kind'],
    gravity: number
  ) {
    const pt = this.particles[this.partPoolIdx];
    this.partPoolIdx = (this.partPoolIdx + 1) % MAX_PARTICLES;
    pt.active = true;
    pt.x = x;
    pt.y = y;
    pt.vx = vx;
    pt.vy = vy;
    pt.size = size;
    pt.color = color;
    pt.alpha = 1;
    pt.life = 0;
    pt.maxLife = maxLife;
    pt.gravity = gravity;
    pt.kind = kind;
    pt.rotation = Math.random() * Math.PI * 2;
    pt.vRot = (Math.random() - 0.5) * 8;
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1) {
    const ft = this.floatingTexts[this.textPoolIdx];
    this.textPoolIdx = (this.textPoolIdx + 1) % MAX_FLOATING_TEXTS;
    ft.active = true;
    ft.x = x + (Math.random() - 0.5) * 18;
    ft.y = y;
    ft.vy = -48;
    ft.text = text;
    ft.color = color;
    ft.scale = scale;
    ft.life = 0;
    ft.maxLife = 0.85;
  }

  private updateParticlesAndTexts(dt: number) {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.rotation += pt.vRot * dt;
      pt.alpha = 1 - pt.life / pt.maxLife;
      if (pt.kind === 'shockwave') {
        pt.size += 280 * dt;
      }
    }

    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
    }
  }

  public getHudSnapshot(): HudSnapshot {
    const hero = this.units.find((u) => u.uid === this.heroUid && u.hp > 0);
    const boss = this.units.find((u) => u.isBoss && u.hp > 0);
    const escort = this.units.find((u) => u.uid === this.escortUid && u.hp > 0);
    const farmerCount = this.units.filter((u) => u.faction === 'player' && u.role === 'farmer' && u.hp > 0).length;
    const maxCam = Math.max(0, WORLD_WIDTH - this.viewportWorldW);

    return {
      phase: this.phase,
      stageId: this.stage.id,
      stageName: this.stage.name,
      era: this.stage.era,
      missionType: this.stage.missionType,
      missionLabel: this.stage.missionLabel,
      time: this.time,
      survivalRemaining: this.stage.survivalTime ? Math.max(0, this.stage.survivalTime - this.time) : 0,
      rice: Math.floor(this.rice),
      riceCap: this.riceCap,
      riceRate: Math.round(this.passiveRiceRate + farmerCount * 8),
      econLevel: this.econLevel,
      econUpgradeCost: computeEconUpgradeCost(this.econLevel),
      farmerCount,
      maxFarmers: 5,
      playerBaseHp: Math.round(this.playerBaseHp),
      playerBaseMaxHp: this.playerBaseMaxHp,
      enemyBaseHp: Math.round(this.enemyBaseHp),
      enemyBaseMaxHp: this.enemyBaseMaxHp,
      formation: this.formation,
      unityActive: this.unityActive,
      unityClasses: this.unityClasses,
      unitCooldowns: { ...this.unitCooldowns },
      farmerCooldown: this.farmerCooldown,
      heroHp: hero ? Math.round(hero.hp) : 0,
      heroMaxHp: hero ? hero.maxHp : HEROES[this.heroId].maxHp,
      heroAlive: Boolean(hero),
      heroRespawn: Math.max(0, this.heroRespawn),
      heroActiveCd: this.heroActiveCd,
      heroActiveMaxCd: this.heroActiveMaxCd,
      heroUltCd: this.heroUltCd,
      heroUltMaxCd: this.heroUltMaxCd,
      heroId: this.heroId,
      tideLevel: this.tideLevel,
      tideText: isTideLow(this.tideLevel) ? 'NƯỚC RÒNG · CỌC SÁT THƯƠNG!' : 'NƯỚC LỚN',
      bossName: boss ? boss.bossName ?? 'BOSS' : null,
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      bossPhase: boss ? boss.bossPhase ?? 1 : 1,
      escortHp: escort ? Math.max(0, Math.round(escort.hp)) : 0,
      escortMaxHp: escort ? escort.maxHp : 0,
      kills: this.kills,
      unitsSpawned: this.unitsSpawned,
      heroSkillsUsed: this.heroSkillsUsed,
      waveProgress: this.spawnQueue.length > 0 ? this.waveCursor / this.spawnQueue.length : 1,
      bannerMessage: this.bannerMessage,
      starsEarned: this.starsEarned,
      rewardGold: this.stage.rewardGold,
      rewardGems: this.stage.rewardGems,
      speedMultiplier: this.speedMultiplier,
      cameraX: this.cameraX,
      maxCameraX: maxCam,
      isBossIncoming: this.bossWarningTimer > 0,
    };
  }
}
