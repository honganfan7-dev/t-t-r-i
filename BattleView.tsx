import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Pause,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { FORMATION_LIST, HEROES, FARMER_UNIT, getPlayerUnitsForEra } from '../game/data';
import { formatTime } from '../game/rules';
import { BattleRenderer } from '../game/renderer';
import { BattleResult, BattleSimulation } from '../game/simulation';
import { soundEngine } from '../game/audio';
import { HudSnapshot, SaveData } from '../game/types';
import { GemIcon, GoldIcon, RiceIcon, RoleGlyph } from './Icons';

interface BattleViewProps {
  stageId: number;
  save: SaveData;
  onFinish: (result: BattleResult) => void;
  onExitToMap: () => void;
  onNextStage: (nextId: number) => void;
  onToggleMute: () => void;
  onDismissTutorial: () => void;
}

export function BattleView({
  stageId,
  save,
  onFinish,
  onExitToMap,
  onNextStage,
  onToggleMute,
  onDismissTutorial,
}: BattleViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<BattleSimulation | null>(null);
  const rendererRef = useRef<BattleRenderer | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [showTut, setShowTut] = useState(stageId === 1 && !save.settings.tutorialSeen);
  const [lastResult, setLastResult] = useState<BattleResult | null>(null);

  const eraUnits = getPlayerUnitsForEra(hud?.era ?? save.selectedEra);
  const heroDef = HEROES[hud?.heroId ?? save.selectedHero];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = new BattleSimulation(stageId, save, (result) => {
      setLastResult(result);
      onFinishRef.current(result);
      if (result.won) {
        document.body.dataset.state = 'gameover';
      } else {
        document.body.dataset.state = 'gameover';
      }
    });
    const renderer = new BattleRenderer();
    simRef.current = sim;
    rendererRef.current = renderer;
    setLastResult(null);
    setHud(sim.getHudSnapshot());
    document.body.dataset.state = 'playing';

    let rafId = 0;
    let lastTs = performance.now();
    let hudTimer = 0;
    let frameAccum = 0;
    let lastPhase = sim.phase;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.render(ctx, sim, rect.width, rect.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const phaseChanged = sim.phase !== lastPhase;
      if (phaseChanged) {
        lastPhase = sim.phase;
        setHud(sim.getHudSnapshot());
      }

      if (sim.phase !== 'paused') {
        const minStep = sim.save.settings.fpsCap === 30 ? 1 / 31 : 0;
        frameAccum += rawDt;
        if (frameAccum >= minStep) {
          const dt = Math.min(0.05, frameAccum);
          frameAccum = 0;
          sim.step(dt);
          const rect = canvas.getBoundingClientRect();
          renderer.render(ctx, sim, rect.width, rect.height);

          hudTimer += dt;
          if (hudTimer >= 0.14) {
            hudTimer = 0;
            setHud(sim.getHudSnapshot());
          }
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    // Keyboard controls
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') {
        e.preventDefault();
        const nextPaused = sim.phase === 'playing';
        sim.setPaused(nextPaused);
        document.body.dataset.state = nextPaused ? 'paused' : 'playing';
        setHud(sim.getHudSnapshot());
        return;
      }
      if (k === 'm') {
        onToggleMute();
        return;
      }
      if (sim.phase !== 'playing') return;

      const unitsNow = sim.getEraUnits();
      if (k === '1' && unitsNow[0]) sim.spawnPlayerUnit(unitsNow[0].id);
      else if (k === '2' && unitsNow[1]) sim.spawnPlayerUnit(unitsNow[1].id);
      else if (k === '3' && unitsNow[2]) sim.spawnPlayerUnit(unitsNow[2].id);
      else if (k === '4' && unitsNow[3]) sim.spawnPlayerUnit(unitsNow[3].id);
      else if (k === 'f') sim.spawnFarmer();
      else if (k === 'q') sim.triggerHeroSkill('active');
      else if (k === 'e') sim.triggerHeroSkill('ultimate');
      else if (k === 'z') sim.setFormation('vanguard');
      else if (k === 'x') sim.setFormation('defense');
      else if (k === 'c') sim.setFormation('flank');
      else if (k === 'v') sim.setFormation('all_out');
      else if (k === 'arrowleft' || k === 'a') sim.panCamera(-95);
      else if (k === 'arrowright' || k === 'd') sim.panCamera(95);
      else if (k === 'r') {
        sim.reset(stageId, save);
        setLastResult(null);
        document.body.dataset.state = 'playing';
      }
      setHud(sim.getHudSnapshot());
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      soundEngine.stopBgm();
    };
  }, [stageId]);

  // Keep sound settings synced inside running sim without restarting battle
  useEffect(() => {
    if (simRef.current) {
      simRef.current.save = save;
    }
  }, [save]);

  // Pointer drag camera panning on canvas
  const dragRef = useRef<{ active: boolean; startX: number; camStart: number }>({
    active: false,
    startX: 0,
    camStart: 0,
  });

  const handleRestart = () => {
    if (!simRef.current) return;
    simRef.current.reset(stageId, save);
    setLastResult(null);
    document.body.dataset.state = 'playing';
    setHud(simRef.current.getHudSnapshot());
  };

  const handlePauseToggle = () => {
    if (!simRef.current) return;
    const next = simRef.current.phase === 'playing';
    simRef.current.setPaused(next);
    document.body.dataset.state = next ? 'paused' : 'playing';
    setHud(simRef.current.getHudSnapshot());
  };

  const playerPct = hud ? Math.max(0, (hud.playerBaseHp / hud.playerBaseMaxHp) * 100) : 100;
  const enemyPct = hud ? Math.max(0, (hud.enemyBaseHp / hud.enemyBaseMaxHp) * 100) : 100;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#1b130e]">
      {/* Isolated Canvas2D surface */}
      <canvas
        ref={canvasRef}
        data-testid="battle-canvas"
        className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          soundEngine.unlock();
          dragRef.current = {
            active: true,
            startX: e.clientX,
            camStart: simRef.current?.cameraX ?? 0,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || !simRef.current) return;
          const dx = dragRef.current.startX - e.clientX;
          simRef.current.setCameraX(dragRef.current.camStart + dx * 1.15);
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
      />

      {/* Pointer pass-through HUD wrapper (NO backdrop-blur over live canvas!) */}
      {hud && (
        <div className="fixed inset-0 pointer-events-none flex flex-col justify-between">
          {/* === TOP PERIMETER HUD STRIP === */}
          <div className="flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
            {/* Left cluster: Rice + Player Base HP */}
            <div className="pointer-events-auto flex flex-col gap-1.5 min-w-0">
              <div className="panel-bronze rounded-lg px-3 py-1.5 flex items-center gap-3">
                <div className="flex items-center gap-1.5 tabular-nums">
                  <RiceIcon className="w-5 h-5 shrink-0" />
                  <span className="text-base sm:text-lg font-bold text-[#f2be49]">
                    {hud.rice}
                  </span>
                  <span className="text-xs text-[#cbb893]">/{hud.riceCap}</span>
                </div>
                <span className="hidden sm:inline text-xs font-semibold text-[#6ed198] tabular-nums">
                  +{hud.riceRate}/s
                </span>
              </div>
              <div className="panel-bronze rounded-md px-2.5 py-1 flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#6ed198] whitespace-nowrap">TA</span>
                <div className="w-24 sm:w-32 h-2.5 rounded-sm bg-[#120c08] overflow-hidden border border-[#6e4f24]">
                  <div className="h-full bg-[#3ca66b]" style={{ width: `${playerPct}%` }} />
                </div>
                <span className="text-[11px] font-bold tabular-nums text-[#f3e6c9]">
                  {hud.playerBaseHp}
                </span>
              </div>
            </div>

            {/* Center cluster: Mission Timer / Tide / Boss HP */}
            <div className="flex flex-col items-center gap-1.5 max-w-[46vw]">
              <div className="panel-bronze rounded-lg px-3 py-1 text-center">
                <div className="text-[11px] font-semibold text-[#f2be49] whitespace-nowrap">
                  Màn {hud.stageId} · {hud.missionLabel} ·{' '}
                  <span className="tabular-nums">
                    {hud.survivalRemaining > 0 ? formatTime(hud.survivalRemaining) : formatTime(hud.time)}
                  </span>
                </div>
                {hud.unityActive && (
                  <div className="text-[11px] font-bold text-[#ffd866]">
                    Hào quang Đoàn Kết ({hud.unityClasses} binh chủng)
                  </div>
                )}
              </div>

              {hud.era === 'tran' && (
                <div className="panel-bronze rounded-md px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-bold">
                  <Waves className={`w-3.5 h-3.5 ${hud.tideLevel <= 0.36 ? 'text-[#7ae4f5]' : 'text-[#7ba2b5]'}`} />
                  <span className={hud.tideLevel <= 0.36 ? 'text-[#7ae4f5]' : 'text-[#cbb893]'}>
                    {hud.tideText}
                  </span>
                </div>
              )}

              {hud.bossName && (
                <div className="panel-bronze rounded-md px-3 py-1.5 w-48 sm:w-64 border-[#d93b30]">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#ff9385] mb-1">
                    <span className="truncate">{hud.bossName}</span>
                    <span className="tabular-nums shrink-0">P{hud.bossPhase}</span>
                  </div>
                  <div className="w-full h-2.5 bg-[#120c08] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#d93b30]"
                      style={{ width: `${Math.max(0, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right cluster: Enemy Base HP + compact utility buttons */}
            <div className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Tốc độ trận đấu"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    simRef.current?.toggleSpeed();
                    setHud(simRef.current?.getHudSnapshot() ?? null);
                  }}
                  className="btn-bronze h-9 px-2.5 rounded-md flex items-center gap-1 text-xs font-bold tabular-nums cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  {hud.speedMultiplier}x
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={save.settings.sfxEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  className="btn-bronze h-9 w-9 rounded-md flex items-center justify-center cursor-pointer"
                >
                  {save.settings.sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Tạm dừng"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handlePauseToggle();
                  }}
                  className="btn-bronze h-9 w-9 rounded-md flex items-center justify-center cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Chơi lại màn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleRestart();
                  }}
                  className="btn-bronze h-9 w-9 rounded-md flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
              <div className="panel-bronze rounded-md px-2.5 py-1 flex items-center gap-2">
                <span className="text-[11px] font-bold tabular-nums text-[#f3e6c9]">
                  {hud.enemyBaseHp}
                </span>
                <div className="w-24 sm:w-32 h-2.5 rounded-sm bg-[#120c08] overflow-hidden border border-[#6e4f24]">
                  <div className="h-full bg-[#d93b30]" style={{ width: `${enemyPct}%` }} />
                </div>
                <span className="text-[11px] font-bold text-[#ff8473] whitespace-nowrap">ĐỊCH</span>
              </div>
            </div>
          </div>

          {/* Center floating banner announcement */}
          {hud.bannerMessage && (
            <div className="self-center px-5 py-1.5 rounded-md bg-[#1f130c]/90 border border-[#f2be49] text-sm sm:text-base font-display font-bold text-[#f2be49] tracking-wide shadow-lg">
              {hud.bannerMessage}
            </div>
          )}

          {/* Stage 1 concise dismissible guide */}
          {showTut && hud.phase === 'playing' && (
            <div className="pointer-events-auto self-center mx-4 mb-2 panel-bronze rounded-lg px-4 py-2.5 flex items-center gap-4 max-w-xl">
              <p className="text-xs text-[#f3e6c9] leading-snug">
                Thuê <strong>Nông Dân [F]</strong> để thu hoạch lúa, gọi <strong>Giáo + Nỏ + Khiên</strong> kích hoạt hào quang <strong>Đoàn Kết</strong>, và nhấn <strong>[Q]/[E]</strong> tung chiêu tướng!
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowTut(false);
                  onDismissTutorial();
                }}
                className="btn-seal px-3 py-1.5 rounded text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          )}

          {/* Camera nudge arrows on mid-left/mid-right */}
          <div className="flex items-center justify-between px-2 pointer-events-none">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Kéo bản đồ sang trái"
              onClick={() => simRef.current?.panCamera(-180)}
              className="pointer-events-auto btn-bronze p-2 rounded-full opacity-75 hover:opacity-100 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Kéo bản đồ sang phải"
              onClick={() => simRef.current?.panCamera(180)}
              className="pointer-events-auto btn-bronze p-2 rounded-full opacity-75 hover:opacity-100 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* === BOTTOM TACTICAL COMMAND DOCK === */}
          <div className="pointer-events-auto bg-[#1b120c]/96 border-t-2 border-[#8a642c] px-2 py-2 sm:px-3">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {/* Group 1: Hero Skills + Economy */}
              <div className="flex items-center gap-1.5">
                {/* Active Skill [Q] */}
                <button
                  type="button"
                  disabled={!hud.heroAlive || hud.heroActiveCd > 0 || hud.rice < heroDef.active.riceCost}
                  onClick={() => {
                    simRef.current?.triggerHeroSkill('active');
                    setHud(simRef.current?.getHudSnapshot() ?? null);
                  }}
                  className="btn-bronze relative min-w-[68px] sm:min-w-[76px] min-h-[46px] px-2 py-1 rounded-lg flex flex-col items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
                >
                  <span className="text-[11px] font-bold text-[#f2be49] whitespace-nowrap">
                    [Q] Kỹ năng
                  </span>
                  <span className="text-[10px] text-[#e6d5b2] tabular-nums whitespace-nowrap">
                    {hud.heroActiveCd > 0 ? `${hud.heroActiveCd.toFixed(1)}s` : `${heroDef.active.riceCost} Lúa`}
                  </span>
                </button>

                {/* Ultimate [E] */}
                <button
                  type="button"
                  disabled={!hud.heroAlive || hud.heroUltCd > 0 || hud.rice < heroDef.ultimate.riceCost}
                  onClick={() => {
                    simRef.current?.triggerHeroSkill('ultimate');
                    setHud(simRef.current?.getHudSnapshot() ?? null);
                  }}
                  className="btn-seal relative min-w-[72px] sm:min-w-[82px] min-h-[46px] px-2 py-1 rounded-lg flex flex-col items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
                >
                  <span className="text-[11px] font-bold text-[#fff4d6] whitespace-nowrap">
                    [E] Tối thượng
                  </span>
                  <span className="text-[10px] text-[#ffe8ad] tabular-nums whitespace-nowrap">
                    {hud.heroUltCd > 0 ? `${hud.heroUltCd.toFixed(1)}s` : `${heroDef.ultimate.riceCost} Lúa`}
                  </span>
                </button>

                {/* Farmer [F] */}
                <button
                  type="button"
                  disabled={hud.farmerCount >= hud.maxFarmers || hud.farmerCooldown > 0 || hud.rice < FARMER_UNIT.cost}
                  onClick={() => {
                    simRef.current?.spawnFarmer();
                    setHud(simRef.current?.getHudSnapshot() ?? null);
                  }}
                  className="btn-bronze min-w-[68px] min-h-[46px] px-2 py-1 rounded-lg flex flex-col items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
                >
                  <span className="text-[11px] font-bold text-[#f3e6c9] whitespace-nowrap">
                    [F] ND {hud.farmerCount}/{hud.maxFarmers}
                  </span>
                  <span className="text-[10px] text-[#f2be49] tabular-nums whitespace-nowrap">
                    {hud.farmerCooldown > 0 ? `${hud.farmerCooldown.toFixed(1)}s` : `${FARMER_UNIT.cost} Lúa`}
                  </span>
                </button>

                {/* Economy upgrade */}
                <button
                  type="button"
                  disabled={hud.econLevel >= 5 || hud.rice < hud.econUpgradeCost}
                  onClick={() => {
                    simRef.current?.upgradeEconomy();
                    setHud(simRef.current?.getHudSnapshot() ?? null);
                  }}
                  className="btn-bronze min-w-[62px] min-h-[46px] px-2 py-1 rounded-lg flex flex-col items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
                >
                  <span className="text-[11px] font-bold text-[#6ed198] whitespace-nowrap">
                    Kho C{hud.econLevel}
                  </span>
                  <span className="text-[10px] text-[#f2be49] tabular-nums whitespace-nowrap">
                    {hud.econLevel >= 5 ? 'Max' : `${hud.econUpgradeCost} Lúa`}
                  </span>
                </button>
              </div>

              {/* Group 2: 4 Unit Cards [1-4] */}
              <div className="flex items-center gap-1.5">
                {eraUnits.map((u, idx) => {
                  const cd = hud.unitCooldowns[u.id] ?? 0;
                  const canAfford = hud.rice >= u.cost;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={cd > 0 || !canAfford}
                      onClick={() => {
                        simRef.current?.spawnPlayerUnit(u.id);
                        setHud(simRef.current?.getHudSnapshot() ?? null);
                      }}
                      className={`btn-bronze relative min-w-[78px] sm:min-w-[94px] min-h-[46px] px-2 py-1 rounded-lg flex items-center gap-1.5 text-left cursor-pointer disabled:opacity-45 shrink-0 ${
                        canAfford && cd <= 0 ? 'border-[#d99b26]' : ''
                      }`}
                    >
                      <RoleGlyph role={u.role} className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#f3e6c9] whitespace-nowrap">
                          [{idx + 1}] {u.shortName}
                        </div>
                        <div className="text-[10px] font-semibold text-[#f2be49] tabular-nums whitespace-nowrap">
                          {cd > 0 ? `${cd.toFixed(1)}s` : `${u.cost} Lúa`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Group 3: Formation buttons [Z/X/C/V] */}
              <div className="flex items-center gap-1">
                {FORMATION_LIST.map((f) => {
                  const active = hud.formation === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        simRef.current?.setFormation(f.id);
                        setHud(simRef.current?.getHudSnapshot() ?? null);
                      }}
                      className={`min-h-[38px] px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap cursor-pointer border transition-colors shrink-0 ${
                        active
                          ? 'bg-[#b82921] text-[#fcf3dc] border-[#f2be49]'
                          : 'bg-[#2a1e15] text-[#cbb893] border-[#614828] hover:text-[#f3e6c9]'
                      }`}
                    >
                      [{f.key}] {f.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === PAUSE MODAL === */}
      {hud?.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
          <div className="panel-bronze rounded-xl p-6 w-full max-w-sm text-center space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#f2be49]">Tạm Dừng</h2>
            <p className="text-xs text-[#cbb893]">
              Màn {hud.stageId}: {hud.stageName} · Thời gian {formatTime(hud.time)}
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={handlePauseToggle}
                className="btn-seal py-3 rounded-lg text-sm font-bold cursor-pointer"
              >
                Tiếp Tục
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="btn-bronze py-3 rounded-lg text-sm font-bold cursor-pointer"
              >
                Chơi Lại
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="btn-bronze py-3 rounded-lg text-sm font-bold cursor-pointer"
              >
                Về Bản Đồ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === VICTORY / DEFEAT MODAL === */}
      {(hud?.phase === 'victory' || hud?.phase === 'defeat') && lastResult && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
          <div className="panel-bronze rounded-xl p-6 w-full max-w-md text-center space-y-5 border-[#f2be49]">
            <div>
              <h2
                className={`font-display text-3xl font-extrabold ${
                  lastResult.won ? 'text-[#f2be49]' : 'text-[#ff7b6b]'
                }`}
              >
                {lastResult.won ? 'Đại Thắng!' : 'Thất Thủ!'}
              </h2>
              <p className="text-sm text-[#e6d5b2] mt-1">
                Màn {hud.stageId}: {hud.stageName}
              </p>
            </div>

            {lastResult.won && (
              <div className="flex items-center justify-center gap-1.5">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-8 h-8 ${
                      s <= lastResult.stars
                        ? 'fill-[#f2be49] text-[#f2be49]'
                        : 'text-[#4d3c28]'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
              <div className="p-2.5 rounded-lg bg-[#241810] border border-[#6e4f24]">
                <div className="text-[11px] text-[#cbb893]">Thời Gian</div>
                <div className="text-base font-bold text-[#f3e6c9] mt-0.5">
                  {formatTime(lastResult.clearTime)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#241810] border border-[#6e4f24]">
                <div className="text-[11px] text-[#cbb893]">Hạ Gục</div>
                <div className="text-base font-bold text-[#f3e6c9] mt-0.5">
                  {lastResult.kills}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#241810] border border-[#6e4f24]">
                <div className="text-[11px] text-[#cbb893]">Thành Ta</div>
                <div className="text-base font-bold text-[#6ed198] mt-0.5">
                  {Math.round((hud.playerBaseHp / hud.playerBaseMaxHp) * 100)}%
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-5 text-sm font-bold tabular-nums">
              <span className="flex items-center gap-1.5 text-[#f2be49]">
                <GoldIcon className="w-5 h-5" /> +{lastResult.rewardGold} Vàng
              </span>
              {lastResult.rewardGems > 0 && (
                <span className="flex items-center gap-1.5 text-[#63d1b7]">
                  <GemIcon className="w-5 h-5" /> +{lastResult.rewardGems} Ngọc
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              {lastResult.won && stageId < 15 && (
                <button
                  type="button"
                  data-start="true"
                  onClick={() => onNextStage(stageId + 1)}
                  className="btn-seal flex-1 py-3 rounded-lg text-sm font-bold cursor-pointer"
                >
                  Màn Tiếp Theo
                </button>
              )}
              <button
                type="button"
                data-start={!lastResult.won || stageId >= 15 ? 'true' : undefined}
                onClick={handleRestart}
                className="btn-bronze flex-1 py-3 rounded-lg text-sm font-bold cursor-pointer"
              >
                {lastResult.won ? 'Chơi Lại' : 'Thử Lại'}
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="btn-bronze flex-1 py-3 rounded-lg text-sm font-bold cursor-pointer"
              >
                Bản Đồ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
