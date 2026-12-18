import { ArrowLeft, MapPin, ShieldAlert, Swords } from 'lucide-react';
import { ERAS, HEROES, HERO_LIST, getPlayerUnitsForEra } from '../game/data';
import { HeroId, SaveData, StageDefinition } from '../game/types';
import { GemIcon, GoldIcon, RoleGlyph } from './Icons';

interface BattlePrepareProps {
  stage: StageDefinition;
  save: SaveData;
  onSelectHero: (id: HeroId) => void;
  onLaunchBattle: () => void;
  onBack: () => void;
}

export function BattlePrepareModal({
  stage,
  save,
  onSelectHero,
  onLaunchBattle,
  onBack,
}: BattlePrepareProps) {
  const era = ERAS[stage.era];
  const units = getPlayerUnitsForEra(stage.era);

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden bg-[#1b130e]">
      <img
        src={era.bgImage}
        alt={era.name}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-30"
      />
      <div className="absolute inset-0 bg-[#140d09]/78" />

      <div className="relative z-10 flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-8 flex items-center justify-center">
        <div className="panel-bronze w-full max-w-4xl rounded-xl p-5 sm:p-7">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#8a642c]/45">
            <div>
              <div className="text-xs font-semibold text-[#f2be49]">
                {era.name} · Màn {stage.id} · {stage.missionLabel}
              </div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#f3e6c9]">
                {stage.name}
              </h2>
              <p className="mt-1.5 text-sm text-[#e3d2ae]">{stage.objectiveText}</p>
            </div>
            <button
              type="button"
              onClick={onBack}
              aria-label="Quay lại bản đồ chiến dịch"
              className="btn-bronze p-2 rounded-md cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5">
            {/* Hero Selection */}
            <div>
              <h3 className="text-sm font-bold text-[#f2be49] mb-3 flex items-center gap-2">
                <Swords className="w-4 h-4" />
                Chọn Chủ Tướng Ra Trận
              </h3>
              <div className="space-y-2.5">
                {HERO_LIST.map((hero) => {
                  const unlocked = save.unlockedHeroes.includes(hero.id);
                  const selected = save.selectedHero === hero.id;
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectHero(hero.id)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors ${
                        selected
                          ? 'bg-[#3d2618] border-[#f2be49]'
                          : unlocked
                          ? 'bg-[#241912] border-[#6b4f2a] hover:border-[#c99335] cursor-pointer'
                          : 'bg-[#1a130e]/70 border-[#3f3122] opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <img
                        src={hero.portrait}
                        alt={hero.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-md object-cover border border-[#8a642c] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#f3e6c9] truncate">
                          {hero.name} {selected && <span className="text-[#f2be49]">· Đã chọn</span>}
                        </div>
                        <div className="text-xs text-[#cbb893] truncate">
                          {unlocked ? `Cấp ${save.heroLevels[hero.id] ?? 1} · ${hero.active.name}` : 'Chưa mở khóa (xem Doanh Trại)'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Terrain + Units + Rewards */}
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#f2be49] mb-2 flex items-center gap-2">
                  <MapPin className="w-4 h-4" />
                  Địa Hình Chiến Trường
                </h3>
                <div className="text-xs sm:text-sm text-[#e6d5b2] flex flex-wrap gap-x-3 gap-y-1">
                  {stage.terrainZones.map((z, i) => (
                    <span key={i}>
                      {i > 0 && '· '}
                      {z.label}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-[#f2be49] mb-2">
                  Đội Hình {era.name}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {units.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center gap-2 p-2 rounded-md bg-[#241912] border border-[#614828]"
                    >
                      <RoleGlyph role={u.role} className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#f3e6c9] truncate">{u.shortName}</div>
                        <div className="text-[11px] text-[#cbb893] tabular-nums">
                          {u.cost} Lúa · Cấp {save.unitLevels[u.id] ?? 1}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#2b1d14] border border-[#8a642c]/50 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#f2be49] shrink-0 mt-0.5" />
                <p className="text-xs text-[#e6d5b2] leading-relaxed">{stage.tip}</p>
              </div>
            </div>
          </div>

          {/* Footer CTA */}
          <div className="mt-6 pt-4 border-t border-[#8a642c]/45 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4 text-sm font-semibold tabular-nums">
              <span className="text-[#cbb893]">Phần thưởng:</span>
              <span className="flex items-center gap-1 text-[#f2be49]">
                <GoldIcon className="w-4 h-4" />
                {stage.rewardGold}
              </span>
              <span className="flex items-center gap-1 text-[#63d1b7]">
                <GemIcon className="w-4 h-4" />
                {stage.rewardGems}
              </span>
              {stage.rewardShards && (
                <span className="text-xs text-[#f3e6c9]">
                  +{stage.rewardShards.amount} mảnh {HEROES[stage.rewardShards.heroId].name}
                </span>
              )}
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onLaunchBattle}
              className="btn-seal px-9 py-3.5 rounded-lg text-base font-bold tracking-wide cursor-pointer whitespace-nowrap"
            >
              Xuất Quân
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
