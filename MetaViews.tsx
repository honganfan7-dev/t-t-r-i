import { ArrowLeft, Check, Lock } from 'lucide-react';
import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  ERA_LIST,
  HERO_LIST,
  LOGIN_REWARDS,
  PLAYER_UNITS,
  SKINS,
  TECH_TREE,
} from '../game/data';
import { getTechUpgradeCost, getUnitScaledStats, getUnitUpgradeCost } from '../game/rules';
import { HeroId, SaveData, SettingsData, SkinId, TechBranch } from '../game/types';
import { GemIcon, GoldIcon, RoleGlyph } from './Icons';

interface MetaHeaderProps {
  title: string;
  save: SaveData;
  onBack: () => void;
}

function MetaHeader({ title, save, onBack }: MetaHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-8 border-b border-[#8a642c]/60 bg-[#1a110b]">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Quay lại"
          className="btn-bronze p-2 rounded-md cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#f3e6c9] truncate">
          {title}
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
  );
}

/* ==================== BARRACKS: UNITS, HEROES, SKINS ==================== */
export function BarracksView({
  save,
  onUpgradeUnit,
  onSelectHero,
  onUnlockHero,
  onUpgradeHero,
  onSelectOrBuySkin,
  onBack,
}: {
  save: SaveData;
  onUpgradeUnit: (unitId: string) => void;
  onSelectHero: (id: HeroId) => void;
  onUnlockHero: (id: HeroId, via: 'gold' | 'gems' | 'shards') => void;
  onUpgradeHero: (id: HeroId) => void;
  onSelectOrBuySkin: (id: SkinId) => void;
  onBack: () => void;
}) {
  return (
    <div className="w-full h-full flex flex-col bg-[#1b130e]">
      <MetaHeader title="Doanh Trại · Quân, Tướng & Trang Phục" save={save} onBack={onBack} />
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-8 space-y-8">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Heroes */}
          <section>
            <h3 className="font-display text-xl font-bold text-[#f2be49] mb-4">
              Chủ Tướng Đại Việt
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {HERO_LIST.map((hero) => {
                const unlocked = save.unlockedHeroes.includes(hero.id);
                const selected = save.selectedHero === hero.id;
                const lvl = save.heroLevels[hero.id] ?? 1;
                const upCost = 140 + (lvl - 1) * 110;
                const shards = save.heroShards[hero.id] ?? 0;

                return (
                  <div
                    key={hero.id}
                    className={`panel-bronze rounded-xl p-4 flex flex-col justify-between ${
                      selected ? 'border-[#f2be49]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <img
                          src={hero.portrait}
                          alt={hero.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-lg object-cover border border-[#a67630] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-display text-lg font-bold text-[#f3e6c9]">
                            {hero.name}
                          </div>
                          <div className="text-xs text-[#f2be49]">{hero.title}</div>
                          <div className="text-xs text-[#cbb893] mt-1 tabular-nums">
                            {unlocked
                              ? `Cấp ${lvl} · HP ${Math.round(hero.maxHp * (1 + (lvl - 1) * 0.12))}`
                              : `Mảnh tướng: ${shards}/${hero.shardRequired}`}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-[#8a642c]/30 text-xs text-[#e3d2ae] space-y-1.5">
                        <p>
                          <span className="text-[#f2be49] font-semibold">[Q] {hero.active.name}:</span>{' '}
                          {hero.active.description}
                        </p>
                        <p>
                          <span className="text-[#f2be49] font-semibold">[E] {hero.ultimate.name}:</span>{' '}
                          {hero.ultimate.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {unlocked ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onSelectHero(hero.id)}
                            className={`flex-1 py-2 px-3 rounded-md text-xs font-bold cursor-pointer ${
                              selected ? 'bg-[#2f6f4e] text-white' : 'btn-bronze'
                            }`}
                          >
                            {selected ? 'Đang Xuất Chiến' : 'Chọn Tướng'}
                          </button>
                          <button
                            type="button"
                            disabled={save.gold < upCost}
                            onClick={() => onUpgradeHero(hero.id)}
                            className="btn-seal py-2 px-3 rounded-md text-xs font-bold cursor-pointer disabled:opacity-45 tabular-nums"
                          >
                            Nâng ({upCost}V)
                          </button>
                        </>
                      ) : (
                        <>
                          {hero.unlockCostGold > 0 && (
                            <button
                              type="button"
                              disabled={save.gold < hero.unlockCostGold}
                              onClick={() => onUnlockHero(hero.id, 'gold')}
                              className="btn-seal flex-1 py-2 px-3 rounded-md text-xs font-bold cursor-pointer disabled:opacity-45 tabular-nums"
                            >
                              Mở ({hero.unlockCostGold}V)
                            </button>
                          )}
                          {hero.unlockCostGems > 0 && (
                            <button
                              type="button"
                              disabled={save.gems < hero.unlockCostGems}
                              onClick={() => onUnlockHero(hero.id, 'gems')}
                              className="btn-seal flex-1 py-2 px-3 rounded-md text-xs font-bold cursor-pointer disabled:opacity-45 tabular-nums"
                            >
                              Mở ({hero.unlockCostGems}N)
                            </button>
                          )}
                          {shards >= hero.shardRequired && (
                            <button
                              type="button"
                              onClick={() => onUnlockHero(hero.id, 'shards')}
                              className="btn-bronze flex-1 py-2 px-3 rounded-md text-xs font-bold text-[#f2be49] cursor-pointer"
                            >
                              Ghép Mảnh
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Units per Era */}
          <section>
            <h3 className="font-display text-xl font-bold text-[#f2be49] mb-4">
              Nâng Cấp Binh Chủng Theo Thời Đại
            </h3>
            <div className="space-y-6">
              {ERA_LIST.map((era) => {
                const units = PLAYER_UNITS.filter((u) => u.era === era.id);
                return (
                  <div key={era.id}>
                    <h4 className="text-sm font-bold text-[#e6d5b2] mb-2.5">{era.name}</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {units.map((u) => {
                        const lvl = save.unitLevels[u.id] ?? 1;
                        const stats = getUnitScaledStats(u.id, lvl, save);
                        const cost = getUnitUpgradeCost(lvl);
                        return (
                          <div key={u.id} className="panel-bronze rounded-lg p-3.5 flex flex-col justify-between">
                            <div>
                              <div className="flex items-center gap-2 mb-1.5">
                                <RoleGlyph role={u.role} className="w-5 h-5 shrink-0" />
                                <span className="text-sm font-bold text-[#f3e6c9] truncate">{u.name}</span>
                              </div>
                              <div className="text-xs text-[#f2be49] tabular-nums mb-1.5">
                                Cấp {lvl} · Giá {u.cost} Lúa
                              </div>
                              <div className="text-xs text-[#cbb893] tabular-nums space-y-0.5">
                                <div>HP {stats.maxHp} · Công {stats.damage} · Giáp {Math.round(stats.armor * 100)}%</div>
                                <div className="text-[#a89572]">{u.strengths}</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={save.gold < cost || lvl >= 10}
                              onClick={() => onUpgradeUnit(u.id)}
                              className="mt-3 btn-bronze py-2 px-3 rounded-md text-xs font-bold cursor-pointer disabled:opacity-45 tabular-nums"
                            >
                              {lvl >= 10 ? 'Tối Đa' : `Nâng Cấp (${cost}V)`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Skins */}
          <section>
            <h3 className="font-display text-xl font-bold text-[#f2be49] mb-4">
              Trang Phục Quân Đội
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SKINS.map((sk) => {
                const owned = save.unlockedSkins.includes(sk.id);
                const active = save.selectedSkin === sk.id;
                return (
                  <div
                    key={sk.id}
                    className={`panel-bronze rounded-xl p-4 flex flex-col justify-between ${
                      active ? 'border-[#f2be49]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2.5 mb-2">
                        <span
                          className="w-5 h-5 rounded-full border border-[#f2be49]"
                          style={{ backgroundColor: sk.primaryTint || '#b82921' }}
                        />
                        <span className="text-sm font-bold text-[#f3e6c9]">{sk.name}</span>
                      </div>
                      <p className="text-xs text-[#cbb893]">{sk.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!owned && save.gems < sk.costGems}
                      onClick={() => onSelectOrBuySkin(sk.id)}
                      className={`mt-3 py-2 px-3 rounded-md text-xs font-bold cursor-pointer disabled:opacity-45 ${
                        active ? 'bg-[#2f6f4e] text-white' : owned ? 'btn-bronze' : 'btn-seal'
                      }`}
                    >
                      {active ? 'Đang Dùng' : owned ? 'Áp Dụng' : `Mở Khóa (${sk.costGems} Ngọc)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ==================== TECH TREE ==================== */
const BRANCH_LABELS: Record<TechBranch, string> = {
  military: 'Quân Sự',
  economy: 'Kinh Tế',
  defense: 'Phòng Thủ',
  tactics: 'Chiến Thuật',
};

export function TechTreeView({
  save,
  onUpgradeTech,
  onBack,
}: {
  save: SaveData;
  onUpgradeTech: (nodeId: string) => void;
  onBack: () => void;
}) {
  const branches: TechBranch[] = ['military', 'economy', 'defense', 'tactics'];

  return (
    <div className="w-full h-full flex flex-col bg-[#1b130e]">
      <MetaHeader title="Cây Công Nghệ Đại Việt" save={save} onBack={onBack} />
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {branches.map((branch) => {
            const nodes = TECH_TREE.filter((t) => t.branch === branch);
            return (
              <div key={branch} className="space-y-3">
                <h3 className="font-display text-lg font-bold text-[#f2be49] pb-2 border-b border-[#8a642c]/50">
                  {BRANCH_LABELS[branch]}
                </h3>
                {nodes.map((node) => {
                  const lvl = save.techLevels[node.id] ?? 0;
                  const reqOk = !node.requires || (save.techLevels[node.requires] ?? 0) >= 1;
                  const cost = getTechUpgradeCost(node.id, lvl);
                  const maxed = lvl >= node.maxLevel;
                  return (
                    <div
                      key={node.id}
                      className={`panel-bronze rounded-lg p-3.5 ${!reqOk ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#f3e6c9]">{node.name}</span>
                        {!reqOk && <Lock className="w-3.5 h-3.5 text-[#cbb893]" />}
                      </div>
                      <p className="text-xs text-[#cbb893] mt-1">{node.description}</p>
                      <div className="mt-2.5 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#f2be49] font-semibold">
                          Cấp {lvl}/{node.maxLevel}
                        </span>
                        <button
                          type="button"
                          disabled={!reqOk || maxed || save.gold < cost}
                          onClick={() => onUpgradeTech(node.id)}
                          className="btn-bronze py-1.5 px-3 rounded text-xs font-bold cursor-pointer disabled:opacity-45"
                        >
                          {maxed ? 'Tối Đa' : `${cost}V`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== MISSIONS, LOGIN, ACHIEVEMENTS ==================== */
export function MissionsView({
  save,
  onClaimLogin,
  onClaimMission,
  onBack,
}: {
  save: SaveData;
  onClaimLogin: () => void;
  onClaimMission: (id: string, isDaily: boolean) => void;
  onBack: () => void;
}) {
  const getMetricValue = (metric: string, isDaily: boolean) => {
    if (isDaily) return save.dailyProgress[metric] ?? 0;
    if (metric === 'kills') return save.totalKills;
    if (metric === 'wins') return save.totalWins;
    if (metric === 'boss_kills') return save.bossKills;
    if (metric === 'units_spawned') return save.totalUnitsSpawned;
    if (metric === 'hero_skills') return save.totalHeroSkills;
    return 0;
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#1b130e]">
      <MetaHeader title="Nhiệm Vụ & Phần Thưởng" save={save} onBack={onBack} />
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-8">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* 7-day login streak */}
          <section className="panel-bronze rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-xl font-bold text-[#f2be49]">
                  Điểm Danh 7 Ngày
                </h3>
                <p className="text-xs text-[#cbb893]">Ngày hiện tại: Ngày {save.loginStreak}/7</p>
              </div>
              <button
                type="button"
                disabled={save.loginClaimedToday}
                onClick={onClaimLogin}
                className="btn-seal px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {save.loginClaimedToday ? 'Đã Nhận Hôm Nay' : 'Nhận Thưởng Hôm Nay'}
              </button>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {LOGIN_REWARDS.map((r) => {
                const isToday = r.day === save.loginStreak;
                const claimed = r.day < save.loginStreak || (isToday && save.loginClaimedToday);
                return (
                  <div
                    key={r.day}
                    className={`p-2.5 rounded-lg border text-center tabular-nums ${
                      isToday ? 'border-[#f2be49] bg-[#3d2618]' : 'border-[#5c4324] bg-[#241912]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-[#cbb893]">N{r.day}</div>
                    <div className="text-xs font-bold text-[#f2be49] mt-1">{r.gold}V</div>
                    <div className="text-[11px] font-semibold text-[#63d1b7]">{r.gems}N</div>
                    {claimed && <Check className="w-3.5 h-3.5 text-[#48c982] mx-auto mt-1" />}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Daily missions */}
          <section>
            <h3 className="font-display text-xl font-bold text-[#f2be49] mb-3">
              Nhiệm Vụ Hằng Ngày
            </h3>
            <div className="space-y-3">
              {DAILY_MISSIONS.map((m) => {
                const cur = Math.min(m.target, getMetricValue(m.metric, true));
                const claimed = Boolean(save.dailyClaimed[m.id]);
                const canClaim = cur >= m.target && !claimed;
                return (
                  <div key={m.id} className="panel-bronze rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#f3e6c9]">{m.title}</div>
                      <div className="text-xs text-[#cbb893] mt-0.5">{m.description}</div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="flex-1 max-w-xs h-2 rounded-full bg-[#120c08] overflow-hidden">
                          <div
                            className="h-full bg-[#d99b26]"
                            style={{ width: `${Math.round((cur / m.target) * 100)}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[#f2be49]">
                          {cur}/{m.target}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canClaim}
                      onClick={() => onClaimMission(m.id, true)}
                      className={`px-4 py-2 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        claimed ? 'bg-[#2f6f4e] text-white' : 'btn-seal'
                      }`}
                    >
                      {claimed ? 'Đã Nhận' : `Nhận ${m.rewardGold}V · ${m.rewardGems}N`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Achievements */}
          <section>
            <h3 className="font-display text-xl font-bold text-[#f2be49] mb-3">
              Thành Tựu Đại Việt
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ACHIEVEMENTS.map((a) => {
                const cur = Math.min(a.target, getMetricValue(a.metric, false));
                const claimed = Boolean(save.achievementClaimed[a.id]);
                const canClaim = cur >= a.target && !claimed;
                return (
                  <div key={a.id} className="panel-bronze rounded-lg p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#f3e6c9]">{a.title}</div>
                      <div className="text-xs text-[#cbb893] mt-0.5 tabular-nums">
                        {a.description} ({cur}/{a.target})
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canClaim}
                      onClick={() => onClaimMission(a.id, false)}
                      className={`px-3.5 py-2 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        claimed ? 'bg-[#2f6f4e] text-white' : 'btn-bronze text-[#f2be49]'
                      }`}
                    >
                      {claimed ? 'Xong' : `${a.rewardGold}V · ${a.rewardGems}N`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ==================== SETTINGS ==================== */
export function SettingsView({
  save,
  onUpdateSettings,
  onResetSave,
  onBack,
}: {
  save: SaveData;
  onUpdateSettings: (patch: Partial<SettingsData>) => void;
  onResetSave: () => void;
  onBack: () => void;
}) {
  const s = save.settings;
  return (
    <div className="w-full h-full flex flex-col bg-[#1b130e]">
      <MetaHeader title="Cài Đặt Hệ Thống" save={save} onBack={onBack} />
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-8">
        <div className="max-w-xl mx-auto panel-bronze rounded-xl p-6 space-y-5">
          <label className="flex items-center justify-between gap-4">
            <span className="text-sm font-semibold text-[#f3e6c9]">Hiệu ứng âm thanh (SFX)</span>
            <input
              type="checkbox"
              checked={s.sfxEnabled}
              onChange={(e) => onUpdateSettings({ sfxEnabled: e.target.checked })}
              className="w-5 h-5 accent-[#b82921]"
            />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span className="text-sm font-semibold text-[#f3e6c9]">Nhạc nền ngũ cung (BGM)</span>
            <input
              type="checkbox"
              checked={s.bgmEnabled}
              onChange={(e) => onUpdateSettings({ bgmEnabled: e.target.checked })}
              className="w-5 h-5 accent-[#b82921]"
            />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span className="text-sm font-semibold text-[#f3e6c9]">Rung nhẹ khi va chạm mạnh</span>
            <input
              type="checkbox"
              checked={s.vibration}
              onChange={(e) => onUpdateSettings({ vibration: e.target.checked })}
              className="w-5 h-5 accent-[#b82921]"
            />
          </label>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-semibold text-[#f3e6c9]">Giới hạn khung hình</span>
            <div className="flex gap-2">
              {([30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onUpdateSettings({ fpsCap: fps })}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                    s.fpsCap === fps ? 'bg-[#b82921] text-white' : 'btn-bronze'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-semibold text-[#f3e6c9]">Chất lượng hiệu ứng</span>
            <div className="flex gap-2">
              {([
                { id: 'high', label: 'Cao' },
                { id: 'medium', label: 'Vừa' },
                { id: 'low', label: 'Nhẹ' },
              ] as const).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onUpdateSettings({ effectQuality: q.id })}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                    s.effectQuality === q.id ? 'bg-[#b82921] text-white' : 'btn-bronze'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#8a642c]/40 flex items-center justify-between gap-4">
            <span className="text-xs text-[#cbb893]">Dữ liệu được lưu tự động trên thiết bị.</span>
            <button
              type="button"
              onClick={onResetSave}
              className="btn-bronze px-4 py-2 rounded-md text-xs font-bold text-[#ff8473] border-[#b82921]/70 cursor-pointer"
            >
              Xóa Dữ Liệu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
