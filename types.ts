export type EraId = 'hung_vuong' | 'hai_ba_trung' | 'tran';

export type UnitRole = 'farmer' | 'melee' | 'ranged' | 'defense' | 'special' | 'hero' | 'boss';

export type Faction = 'player' | 'enemy';

export type AnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'heavyAttack'
  | 'block'
  | 'hit'
  | 'knockback'
  | 'stun'
  | 'death'
  | 'victory';

export type FormationId = 'vanguard' | 'defense' | 'flank' | 'all_out';

export type MissionType =
  | 'assault'
  | 'defense'
  | 'survival'
  | 'escort'
  | 'limited_resource'
  | 'boss';

export type TerrainFeature =
  | 'bamboo_grove'
  | 'rice_paddy'
  | 'hill'
  | 'bach_dang_stakes'
  | 'citadel_rampart';

export type HeroId = 'thanh_giong' | 'tran_hung_dao' | 'quang_trung';

export type SkinId = 'default' | 'dong_son_gold' | 'blood_jade';

export type TechBranch = 'military' | 'economy' | 'defense' | 'tactics';

export type EffectQuality = 'high' | 'medium' | 'low';

export type AppScreen =
  | 'title'
  | 'campaign'
  | 'prepare'
  | 'battle'
  | 'barracks'
  | 'tech'
  | 'missions'
  | 'settings';

export type BattlePhase = 'playing' | 'paused' | 'victory' | 'defeat';

export interface EraConfig {
  id: EraId;
  order: number;
  name: string;
  period: string;
  description: string;
  bgImage: string;
  skyTint: string;
  groundColor: string;
  groundLineColor: string;
  accentColor: string;
  baseNamePlayer: string;
  baseNameEnemy: string;
  musicScale: number[];
  ambientType: 'village' | 'citadel' | 'river';
}

export interface UnitDefinition {
  id: string;
  era: EraId;
  name: string;
  shortName: string;
  role: UnitRole;
  cost: number;
  cooldown: number; // seconds
  maxHp: number;
  damage: number;
  moveSpeed: number; // world px/s
  range: number; // world px
  attackInterval: number; // seconds
  armor: number; // flat damage reduction 0..0.5
  armorPierce: boolean;
  splashRadius: number;
  knockback: number;
  blockChance: number;
  description: string;
  strengths: string;
  weaknesses: string;
  visualKey: string;
  height: number;
  width: number;
  primaryColor: string;
  secondaryColor: string;
  weaponColor: string;
  projectileSpeed?: number;
  projectileType?: 'arrow' | 'bolt' | 'fire_lance' | 'rock' | 'wave';
  isBoss?: boolean;
  bossPhases?: number;
}

export interface HeroSkillDef {
  id: 'active' | 'ultimate';
  name: string;
  key: 'Q' | 'E';
  cooldown: number;
  riceCost: number;
  description: string;
}

export interface HeroDefinition {
  id: HeroId;
  name: string;
  title: string;
  era: EraId;
  portrait: string;
  unlockCostGold: number;
  unlockCostGems: number;
  shardRequired: number;
  unlockedByDefault: boolean;
  maxHp: number;
  damage: number;
  moveSpeed: number;
  range: number;
  attackInterval: number;
  armor: number;
  passiveName: string;
  passiveDescription: string;
  active: HeroSkillDef;
  ultimate: HeroSkillDef;
  primaryColor: string;
  accentColor: string;
}

export interface WaveEntry {
  time: number; // seconds after battle start
  unitId: string;
  count: number;
  spacing: number; // seconds between spawns
  isElite?: boolean;
}

export interface TerrainZone {
  type: TerrainFeature;
  xStart: number; // world px (0..1800)
  xEnd: number;
  label: string;
}

export interface StageDefinition {
  id: number; // 1..15
  era: EraId;
  indexInEra: number; // 1..5
  name: string;
  missionType: MissionType;
  missionLabel: string;
  objectiveText: string;
  difficulty: number; // 1..5
  playerBaseHp: number;
  enemyBaseHp: number;
  startRice: number;
  riceCap: number;
  passiveRiceRate: number;
  survivalTime?: number; // for survival/escort
  bossUnitId?: string;
  rewardGold: number;
  rewardGems: number;
  rewardShards?: { heroId: HeroId; amount: number };
  terrainZones: TerrainZone[];
  waves: WaveEntry[];
  weather: 'clear' | 'dusk' | 'storm' | 'mist';
  tip: string;
}

export interface TechNode {
  id: string;
  branch: TechBranch;
  tier: 1 | 2 | 3;
  name: string;
  description: string;
  maxLevel: number;
  baseCostGold: number;
  costPerLevel: number;
  requires?: string;
  effectKey:
    | 'melee_dmg'
    | 'ranged_dmg'
    | 'special_dmg'
    | 'rice_rate'
    | 'rice_cap'
    | 'farmer_speed'
    | 'base_hp'
    | 'shield_armor'
    | 'tower_arrow'
    | 'formation_bonus'
    | 'hero_cd'
    | 'unity_bonus';
  valuePerLevel: number;
}

