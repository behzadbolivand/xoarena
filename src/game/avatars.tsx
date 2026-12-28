import React from 'react';
import type { ProfileState } from './types';

export interface AvatarDef {
  id: string;
  nameFa: string;
  bg: string;
  fg: string;
  accent: string;
  pattern: number;
  unlockAchievementId?: string;
  unlockHintFa?: string;
}

export interface AchievementDef {
  id: string;
  titleFa: string;
  descriptionFa: string;
  progress: (stats: ProfileState['stats']) => { current: number; target: number };
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first-win',
    titleFa: 'نخستین پیروزی',
    descriptionFa: 'اولین بازی خود را با موفقیت ببرید.',
    progress: (s) => ({ current: Math.min(1, s.wins), target: 1 }),
  },
  {
    id: 'veteran-5',
    titleFa: 'بازیکن باسابقه',
    descriptionFa: '۵ بازی آفلاین یا دو‌نفره را به پایان برسانید.',
    progress: (s) => ({ current: Math.min(5, s.played), target: 5 }),
  },
  {
    id: 'ai-slayer',
    titleFa: 'شکست‌دهنده هوش مصنوعی',
    descriptionFa: 'حداقل ۱ بار هوش مصنوعی سطح سخت را شکست دهید.',
    progress: (s) => ({ current: Math.min(1, s.aiHardWins), target: 1 }),
  },
  {
    id: 'grand-board',
    titleFa: 'فاتح تخته‌های بزرگ',
    descriptionFa: 'در یکی از تخته‌های ۶×۶، ۹×۹ یا ۱۲×۱۲ پیروز شوید.',
    progress: (s) => ({ current: Math.min(1, s.largeBoardWins), target: 1 }),
  },
  {
    id: 'streak-3',
    titleFa: 'بردهای پیاپی',
    descriptionFa: '۳ پیروزی متوالی بدون شکست یا تساوی ثبت کنید.',
    progress: (s) => ({ current: Math.min(3, s.bestStreak), target: 3 }),
  },
  {
    id: 'master-12',
    titleFa: 'استاد ۱۲×۱۲',
    descriptionFa: 'در تخته ۱۲×۱۲ یک پیروزی کامل با ۱۲ مهره هم‌ردیف به دست آورید.',
    progress: (s) => ({ current: Math.min(1, s.wins12), target: 1 }),
  },
  {
    id: 'tactician-9',
    titleFa: 'استراتژیست ۹×۹',
    descriptionFa: 'در تخته ۹×۹ پیروز شوید.',
    progress: (s) => ({ current: Math.min(1, s.wins9), target: 1 }),
  },
  {
    id: 'challenger-6',
    titleFa: 'چالشگر ۶×۶',
    descriptionFa: 'در تخته ۶×۶ پیروز شوید.',
    progress: (s) => ({ current: Math.min(1, s.wins6), target: 1 }),
  },
];

