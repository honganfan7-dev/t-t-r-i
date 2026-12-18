import { useEffect, useState } from 'react';
import { TitleScreen } from './components/TitleScreen';
import { CampaignMap } from './components/CampaignMap';
import { BattlePrepareModal } from './components/BattlePrepareModal';
import { BattleView } from './components/BattleView';
import {
  BarracksView,
  MissionsView,
  SettingsView,
  TechTreeView,
} from './components/MetaViews';
import { soundEngine } from './game/audio';
import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  HEROES,
  LOGIN_REWARDS,
  SKINS,
  STAGES,
  getStageById,
} from './game/data';
import { getTechUpgradeCost, getUnitUpgradeCost } from './game/rules';
import { BattleResult } from './game/simulation';
import { clearSave, loadSave, persistSave } from './game/storage';
import { AppScreen, EraId, HeroId, SaveData, SettingsData, SkinId } from './game/types';

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [screen, setScreen] = useState<AppScreen>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'battle';
    }
    return 'title';
  });

  // Sync sound engine configuration & persist autosave
  useEffect(() => {
    soundEngine.configure(save.settings);
    persistSave(save);
  }, [save]);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    if (screen === 'title') document.body.dataset.state = 'title';
    else if (screen === 'battle') document.body.dataset.state = 'playing';
    else document.body.dataset.state = 'title';
  }, [screen]);

  // Enter / Space starts directly from Title Screen
  useEffect(() => {
    if (screen !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.playClick();
        setScreen('battle');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const activeStage = getStageById(save.selectedStage);

  const updateSave = (updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      return next;
    });
  };

  const handleBattleFinish = (result: BattleResult) => {
    updateSave((prev) => {
      const stage = getStageById(prev.selectedStage);
      const nextUnlocked = result.won
        ? Math.min(STAGES.length, Math.max(prev.highestStageUnlocked, stage.id + 1))
        : prev.highestStageUnlocked;

      const prevStars = prev.stageStars[stage.id] ?? 0;
      const stageStars = {
        ...prev.stageStars,
        [stage.id]: Math.max(prevStars, result.stars),
      };

      const heroShards = { ...prev.heroShards };
      if (result.rewardShards) {
        heroShards[result.rewardShards.heroId] =
          (heroShards[result.rewardShards.heroId] ?? 0) + result.rewardShards.amount;
      }

      const dailyProgress = {
        ...prev.dailyProgress,
        kills: (prev.dailyProgress.kills ?? 0) + result.kills,
        units_spawned: (prev.dailyProgress.units_spawned ?? 0) + result.unitsSpawned,
        hero_skills: (prev.dailyProgress.hero_skills ?? 0) + result.heroSkillsUsed,
      };

      return {
        ...prev,
        gold: prev.gold + result.rewardGold,
        gems: prev.gems + result.rewardGems,
        highestStageUnlocked: nextUnlocked,
        stageStars,
        heroShards,
        totalKills: prev.totalKills + result.kills,
        totalWins: prev.totalWins + (result.won ? 1 : 0),
        totalUnitsSpawned: prev.totalUnitsSpawned + result.unitsSpawned,
        totalHeroSkills: prev.totalHeroSkills + result.heroSkillsUsed,
        bossKills: prev.bossKills + (result.bossKilled ? 1 : 0),
        dailyProgress,
      };
    });
  };

  const handleUpgradeUnit = (unitId: string) => {
    soundEngine.playClick();
    updateSave((prev) => {
      const lvl = prev.unitLevels[unitId] ?? 1;
      const cost = getUnitUpgradeCost(lvl);
      if (lvl >= 10 || prev.gold < cost) return prev;
      return {
        ...prev,
        gold: prev.gold - cost,
        unitLevels: { ...prev.unitLevels, [unitId]: lvl + 1 },
      };
    });
  };

  const handleUnlockHero = (id: HeroId, via: 'gold' | 'gems' | 'shards') => {
    soundEngine.playSkill(false);
    updateSave((prev) => {
      if (prev.unlockedHeroes.includes(id)) return prev;
      const def = HEROES[id];
      if (via === 'gold' && prev.gold >= def.unlockCostGold) {
        return {
          ...prev,
          gold: prev.gold - def.unlockCostGold,
          unlockedHeroes: [...prev.unlockedHeroes, id],
          selectedHero: id,
        };
      }
      if (via === 'gems' && prev.gems >= def.unlockCostGems) {
        return {
          ...prev,
          gems: prev.gems - def.unlockCostGems,
          unlockedHeroes: [...prev.unlockedHeroes, id],
          selectedHero: id,
        };
      }
      if (via === 'shards' && (prev.heroShards[id] ?? 0) >= def.shardRequired) {
        return {
          ...prev,
          heroShards: { ...prev.heroShards, [id]: (prev.heroShards[id] ?? 0) - def.shardRequired },
          unlockedHeroes: [...prev.unlockedHeroes, id],
          selectedHero: id,
        };
      }
      return prev;
    });
  };

  const handleUpgradeHero = (id: HeroId) => {
    soundEngine.playClick();
    updateSave((prev) => {
      const lvl = prev.heroLevels[id] ?? 1;
      const cost = 140 + (lvl - 1) * 110;
      if (prev.gold < cost) return prev;
      return {
        ...prev,
        gold: prev.gold - cost,
        heroLevels: { ...prev.heroLevels, [id]: lvl + 1 },
      };
    });
  };

  const handleSelectOrBuySkin = (id: SkinId) => {
    soundEngine.playClick();
    updateSave((prev) => {
      if (prev.unlockedSkins.includes(id)) {
        return { ...prev, selectedSkin: id };
      }
      const def = SKINS.find((s) => s.id === id);
      if (!def || prev.gems < def.costGems) return prev;
      return {
        ...prev,
        gems: prev.gems - def.costGems,
        unlockedSkins: [...prev.unlockedSkins, id],
        selectedSkin: id,
      };
    });
  };

  const handleUpgradeTech = (nodeId: string) => {
    soundEngine.playClick();
    updateSave((prev) => {
      const lvl = prev.techLevels[nodeId] ?? 0;
      const cost = getTechUpgradeCost(nodeId, lvl);
      if (prev.gold < cost) return prev;
      return {
        ...prev,
        gold: prev.gold - cost,
        techLevels: { ...prev.techLevels, [nodeId]: lvl + 1 },
      };
    });
  };

  const handleClaimLogin = () => {
    soundEngine.playHarvest();
    updateSave((prev) => {
      if (prev.loginClaimedToday) return prev;
      const reward = LOGIN_REWARDS[Math.max(0, Math.min(6, prev.loginStreak - 1))];
      return {
        ...prev,
        gold: prev.gold + reward.gold,
        gems: prev.gems + reward.gems,
        loginClaimedToday: true,
      };
    });
  };

  const handleClaimMission = (id: string, isDaily: boolean) => {
    soundEngine.playHarvest();
    updateSave((prev) => {
      const list = isDaily ? DAILY_MISSIONS : ACHIEVEMENTS;
      const def = list.find((m) => m.id === id);
      if (!def) return prev;
      if (isDaily) {
        if (prev.dailyClaimed[id]) return prev;
        return {
          ...prev,
          gold: prev.gold + def.rewardGold,
          gems: prev.gems + def.rewardGems,
          dailyClaimed: { ...prev.dailyClaimed, [id]: true },
        };
      } else {
        if (prev.achievementClaimed[id]) return prev;
        return {
          ...prev,
          gold: prev.gold + def.rewardGold,
          gems: prev.gems + def.rewardGems,
          achievementClaimed: { ...prev.achievementClaimed, [id]: true },
        };
      }
    });
  };

  const handleUpdateSettings = (patch: Partial<SettingsData>) => {
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleToggleMute = () => {
    handleUpdateSettings({
      sfxEnabled: !save.settings.sfxEnabled,
      bgmEnabled: !save.settings.sfxEnabled,
    });
  };

  if (screen === 'battle') {
    return (
      <BattleView
        stageId={save.selectedStage}
        save={save}
        onFinish={handleBattleFinish}
        onExitToMap={() => setScreen('campaign')}
        onNextStage={(nextId) => {
          const st = getStageById(nextId);
          updateSave((p) => ({ ...p, selectedStage: nextId, selectedEra: st.era }));
          setScreen('prepare');
        }}
        onToggleMute={handleToggleMute}
        onDismissTutorial={() => handleUpdateSettings({ tutorialSeen: true })}
      />
    );
  }

  if (screen === 'prepare') {
    return (
      <BattlePrepareModal
        stage={activeStage}
        save={save}
        onSelectHero={(id) => updateSave((p) => ({ ...p, selectedHero: id }))}
        onLaunchBattle={() => {
          soundEngine.unlock();
          soundEngine.playSpawn();
          setScreen('battle');
        }}
        onBack={() => setScreen('campaign')}
      />
    );
  }

  if (screen === 'campaign') {
    return (
      <CampaignMap
        save={save}
        onSelectEra={(era: EraId) => updateSave((p) => ({ ...p, selectedEra: era }))}
        onSelectStage={(stage) => {
          soundEngine.unlock();
          soundEngine.playClick();
          updateSave((p) => ({ ...p, selectedStage: stage.id, selectedEra: stage.era }));
          setScreen('prepare');
        }}
        onBack={() => setScreen('title')}
        onOpenNav={(target) => {
          soundEngine.unlock();
          soundEngine.playClick();
          setScreen(target);
        }}
      />
    );
  }

  if (screen === 'barracks') {
    return (
      <BarracksView
        save={save}
        onUpgradeUnit={handleUpgradeUnit}
        onSelectHero={(id) => updateSave((p) => ({ ...p, selectedHero: id }))}
        onUnlockHero={handleUnlockHero}
        onUpgradeHero={handleUpgradeHero}
        onSelectOrBuySkin={handleSelectOrBuySkin}
        onBack={() => setScreen('campaign')}
      />
    );
  }

  if (screen === 'tech') {
    return (
      <TechTreeView
        save={save}
        onUpgradeTech={handleUpgradeTech}
        onBack={() => setScreen('campaign')}
      />
    );
  }

  if (screen === 'missions') {
    return (
      <MissionsView
        save={save}
        onClaimLogin={handleClaimLogin}
        onClaimMission={handleClaimMission}
        onBack={() => setScreen('campaign')}
      />
    );
  }

  if (screen === 'settings') {
    return (
      <SettingsView
        save={save}
        onUpdateSettings={handleUpdateSettings}
        onResetSave={() => setSave(clearSave())}
        onBack={() => setScreen('campaign')}
      />
    );
  }

  return (
    <TitleScreen
      onStart={() => {
        soundEngine.unlock();
        soundEngine.playClick();
        setScreen('prepare');
      }}
      onOpenCampaign={() => {
        soundEngine.unlock();
        soundEngine.playClick();
        setScreen('campaign');
      }}
      onOpenBarracks={() => {
        soundEngine.unlock();
        soundEngine.playClick();
        setScreen('barracks');
      }}
    />
  );
}
