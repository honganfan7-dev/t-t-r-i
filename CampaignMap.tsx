import { ArrowLeft, Lock, Shield, Skull, Star, Swords, Trophy } from 'lucide-react';
import { ERA_LIST, ERAS, STAGES } from '../game/data';
import { EraId, SaveData, StageDefinition } from '../game/types';
import { GoldIcon, GemIcon } from './Icons';

interface CampaignMapProps {
  save: SaveData;
  onSelectEra: (era: EraId) => void;
  onSelectStage: (stage: StageDefinition) => void;
  onBack: () => void;
  onOpenNav: (screen: 'barracks' | 'tech' | 'missions' | 'settings') => void;
}

export function CampaignMap({
  save,
  onSelectEra,
  onSelectStage,
  onBack,
  onOpenNav,
}: CampaignMapProps) {
  const era = ERAS[save.selectedEra];
  const stagesInEra = STAGES.filter((s) => s.era === save.selectedEra);

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden bg-[#1b130e]">
      <img
        src={era.bgImage}
        alt={era.name}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#1a110b]/85 via-[#1a110b]/70 to-[#140d09]/95" />

      {/* Top strip */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3 sm:px-8 border-b border-[#8a642c]/60 bg-[#1a110b]/90">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại màn hình chính"
            className="btn-bronze p-2 rounded-md cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#f3e6c9] truncate">
            Bản Đồ Chiến Dịch
          </h2>
        </div>

        <div className="flex items-center gap-4 text-sm font-semibold tabular-nums shrink-0">
          <span className="flex items-center gap-1.5 text-[#f2be49]">
            <GoldIcon className="w-4 h-4" />
            {save.gold}
          </span>
          <span className="flex items-center gap-1.5 text-[#63d1b7]">
            <GemIcon className="w-4 h-4" />
            {save.gems}
          </span>
        </div>
      </div>

      {/* Main content */}
      <div className="relative z-10 flex-1 overflow-y-auto scrollbar-thin px-4 py-5 sm:px-8 sm:py-6">
        <div className="max-w-5xl mx-auto">
          {/* Era selector tabs + meta shortcuts */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-6">
            <div className="flex items-center gap-1.5 p-1 rounded-lg bg-[#241810] border border-[#6e4f24] overflow-x-auto">
              {ERA_LIST.map((e) => {
                const active = e.id === save.selectedEra;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onSelectEra(e.id)}
                    className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#b82921] text-[#fcf3dc]'
                        : 'text-[#cbb893] hover:text-[#f3e6c9] hover:bg-[#332318]'
                    }`}
                  >
                    {e.order}. {e.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => onOpenNav('barracks')}
                className="btn-bronze px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                Quân &amp; Tướng
              </button>
              <button
                type="button"
                onClick={() => onOpenNav('tech')}
                className="btn-bronze px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                Công Nghệ
              </button>
              <button
                type="button"
                onClick={() => onOpenNav('missions')}
                className="btn-bronze px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                Nhiệm Vụ
              </button>
              <button
                type="button"
                onClick={() => onOpenNav('settings')}
                className="btn-bronze px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                Cài Đặt
              </button>
            </div>
          </div>

          {/* Era banner summary */}
          <div className="mb-6 pb-4 border-b border-[#8a642c]/40">
            <div className="text-xs text-[#f2be49] font-semibold tracking-wide">
              {era.period} · 5 màn chơi
            </div>
            <p className="mt-1 text-sm sm:text-base text-[#e6d5b2] max-w-2xl">
              {era.description}
            </p>
          </div>

          {/* 5 stage cards for the era */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {stagesInEra.map((st) => {
              const unlocked = st.id <= save.highestStageUnlocked;
              const stars = save.stageStars[st.id] ?? 0;
              const isBoss = st.missionType === 'boss';

              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectStage(st)}
                  className={`relative text-left p-4 rounded-xl border transition-transform flex flex-col justify-between min-h-[210px] ${
                    unlocked
                      ? isBoss
                        ? 'panel-bronze border-[#d93b30] hover:-translate-y-1 cursor-pointer'
                        : 'panel-bronze hover:border-[#f2be49] hover:-translate-y-1 cursor-pointer'
                      : 'bg-[#1a130e]/75 border-[#4a3926] opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-[#f2be49] tabular-nums">
                        Màn {st.id} · {st.missionLabel}
                      </span>
                      {!unlocked ? (
                        <Lock className="w-4 h-4 text-[#8c785c]" />
                      ) : isBoss ? (
                        <Skull className="w-4 h-4 text-[#d93b30]" />
                      ) : st.missionType === 'defense' ? (
                        <Shield className="w-4 h-4 text-[#63d1b7]" />
                      ) : st.missionType === 'survival' ? (
                        <Trophy className="w-4 h-4 text-[#f2be49]" />
                      ) : (
                        <Swords className="w-4 h-4 text-[#d99b26]" />
                      )}
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#f3e6c9] leading-snug">
                      {st.name}
                    </h3>
                    <p className="mt-2 text-xs text-[#cbb893] leading-relaxed">
                      {st.objectiveText}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#8a642c]/35 flex items-center justify-between">
                    <div className="flex items-center gap-0.5" aria-label={`${stars} trên 3 sao`}>
                      {[1, 2, 3].map((idx) => (
                        <Star
                          key={idx}
                          className={`w-4 h-4 ${
                            idx <= stars ? 'fill-[#f2be49] text-[#f2be49]' : 'text-[#5c4830]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-[#f2be49] tabular-nums">
                      +{st.rewardGold}V
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