// 20 consistent flat 2D geometric avatars (no IAP/payments; some unlock via achievements)
export const AVATARS: readonly AvatarDef[] = [
  { id: 'geo-01', nameFa: 'مثلث زرین', bg: '#171717', fg: '#D6B66C', accent: '#FFFFFF', pattern: 0 },
  { id: 'geo-02', nameFa: 'افق آبی', bg: '#1E293B', fg: '#398BFF', accent: '#E2E8F0', pattern: 1 },
  { id: 'geo-03', nameFa: 'حلقه مرجانی', bg: '#2A1D1B', fg: '#FF704F', accent: '#FFE4DC', pattern: 2 },
  { id: 'geo-04', nameFa: 'شبکه عاجی', bg: '#F4F1EA', fg: '#111111', accent: '#D6B66C', pattern: 3 },
  { id: 'geo-05', nameFa: 'مربع سربی', bg: '#27272A', fg: '#E4E4E7', accent: '#D6B66C', pattern: 4 },
  { id: 'geo-06', nameFa: 'ستاره شمال', bg: '#111827', fg: '#60A5FA', accent: '#D6B66C', pattern: 5 },
  { id: 'geo-07', nameFa: 'کمان برنز', bg: '#272017', fg: '#D6B66C', accent: '#FF704F', pattern: 6 },
  { id: 'geo-08', nameFa: 'منشور نقره', bg: '#334155', fg: '#F8FAFC', accent: '#398BFF', pattern: 7 },
  { id: 'geo-09', nameFa: 'خورشید ساده', bg: '#FAF7F0', fg: '#FF704F', accent: '#111111', pattern: 8 },
  { id: 'geo-10', nameFa: 'الماس دوتایی', bg: '#18181B', fg: '#398BFF', accent: '#FF704F', pattern: 9 },
  { id: 'geo-11', nameFa: 'تقاطع کلاسیک', bg: '#FFFFFF', fg: '#111111', accent: '#398BFF', pattern: 10 },
  { id: 'geo-12', nameFa: 'چرخ‌دنده مینیمال', bg: '#1F2937', fg: '#D6B66C', accent: '#93C5FD', pattern: 11 },
  { id: 'geo-13', nameFa: 'هشت‌ضلعی آرام', bg: '#292524', fg: '#F5F5F4', accent: '#D6B66C', pattern: 12 },
  { id: 'geo-14', nameFa: 'هسته هوش', bg: '#0F172A', fg: '#398BFF', accent: '#D6B66C', pattern: 13 },
  {
    id: 'geo-15',
    nameFa: 'نشان پیروزی',
    bg: '#111111',
    fg: '#D6B66C',
    accent: '#FF704F',
    pattern: 14,
    unlockAchievementId: 'first-win',
    unlockHintFa: 'باز شدن با نخستین پیروزی',
  },
  {
    id: 'geo-16',
    nameFa: 'سپر باسابقه',
    bg: '#1A1A1A',
    fg: '#E5E7EB',
    accent: '#D6B66C',
    pattern: 15,
    unlockAchievementId: 'veteran-5',
    unlockHintFa: 'باز شدن با انجام ۵ بازی',
  },
  {
    id: 'geo-17',
    nameFa: 'مغز استراتژیک',
    bg: '#0C192C',
    fg: '#398BFF',
    accent: '#F8FAFC',
    pattern: 16,
    unlockAchievementId: 'ai-slayer',
    unlockHintFa: 'باز شدن با شکست هوش مصنوعی سخت',
  },
  {
    id: 'geo-18',
    nameFa: 'کاوشگر بزرگ',
    bg: '#231C12',
    fg: '#D6B66C',
    accent: '#398BFF',
    pattern: 17,
    unlockAchievementId: 'grand-board',
    unlockHintFa: 'باز شدن با برد در تخته ۶×۶ یا بزرگ‌تر',
  },
  {
    id: 'geo-19',
    nameFa: 'شعله پیاپی',
    bg: '#2D1A16',
    fg: '#FF704F',
    accent: '#D6B66C',
    pattern: 18,
    unlockAchievementId: 'streak-3',
    unlockHintFa: 'باز شدن با ۳ برد متوالی',
  },
  {
    id: 'geo-20',
    nameFa: 'تاج ۱۲×۱۲',
    bg: '#0B0B0B',
    fg: '#D6B66C',
    accent: '#FFFFFF',
    pattern: 19,
    unlockAchievementId: 'master-12',
    unlockHintFa: 'باز شدن با پیروزی در تخته ۱۲×۱۲',
  },
];

export function isAvatarUnlocked(avatar: AvatarDef, unlockedIds: string[]): boolean {
  if (!avatar.unlockAchievementId) return true;
  return unlockedIds.includes(avatar.unlockAchievementId);
}

