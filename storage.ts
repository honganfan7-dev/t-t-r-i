import { PLAYER_UNITS, TECH_TREE } from './data';
import { SaveData } from './types';

const SAVE_KEY = 'dai_viet_chien_ky_save_v1';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function createDefaultSave(): SaveData {
  const unitLevels: Record<string, number> = {};
  for (const u of PLAYER_UNITS) {
    unitLevels[u.id] = 1;
  }
  const techLevels: Record<string, number> = {};
  for (const t of TECH_TREE) {
    techLevels[t.id] = 0;
  }

  return {
    version: 1,
    gold: 260,
    gems: 25,
    highestStageUnlocked: 1,
    stageStars: {},
    selectedStage: 1,
    selectedEra: 'hung_vuong',
    selectedHero: 'thanh_giong',
    unlockedHeroes: ['thanh_giong'],
    heroLevels: {
      thanh_giong: 1,
      tran_hung_dao: 1,
      quang_trung: 1,
    },
    heroShards: {
      thanh_giong: 0,
      tran_hung_dao: 6,
      quang_trung: 4,
    },
    unitLevels,
    techLevels,
    unlockedSkins: ['default'],
    selectedSkin: 'default',
    totalKills: 0,
    totalWins: 0,
    totalUnitsSpawned: 0,
    totalHeroSkills: 0,
    bossKills: 0,
    lastDailyDate: todayIso(),
    dailyProgress: {},
    dailyClaimed: {},
    achievementClaimed: {},
    loginStreak: 1,
    lastLoginDate: todayIso(),
    loginClaimedToday: false,
    settings: {
      sfxEnabled: true,
      bgmEnabled: true,
      sfxVolume: 0.75,
      bgmVolume: 0.45,
      fpsCap: 60,
      effectQuality: 'high',
      vibration: true,
      tutorialSeen: false,
    },
  };
}

export function loadSave(): SaveData {
  const fallback = createDefaultSave();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged: SaveData = {
      ...fallback,
      ...parsed,
      stageStars: { ...fallback.stageStars, ...(parsed.stageStars ?? {}) },
      heroLevels: { ...fallback.heroLevels, ...(parsed.heroLevels ?? {}) },
      heroShards: { ...fallback.heroShards, ...(parsed.heroShards ?? {}) },
      unitLevels: { ...fallback.unitLevels, ...(parsed.unitLevels ?? {}) },
      techLevels: { ...fallback.techLevels, ...(parsed.techLevels ?? {}) },
      dailyProgress: { ...fallback.dailyProgress, ...(parsed.dailyProgress ?? {}) },
      dailyClaimed: { ...fallback.dailyClaimed, ...(parsed.dailyClaimed ?? {}) },
      achievementClaimed: { ...fallback.achievementClaimed, ...(parsed.achievementClaimed ?? {}) },
      settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
    };

    const today = todayIso();
    if (merged.lastDailyDate !== today) {
      merged.lastDailyDate = today;
      merged.dailyProgress = {};
      merged.dailyClaimed = {};
    }
    if (merged.lastLoginDate !== today) {
      merged.lastLoginDate = today;
      merged.loginStreak = ((merged.loginStreak || 0) % 7) + 1;
      merged.loginClaimedToday = false;
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function persistSave(data: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors on restricted WebViews
  }
}

export function clearSave(): SaveData {
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}