export interface SkinDefinition {
  id: SkinId;
  name: string;
  description: string;
  costGems: number;
  primaryTint: string;
  accentTint: string;
  trailColor: string;
}

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardGold: number;
  rewardGems: number;
  metric: 'kills' | 'wins' | 'units_spawned' | 'hero_skills' | 'boss_kills';
  isDaily: boolean;
}

export interface SettingsData {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  sfxVolume: number;
  bgmVolume: number;
  fpsCap: 30 | 60;
  effectQuality: EffectQuality;
  vibration: boolean;
  tutorialSeen: boolean;
}

export interface SaveData {
  version: number;
  gold: number;
  gems: number;
  highestStageUnlocked: number;
  stageStars: Record<number, number>;
  selectedStage: number;
  selectedEra: EraId;
  selectedHero: HeroId;
  unlockedHeroes: HeroId[];
  heroLevels: Record<HeroId, number>;
  heroShards: Record<HeroId, number>;
  unitLevels: Record<string, number>;
  techLevels: Record<string, number>;
  unlockedSkins: SkinId[];
  selectedSkin: SkinId;
  totalKills: number;
  totalWins: number;
  totalUnitsSpawned: number;
  totalHeroSkills: number;
  bossKills: number;
  lastDailyDate: string;
  dailyProgress: Record<string, number>;
  dailyClaimed: Record<string, boolean>;
  achievementClaimed: Record<string, boolean>;
  loginStreak: number;
  lastLoginDate: string;
  loginClaimedToday: boolean;
  settings: SettingsData;
}

export interface BattleUnitEntity {
  uid: number;
  defId: string;
  faction: Faction;
  role: UnitRole;
  x: number;
  y: number; // ground offset (0 = ground, negative = airborne/knockup)
  vx: number;
  vy: number;
  laneOffset: number; // subtle depth separation -10..10
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  damage: number;
  moveSpeed: number;
  range: number;
  attackInterval: number;
  armor: number;
  armorPierce: boolean;
  splashRadius: number;
  knockback: number;
  blockChance: number;
  height: number;
  width: number;
  primaryColor: string;
  secondaryColor: string;
  weaponColor: string;
  visualKey: string;
  projectileSpeed?: number;
  projectileType?: 'arrow' | 'bolt' | 'fire_lance' | 'rock' | 'wave';
  // Animation state
  anim: AnimState;
  animTimer: number;
  walkCycle: number;
  attackCooldown: number;
  attackWindup: number;
  attackDidHit: boolean;
  hitFlash: number;
  stunTimer: number;
  slowTimer: number;
  buffTimer: number;
  deathTimer: number;
  squashX: number;
  squashY: number;
  inBamboo: boolean;
  inHill: boolean;
  inUnity: boolean;
  // Farmer state
  farmerState?: 'to_field' | 'harvest' | 'to_base';
  farmerCarry?: number;
  farmerTimer?: number;
  // Boss state
  isBoss?: boolean;
  bossPhase?: number;
  bossSpecialCd?: number;
  bossTelegraphTimer?: number;
  bossTelegraphType?: 'slam' | 'charge' | 'volley';
  bossName?: string;
  // Hero state
  isHero?: boolean;
  heroId?: HeroId;
  // Escort state
  isEscort?: boolean;
  // Elite
  isElite?: boolean;
  // Trail state
  weaponTrailAlpha: number;
  attackToken: boolean;
}

export interface ProjectileEntity {
  active: boolean;
  faction: Faction;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  damage: number;
  armorPierce: boolean;
  splashRadius: number;
  knockback: number;
  kind: 'arrow' | 'bolt' | 'fire_lance' | 'rock' | 'wave';
  color: string;
  life: number;
  maxLife: number;
  hitUids: number[];
}

export interface ParticleEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'dust' | 'blood_ink' | 'gold' | 'leaf' | 'slash' | 'shockwave' | 'ember' | 'water';
  rotation: number;
  vRot: number;
}

export interface FloatingTextEntity {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface HudSnapshot {
  phase: BattlePhase;
  stageId: number;
  stageName: string;
  era: EraId;
  missionType: MissionType;
  missionLabel: string;
  time: number;
  survivalRemaining: number;
  rice: number;
  riceCap: number;
  riceRate: number;
  econLevel: number;
  econUpgradeCost: number;
  farmerCount: number;
  maxFarmers: number;
  playerBaseHp: number;
  playerBaseMaxHp: number;
  enemyBaseHp: number;
  enemyBaseMaxHp: number;
  formation: FormationId;
  unityActive: boolean;
  unityClasses: number;
  unitCooldowns: Record<string, number>;
  farmerCooldown: number;
  heroHp: number;
  heroMaxHp: number;
  heroAlive: boolean;
  heroRespawn: number;
  heroActiveCd: number;
  heroActiveMaxCd: number;
  heroUltCd: number;
  heroUltMaxCd: number;
  heroId: HeroId;
  tideLevel: number; // 0 (low tide - stakes active!) .. 1 (high tide)
  tideText: string;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  escortHp: number;
  escortMaxHp: number;
  kills: number;
  unitsSpawned: number;
  heroSkillsUsed: number;
  waveProgress: number; // 0..1
  bannerMessage: string | null;
  starsEarned: number;
  rewardGold: number;
  rewardGems: number;
  speedMultiplier: 1 | 2;
  cameraX: number;
  maxCameraX: number;
  isBossIncoming: boolean;
}