export const AvatarGlyph: React.FC<{
  avatarId: string;
  size?: number;
  className?: string;
}> = ({ avatarId, size = 44, className = '' }) => {
  const def = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[0];
  const { bg, fg, accent, pattern } = def;

  const renderShape = () => {
    switch (pattern % 10) {
      case 0:
        return (
          <>
            <polygon points="32,12 52,48 12,48" fill="none" stroke={fg} strokeWidth="4" strokeLinejoin="round" />
            <circle cx="32" cy="36" r="5" fill={accent} />
          </>
        );
      case 1:
        return (
          <>
            <line x1="16" y1="16" x2="48" y2="48" stroke={fg} strokeWidth="5" strokeLinecap="round" />
            <line x1="48" y1="16" x2="16" y2="48" stroke={fg} strokeWidth="5" strokeLinecap="round" />
            <circle cx="32" cy="32" r="20" fill="none" stroke={accent} strokeWidth="2.5" opacity="0.5" />
          </>
        );
      case 2:
        return (
          <>
            <circle cx="32" cy="32" r="18" fill="none" stroke={fg} strokeWidth="5" />
            <circle cx="32" cy="32" r="7" fill="none" stroke={accent} strokeWidth="3" />
          </>
        );
      case 3:
        return (
          <>
            <rect x="14" y="14" width="36" height="36" rx="4" fill="none" stroke={fg} strokeWidth="3.5" />
            <line x1="32" y1="14" x2="32" y2="50" stroke={accent} strokeWidth="3" />
            <line x1="14" y1="32" x2="50" y2="32" stroke={accent} strokeWidth="3" />
          </>
        );
      case 4:
        return (
          <>
            <rect x="16" y="16" width="32" height="32" transform="rotate(45 32 32)" fill="none" stroke={fg} strokeWidth="4" />
            <rect x="26" y="26" width="12" height="12" fill={accent} />
          </>
        );
      case 5:
        return (
          <>
            <polygon points="32,10 39,25 54,32 39,39 32,54 25,39 10,32 25,25" fill="none" stroke={fg} strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="32" cy="32" r="4" fill={accent} />
          </>
        );
      case 6:
        return (
          <>
            <path d="M14 44 A18 18 0 0 1 50 44" fill="none" stroke={fg} strokeWidth="5" strokeLinecap="round" />
            <line x1="18" y1="22" x2="46" y2="22" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 7:
        return (
          <>
            <polygon points="32,11 51,22 51,42 32,53 13,42 13,22" fill="none" stroke={fg} strokeWidth="3.5" />
            <line x1="32" y1="11" x2="32" y2="53" stroke={accent} strokeWidth="2.5" opacity="0.7" />
          </>
        );
      case 8:
        return (
          <>
            <circle cx="32" cy="32" r="12" fill="none" stroke={fg} strokeWidth="4.5" />
            <line x1="32" y1="10" x2="32" y2="16" stroke={accent} strokeWidth="3" strokeLinecap="round" />
            <line x1="32" y1="48" x2="32" y2="54" stroke={accent} strokeWidth="3" strokeLinecap="round" />
            <line x1="10" y1="32" x2="16" y2="32" stroke={accent} strokeWidth="3" strokeLinecap="round" />
            <line x1="48" y1="32" x2="54" y2="32" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          </>
        );
      default:
        return (
          <>
            <polygon points="32,12 50,32 32,52 14,32" fill="none" stroke={fg} strokeWidth="4" />
            <line x1="22" y1="22" x2="42" y2="42" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
            <line x1="42" y1="22" x2="22" y2="42" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 rounded-xl ${className}`}
      aria-label={def.nameFa}
      role="img"
    >
      <rect x="0" y="0" width="64" height="64" rx="14" fill={bg} />
      {pattern >= 10 && (
        <rect x="4" y="4" width="56" height="56" rx="11" fill="none" stroke={accent} strokeWidth="1.5" opacity="0.45" />
      )}
      {renderShape()}
    </svg>
  );
};
