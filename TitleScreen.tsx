import { ASSETS } from '../game/data';
import { TitleLockupSvg } from './Icons';

interface TitleScreenProps {
  onStart: () => void;
  onOpenCampaign: () => void;
  onOpenBarracks: () => void;
}

export function TitleScreen({ onStart, onOpenCampaign, onOpenBarracks }: TitleScreenProps) {
  return (
    <div className="relative w-full h-full overflow-hidden bg-[#f2e2bd]">
      {/* Illustrated Dong Ho Key-Art Backdrop */}
      <img
        src={ASSETS.titleBg}
        alt="Bình minh Đông Sơn trên non sông Đại Việt"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-right-bottom"
      />
      {/* Gentle parchment gradient veil ensuring WCAG contrast behind title lockup on desktop and mobile */}
      <div
        className="absolute inset-0 pointer-events-none hidden sm:block"
        style={{
          background:
            'linear-gradient(96deg, rgba(247,232,196,0.93) 0%, rgba(245,226,184,0.74) 40%, rgba(245,226,184,0.12) 72%, rgba(245,226,184,0) 100%)',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none sm:hidden"
        style={{
          background:
            'linear-gradient(180deg, rgba(247,232,196,0.92) 0%, rgba(245,226,184,0.78) 54%, rgba(245,226,184,0.22) 82%, rgba(28,17,11,0.72) 100%)',
        }}
      />

      {/* Asymmetric left-third title & actions matching calm negative space */}
      <main className="relative z-10 flex flex-col justify-between h-full px-6 py-8 sm:px-14 sm:py-12 max-w-2xl">
        <div className="pt-2 sm:pt-8">
          <TitleLockupSvg />

          <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-3.5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="btn-seal px-8 py-3.5 rounded-lg text-base sm:text-lg font-bold tracking-wide cursor-pointer whitespace-nowrap"
            >
              Chơi Ngay
            </button>
            <button
              type="button"
              onClick={onOpenCampaign}
              className="btn-bronze px-6 py-3.5 rounded-lg text-sm sm:text-base font-semibold cursor-pointer whitespace-nowrap"
            >
              Chiến Dịch
            </button>
            <button
              type="button"
              onClick={onOpenBarracks}
              className="btn-bronze px-6 py-3.5 rounded-lg text-sm sm:text-base font-semibold cursor-pointer whitespace-nowrap"
            >
              Doanh Trại
            </button>
          </div>
        </div>

        {/* Single flat borderless inline control hint */}
        <p className="text-xs sm:text-sm font-medium text-[#f5e7c6] sm:text-[#2d1c10]/90 tracking-tight">
          <span className="sm:hidden">Chạm nút để gọi quân, kích hoạt kỹ năng tướng và đổi đội hình</span>
          <span className="hidden sm:inline">1-4 Gọi Quân · Q/E Kỹ Năng Tướng · Z/X/C/V Đội Hình · F Nông Dân · P Tạm Dừng</span>
        </p>
      </main>
    </div>
  );
}
