import { UnitRole } from '../game/types';

export function BronzeDrumMark({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#2c1e12" stroke="#d99b26" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#a67224" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#f2be49" strokeWidth="1.5" />
      {/* 12-ray Dong Son star */}
      {Array.from({ length: 12 }).map((_, i) => {
        const ang = (i * Math.PI * 2) / 12;
        const x1 = 32 + Math.cos(ang) * 5;
        const y1 = 32 + Math.sin(ang) * 5;
        const x2 = 32 + Math.cos(ang) * 16;
        const y2 = 32 + Math.sin(ang) * 16;
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f2be49" strokeWidth="2.2" strokeLinecap="round" />;
      })}
      <circle cx="32" cy="32" r="6" fill="#f2be49" stroke="#2c1e12" strokeWidth="1.5" />
    </svg>
  );
}

export function TitleLockupSvg() {
  return (
    <div className="flex flex-col items-start">
      <div className="flex items-center gap-3.5 mb-2">
        <BronzeDrumMark className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
        <svg
          viewBox="0 0 360 28"
          className="w-44 sm:w-56 h-auto"
          aria-hidden="true"
        >
          <path d="M0 14 H110" stroke="#7d4a18" strokeWidth="2" />
          <path d="M122 14 L134 5 L146 14 L134 23 Z" fill="#b82921" stroke="#421c0c" strokeWidth="1.5" />
          <path d="M158 14 H280" stroke="#7d4a18" strokeWidth="2" />
        </svg>
      </div>
      <h1
        className="font-display font-extrabold tracking-tight leading-[0.98] text-[#24130b]"
        style={{
          fontSize: 'clamp(2.5rem, 6.2vw, 4.75rem)',
          textShadow: '0 2px 0 rgba(252, 238, 200, 0.85), 0 8px 24px rgba(138, 92, 32, 0.22)',
          textWrap: 'balance',
        }}
      >
        Đại Việt
        <span className="block text-[#a8231b]">Chiến Ký</span>
      </h1>
      <p className="mt-3 text-sm sm:text-base font-medium text-[#3b2617] max-w-md leading-snug">
        Thống lĩnh ba quân qua ba thời đại hào hùng: Hùng Vương, Hai Bà Trưng và Nhà Trần.
      </p>
    </div>
  );
}

export function RiceIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 21V8" stroke="#f2be49" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 14C8.5 14 6.5 11.5 6.5 9C9 9 11.5 10.5 12 14Z" fill="#f2be49" stroke="#3b2610" strokeWidth="1.2" />
      <path d="M12 14C15.5 14 17.5 11.5 17.5 9C15 9 12.5 10.5 12 14Z" fill="#e0a62f" stroke="#3b2610" strokeWidth="1.2" />
      <path d="M12 9.5C9.2 9 7.8 6.8 8 4.2C10.5 4.8 12 6.8 12 9.5Z" fill="#f7cf6a" stroke="#3b2610" strokeWidth="1.2" />
      <path d="M12 9.5C14.8 9 16.2 6.8 16 4.2C13.5 4.8 12 6.8 12 9.5Z" fill="#f2be49" stroke="#3b2610" strokeWidth="1.2" />
    </svg>
  );
}

export function GoldIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#e8ae32" stroke="#3d240b" strokeWidth="1.8" />
      <rect x="9" y="9" width="6" height="6" fill="#2c1d10" stroke="#784d14" strokeWidth="1" />
    </svg>
  );
}

export function GemIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2L20 9L12 22L4 9L12 2Z" fill="#3da68e" stroke="#183830" strokeWidth="1.6" />
      <path d="M12 2L16 9L12 22L8 9L12 2Z" fill="#63d1b7" opacity="0.65" />
    </svg>
  );
}

export function RoleGlyph({ role, className = 'w-6 h-6' }: { role: UnitRole; className?: string }) {
  if (role === 'farmer') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M3 16L12 5L21 16Z" fill="#e6c989" stroke="#2c1e12" strokeWidth="1.8" />
        <path d="M6 16H18" stroke="#8a622a" strokeWidth="2" />
      </svg>
    );
  }
  if (role === 'melee') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M5 19L16 8" stroke="#d99b26" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M14 5L20 4L19 10Z" fill="#e8e2d5" stroke="#24160e" strokeWidth="1.5" />
        <path d="M7 15L9 17" stroke="#b82921" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (role === 'ranged') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path d="M7 5C14 8 14 16 7 19" fill="none" stroke="#c99335" strokeWidth="2.4" />
        <path d="M7 5L7 19" stroke="#f3e6c9" strokeWidth="1.2" />
        <path d="M4 12H19" stroke="#f3e6c9" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 9L20 12L16 15Z" fill="#d93b30" />
      </svg>
    );
  }
  if (role === 'defense') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#c98a2e" stroke="#24160e" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="#6e4414" stroke="#f2be49" strokeWidth="1.2" />
      </svg>
    );
  }
  // special / hero / boss
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2L15 9L22 10L16.8 14.8L18.2 22L12 18.2L5.8 22L7.2 14.8L2 10L9 9L12 2Z" fill="#f2be49" stroke="#3b1a0c" strokeWidth="1.5" />
    </svg>
  );
}
