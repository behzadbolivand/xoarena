import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  ClipboardCheck,
  Cpu,
  History,
  Lock,
  LogOut,
  Menu,
  Play,
  Power,
  RotateCcw,
  Shield,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { AuditReportView } from './components/AuditReportView';
import { GameBoardView } from './components/GameBoardView';
import { MarkGlyph } from './components/MarkGlyph';
import { OnlineScreenCard } from './components/OnlineScreenCard';
import { ReconnectSimulatorView } from './components/ReconnectSimulatorView';
import { arenaAudio } from './game/audio';
import { ACHIEVEMENTS, AvatarGlyph, AVATARS, isAvatarUnlocked } from './game/avatars';
import { applyMove, computeAiMove, createMatch } from './game/engine';
import {
  clearAllLocalData,
  DEFAULT_AUDIO,
  DEFAULT_PROFILE,
  loadAudio,
  loadHistory,
  loadProfile,
  loadTheme,
  saveAudio,
  saveHistory,
  saveProfile,
  saveTheme,
} from './game/storage';
import {
  ALL_SCREENS,
  ALLOWED_BOARD_SIZES,
  type AudioSettings,
  type BoardSize,
  type Difficulty,
  type GameMode,
  type MatchResultSummary,
  type MatchState,
  type ProfileState,
  type ScreenId,
  type ThemeId,
} from './game/types';

const THEME_OPTIONS: Array<{ id: ThemeId; nameFa: string; descFa: string; swatch: string[]; }> = [
  { id: 'classic', nameFa: 'کلاسیک', descFa: 'سفید، مشکی و طلایی', swatch: ['#FFFFFF', '#111111', '#D6B66C'] },
  { id: 'dark', nameFa: 'تاریک', descFa: 'ذغالی، سفید و طلایی', swatch: ['#171717', '#FFFFFF', '#D6B66C'] },
  { id: 'black-gold', nameFa: 'مشکی و طلایی', descFa: 'مشکی عمیق و طلایی', swatch: ['#111111', '#D6B66C', '#F7EFE0'] },
];

const GROUP_LABEL_FA: Record<string, string> = {
  auth: 'ورود و حساب',
  play: 'بازی و مسابقه',
  social: 'دوستان و اتاق‌ها',
  profile: 'پروفایل و دستاورد',
  system: 'تنظیمات و اتصال',
};

const SIZE_COPY_FA: Record<BoardSize, string> = {
  3: 'سریع و تاکتیکی (۳ در یک ردیف)',
  6: 'چالش میانی (۶ در یک ردیف)',
  9: 'استراتژیک بزرگ (۹ در یک ردیف)',
  12: 'میدان حرفه‌ای (۱۲ در یک ردیف)',
};

const DIFF_LABEL_FA: Record<Difficulty, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'سخت',
};

function computeNextAchievements(profile: ProfileState): string[] {
  const unlocked = new Set(profile.unlockedAchievementIds);
  for (const ach of ACHIEVEMENTS) {
    const p = ach.progress(profile.stats);
    if (p.current >= p.target) unlocked.add(ach.id);
  }
  return Array.from(unlocked);
}

export default function App() {
  const [theme, setTheme] = useState<ThemeId>(() => loadTheme());
  const [audio, setAudio] = useState<AudioSettings>(() => loadAudio());
  const [profile, setProfile] = useState<ProfileState>(() => loadProfile());
  const [history, setHistory] = useState<MatchResultSummary[]>(() => loadHistory());

  const [screen, setScreen] = useState<ScreenId>('main-menu');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Offline setup options
  const [setupSize, setSetupSize] = useState<BoardSize>(3);
  const [setupMode, setSetupMode] = useState<GameMode>('vs-ai');
  const [setupDifficulty, setSetupDifficulty] = useState<Difficulty>('hard');
  const [setupPlayer2Name, setSetupPlayer2Name] = useState('بازیکن ۲');
  const [earlyDrawEnabled, setEarlyDrawEnabled] = useState(true);

  // Active match & race-free AI scheduling
  const [match, setMatch] = useState<MatchState | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [lastUnlockedNames, setLastUnlockedNames] = useState<string[]>([]);
  const aiTimerRef = useRef<number | null>(null);
  const matchIdRef = useRef<string | null>(null);
  const recordedMatchIdsRef = useRef<Set<string>>(new Set());

  // Local history filter & dialogs
  const [historySizeFilter, setHistorySizeFilter] = useState<BoardSize | 'all'>('all');
  const [phoneInput, setPhoneInput] = useState('');
  const [smsCodeInput, setSmsCodeInput] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [pendingInviteQueue, setPendingInviteQueue] = useState<string[]>([
    'دعوت‌نامه مسدودشده (آریا — بازی ۶×۶)',
  ]);
  const [activeMatchBlocksInvites, setActiveMatchBlocksInvites] = useState(true);
  const [toastFa, setToastFa] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<'none' | 'delete-data' | 'logout' | 'exit'>('none');
  const [exitedNotice, setExitedNotice] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.displayName);

  const showToast = useCallback((msg: string) => {
    setToastFa(msg);
  }, []);

  useEffect(() => {
    if (!toastFa) return;
    const t = window.setTimeout(() => setToastFa(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastFa]);

  // Apply & persist theme immediately
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark' || theme === 'black-gold') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Sync & persist audio engine settings
  useEffect(() => {
    arenaAudio.updateSettings(audio);
    saveAudio(audio);
  }, [audio]);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Cleanup any pending AI timer on unmount
  useEffect(() => {
    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
      }
    };
  }, []);

  const cancelAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    setIsAiThinking(false);
  }, []);

  const navigate = useCallback(
    (next: ScreenId) => {
      arenaAudio.unlock();
      arenaAudio.playTap();
      setScreen(next);
      setDrawerOpen(false);
      setExitedNotice(false);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  // Record finished match idempotently once into local history + stats + achievements
  const finalizeLocalMatch = useCallback(
    (finished: MatchState) => {
      if (finished.status === 'playing') return;
      if (recordedMatchIdsRef.current.has(finished.matchId)) return;
      recordedMatchIdsRef.current.add(finished.matchId);

      const winnerPlayer =
        finished.winnerSlot !== null ? finished.players[finished.winnerSlot] : null;
      const summary: MatchResultSummary = {
        id: finished.matchId,
        size: finished.size,
        mode: finished.mode,
        difficulty: finished.mode === 'vs-ai' ? finished.difficulty : null,
        status: finished.status,
        winnerName: winnerPlayer ? winnerPlayer.name : null,
        winnerMark: finished.winnerMark,
        player0Name: finished.players[0].name,
        player0Mark: finished.players[0].mark,
        player1Name: finished.players[1].name,
        player1Mark: finished.players[1].mark,
        movesCount: finished.moveHistory.length,
        drawReason: finished.drawReason,
        endedAt: finished.endedAt ?? Date.now(),
        durationMs: Math.max(0, (finished.endedAt ?? Date.now()) - finished.startedAt),
        isLocalOnly: true,
      };

      setHistory((prev) => [summary, ...prev]);

      setProfile((prev) => {
        const nextStats = { ...prev.stats };
        nextStats.played += 1;

        if (finished.status === 'draw') {
          nextStats.draws += 1;
          nextStats.currentStreak = 0;
        } else if (finished.winnerSlot === 0) {
          nextStats.wins += 1;
          nextStats.currentStreak += 1;
          nextStats.bestStreak = Math.max(nextStats.bestStreak, nextStats.currentStreak);
          if (finished.mode === 'vs-ai' && finished.difficulty === 'hard') {
            nextStats.aiHardWins += 1;
          }
          if (finished.size >= 6) nextStats.largeBoardWins += 1;
          if (finished.size === 3) nextStats.wins3 += 1;
          if (finished.size === 6) nextStats.wins6 += 1;
          if (finished.size === 9) nextStats.wins9 += 1;
          if (finished.size === 12) nextStats.wins12 += 1;
        } else {
          nextStats.losses += 1;
          nextStats.currentStreak = 0;
        }

        const prevUnlocked = new Set(prev.unlockedAchievementIds);
        const nextUnlocked = computeNextAchievements({ ...prev, stats: nextStats });
        const newlyEarned = nextUnlocked
          .filter((id) => !prevUnlocked.has(id))
          .map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.titleFa ?? id);
        if (newlyEarned.length > 0) {
          setLastUnlockedNames(newlyEarned);
        }
        return {
          ...prev,
          stats: nextStats,
          unlockedAchievementIds: nextUnlocked,
        };
      });

      if (finished.status === 'win') {
        arenaAudio.playWin();
      } else {
        arenaAudio.playDraw();
      }
    },
    []
  );

  // Schedule AI turn cleanly with matchId race-condition protection
  useEffect(() => {
    if (!match || match.status !== 'playing') {
      cancelAiTimer();
      return;
    }
    const active = match.players[match.currentPlayerSlot];
    if (!active.isAI) return;

    const scheduledMatchId = match.matchId;
    setIsAiThinking(true);
    const delayMs = match.size === 3 ? 340 : 280;

    aiTimerRef.current = window.setTimeout(() => {
      if (matchIdRef.current !== scheduledMatchId) return;
      setMatch((prev) => {
        if (!prev || prev.matchId !== scheduledMatchId || prev.status !== 'playing') return prev;
        const curr = prev.players[prev.currentPlayerSlot];
        if (!curr.isAI) return prev;
        const aiCell = computeAiMove(prev, prev.difficulty);
        if (aiCell < 0) return prev;
        const res = applyMove(prev, aiCell, prev.currentPlayerSlot);
        if (!res.ok) return prev;
        arenaAudio.playPlaceMark(curr.mark);
        if (res.state.status !== 'playing') {
          window.setTimeout(() => finalizeLocalMatch(res.state), 0);
        }
        return res.state;
      });
      setIsAiThinking(false);
      aiTimerRef.current = null;
    }, delayMs);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [match, cancelAiTimer, finalizeLocalMatch]);

  const startNewMatch = useCallback(
    (overrides?: { size?: BoardSize; mode?: GameMode; difficulty?: Difficulty }) => {
      arenaAudio.unlock();
      cancelAiTimer();
      setLastUnlockedNames([]);

      const size = overrides?.size ?? setupSize;
      const mode = overrides?.mode ?? setupMode;
      const difficulty = overrides?.difficulty ?? setupDifficulty;
      const fresh = createMatch({
        size,
        mode,
        difficulty,
        earlyDrawEnabled,
        player0Name: profile.displayName || 'شما',
        player0AvatarId: profile.avatarId,
        player1Name: mode === 'vs-ai' ? `هوش مصنوعی (${DIFF_LABEL_FA[difficulty]})` : setupPlayer2Name || 'بازیکن ۲',
        player1AvatarId: mode === 'vs-ai' ? 'geo-14' : 'geo-05',
      });

      matchIdRef.current = fresh.matchId;
      setMatch(fresh);
      setSetupSize(size);
      setSetupMode(mode);
      setSetupDifficulty(difficulty);
      setScreen('game-board');
      setDrawerOpen(false);
      showToast(
        `شروع بازی ${size}×${size} · شروع‌کننده تصادفی: ${fresh.players[fresh.startingPlayerSlot].name} (${fresh.players[fresh.startingPlayerSlot].mark})`
      );
    },
    [cancelAiTimer, earlyDrawEnabled, profile.avatarId, profile.displayName, setupDifficulty, setupMode, setupPlayer2Name, setupSize, showToast]
  );

  const handleCellClick = useCallback(
    (cellIndex: number) => {
      arenaAudio.unlock();
      setMatch((prev) => {
        if (!prev) return prev;
        if (prev.status !== 'playing') {
          arenaAudio.playInvalid();
          return prev;
        }
        const curr = prev.players[prev.currentPlayerSlot];
        if (curr.isAI) return prev;

        const res = applyMove(prev, cellIndex, prev.currentPlayerSlot);
        if (!res.ok) {
          arenaAudio.playInvalid();
          return prev;
        }

        arenaAudio.playPlaceMark(curr.mark);
        if (res.state.status !== 'playing') {
          window.setTimeout(() => finalizeLocalMatch(res.state), 0);
        }
        return res.state;
      });
    },
    [finalizeLocalMatch]
  );

  const filteredHistory = useMemo(() => {
    if (historySizeFilter === 'all') return history;
    return history.filter((h) => h.size === historySizeFilter);
  }, [history, historySizeFilter]);

  const winRate =
    profile.stats.played > 0
      ? Math.round((profile.stats.wins / profile.stats.played) * 100)
      : 0;

  const groupedScreens = useMemo(() => {
    const groups: Record<string, typeof ALL_SCREENS[number][]> = {};
    for (const s of ALL_SCREENS) {
      if (!groups[s.group]) groups[s.group] = [];
      groups[s.group].push(s);
    }
    return groups;
  }, []);

  const currentScreenMeta = ALL_SCREENS.find((s) => s.id === screen);

  const renderScreenContent = () => {
    if (exitedNotice) {
      return (
        <div className="max-w-lg mx-auto py-16 text-center space-y-4 animate-panel">
          <Power className="w-10 h-10 mx-auto text-[var(--text-secondary)]" />
          <h2 className="text-2xl font-bold">خروج از برنامه (شبیه‌سازی نسخه وب)</h2>
          <p className="text-sm text-[var(--text-secondary)] leading-7">
            در نسخه اندروید این دکمه <span className="font-mono-ltr">finishAffinity()</span> را فراخوانی می‌کند و از برنامه خارج می‌شود، بدون اینکه حساب کاربری شما پاک یا از سیستم خارج (Logout) شود.
          </p>
          <button
            type="button"
            onClick={() => {
              setExitedNotice(false);
              setScreen('main-menu');
            }}
            className="px-5 py-2.5 text-sm font-semibold rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            بازگشت به XO ARENA
          </button>
        </div>
      );
    }

    switch (screen) {
      // 1. Welcome
      case 'welcome':
        return (
          <div className="max-w-3xl mx-auto py-10 space-y-8 animate-panel">
            <div className="space-y-4">
              <div className="font-brand text-4xl sm:text-5xl font-extrabold tracking-tight">
                XO <span style={{ color: 'var(--accent-strong)' }}>ARENA</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
                آرنای دوز استراتژیک در چهار اندازه استاندارد: ۳×۳، ۶×۶، ۹×۹ و ۱۲×۱۲
              </h1>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-7 max-w-2xl">
                طراحی‌شده به‌صورت صددرصد فارسی و راست‌به‌چپ با منطق دقیق N در یک ردیف، هوش مصنوعی مینیمکس در ۳×۳، جستجوی هیوریستیک سریع در تخته‌های بزرگ، سه تم ماندگار و ماشین حالت ۱۵ ثانیه‌ای قطع اتصال.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => startNewMatch({ size: 3, mode: 'vs-ai', difficulty: 'hard' })}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <Play className="w-4 h-4" />
                شروع سریع به‌عنوان مهمان
              </button>
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="px-6 py-3 text-sm font-semibold rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)] cursor-pointer"
              >
                ورود یا ثبت‌نام
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[var(--border)]">
              {ALLOWED_BOARD_SIZES.map((s) => (
                <div key={s} className="space-y-1">
                  <div className="text-lg font-bold tabular-nums">{s}×{s}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{s} در یک ردیف</div>
                </div>
              ))}
            </div>
          </div>
        );

      // 2. Auth hub
      case 'auth':
        return (
          <div className="max-w-2xl space-y-6 animate-panel">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold">ثبت‌نام و ورود</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                بازی آفلاین بدون نیاز به حساب کاربری در دسترس است. برای رقابت آنلاین و رده‌بندی جهانی، احراز هویت واقعی سمت سرور لازم است.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => navigate('google-auth')}
                className="p-4 text-right rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">ورود با حساب گوگل</div>
                <div className="text-xs text-[var(--text-secondary)]">اتصال Firebase Auth (نیازمند پیکربندی)</div>
              </button>
              <button
                type="button"
                onClick={() => navigate('phone-auth')}
                className="p-4 text-right rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">ورود با شماره موبایل و پیامک</div>
                <div className="text-xs text-[var(--text-secondary)]">SMS OTP واقعی (نیازمند کلید سرویس)</div>
              </button>
              <button
                type="button"
                onClick={() => navigate('account-recovery')}
                className="p-4 text-right rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">بازیابی حساب کاربری</div>
                <div className="text-xs text-[var(--text-secondary)]">انتقال و بازیابی اطلاعات متصل</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfile((p) => ({ ...p, isGuest: true }));
                  navigate('offline-setup');
                }}
                className="p-4 text-right rounded-2xl border border-[var(--accent)] bg-[var(--cell-last)] space-y-1 cursor-pointer"
              >
                <div className="font-semibold text-sm">ادامه به‌عنوان مهمان (آفلاین)</div>
                <div className="text-xs text-[var(--text-secondary)]">فعال و آماده بازی فوری بدون اینترنت</div>
              </button>
            </div>
          </div>
        );

      // 3. Google Auth
      case 'google-auth':
        return (
          <OnlineScreenCard
            titleFa="ورود با حساب گوگل"
            subtitleFa="اتصال رسمی Google Credential Manager و Firebase Authentication برای ورود و ارتقای حساب مهمان."
            contractItems={[
              'ارتقای امن مهمان به حساب دائمی با linkWithCredential بدون حذف تاریخچه محلی.',
              'عدم قرار دادن هیچ کلید Admin SDK یا Secret داخل کلاینت.',
              'نیازمند ثبت SHA-1 / SHA-256 و google-services.json در کنسول Firebase.',
            ]}
            primaryLabel="بازگشت به بازی آفلاین"
            onPrimary={() => navigate('offline-setup')}
          />
        );

      // 4. Phone Auth
      case 'phone-auth':
        return (
          <OnlineScreenCard
            titleFa="ورود با شماره موبایل"
            subtitleFa="ارسال کد تأیید یک‌بارمصرف واقعی از طریق Firebase Phone Auth / سرویس SMS سمت سرور."
            contractItems={[
              'اعتبارسنجی فرمت E.164 و محدودیت نرخ درخواست (Rate Limit) سمت سرور.',
              'اتصال شماره به حساب مهمان فعلی در صورت درخواست کاربر.',
            ]}
            primaryLabel="مشاهده صفحه تأیید پیامک"
            onPrimary={() => navigate('sms-verify')}
          >
            <div className="space-y-2">
              <label className="block text-xs font-semibold">شماره موبایل (نمونه رابط کاربری)</label>
              <input
                type="tel"
                dir="ltr"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+98 912 000 0000"
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-sm text-left"
              />
              <p className="text-[11px] text-[var(--text-secondary)]">
                هیچ پیامک جعلی یا کد ساختگی در این محیط ارسال نمی‌شود.
              </p>
            </div>
          </OnlineScreenCard>
        );

      // 5. SMS Verification
      case 'sms-verify':
        return (
          <OnlineScreenCard
            titleFa="تأیید کد پیامکی (OTP)"
            subtitleFa="ورود کد ۶ رقمی ارسال‌شده توسط سرویس SMS واقعی برای تکمیل احراز هویت."
            contractItems={[
              'بررسی انقضای توکن و تعداد دفعات تلاش اشتباه سمت سرور.',
              'جلوگیری از ورود بدون تأیید واقعی کد پیامکی.',
            ]}
            primaryLabel="بازگشت به ورود"
            onPrimary={() => navigate('auth')}
          >
            <div className="space-y-2">
              <label className="block text-xs font-semibold">کد ۶ رقمی پیامکی</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                dir="ltr"
                value={smsCodeInput}
                onChange={(e) => setSmsCodeInput(e.target.value.replace(/\D/g, ''))}
                placeholder="------"
                className="w-48 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-lg tracking-[0.4em] text-center font-mono-ltr"
              />
            </div>
          </OnlineScreenCard>
        );

      // 6. Account Recovery
      case 'account-recovery':
        return (
          <OnlineScreenCard
            titleFa="بازیابی حساب کاربری"
            subtitleFa="بازیابی دسترسی از طریق ایمیل متصل یا تأیید مجدد شماره موبایل در سرور."
            contractItems={[
              'تمام توکن‌های بازیابی کوتاه‌عمر و یک‌بارمصرف در Firebase Auth صادر می‌شوند.',
              'پاکسازی نشست‌های مشکوک پیشین پس از بازیابی موفق.',
            ]}
            primaryLabel="بازگشت به منوی اصلی"
            onPrimary={() => navigate('main-menu')}
          >
            <div className="space-y-2">
              <label className="block text-xs font-semibold">ایمیل یا شماره ثبت‌شده</label>
              <input
                type="text"
                dir="ltr"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-sm text-left"
              />
            </div>
          </OnlineScreenCard>
        );

      // 7. Main Menu (Focal Anchor)
      case 'main-menu':
        return (
          <div className="space-y-8 animate-panel">
            {/* Hero split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span>۳×۳ تا ۱۲×۱۲</span>
                  <span aria-hidden="true">·</span>
                  <span>فارسی راست‌به‌چپ</span>
                  <span aria-hidden="true">·</span>
                  <span>قانون سخت‌گیرانه N در یک ردیف</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">
                  آماده نبرد استراتژیک در{' '}
                  <span className="font-brand" style={{ color: 'var(--accent-strong)' }}>
                    XO ARENA
                  </span>
                </h1>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-7 max-w-xl">
                  منطق برد، جلوگیری از تساوی بی‌پایان در ۱۲×۱۲، هوش مصنوعی مینیمکس دقیق و ماشین حالت ۱۵ ثانیه‌ای قطع اتصال همگی بررسی، اصلاح و به‌صورت زنده قابل آزمایش هستند.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => startNewMatch()}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-xl cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Play className="w-4 h-4" />
                    شروع بازی ({setupSize}×{setupSize})
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('offline-setup')}
                    className="px-5 py-3 text-sm font-semibold rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)] cursor-pointer whitespace-nowrap"
                  >
                    تنظیمات بازی آفلاین
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('audit')}
                    className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer whitespace-nowrap"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    ممیزی و تست زنده موتور
                  </button>
                </div>
              </div>

              {/* Clean geometric preview board (non-3D) */}
              <div className="lg:col-span-5 flex items-center justify-center">
                <div className="w-full max-w-xs aspect-square rounded-2xl border border-[var(--border)] bg-[var(--board-bg)] p-5 grid grid-cols-3 grid-rows-3 gap-2.5" dir="ltr">
                  {(['X', null, 'O', null, 'X', null, 'O', null, 'X'] as const).map((m, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => startNewMatch({ size: 3, mode: 'vs-ai', difficulty: 'hard' })}
                      className={`rounded-xl border flex items-center justify-center p-3 transition-colors cursor-pointer ${
                        i === 0 || i === 4 || i === 8
                          ? 'border-[var(--accent)] bg-[var(--cell-win)]'
                          : 'border-[var(--border)] bg-[var(--cell-bg)] hover:bg-[var(--cell-hover)]'
                      }`}
                      aria-label="شروع بازی ۳×۳"
                    >
                      {m && <MarkGlyph mark={m} />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 4 Strict Modes quick-launch strip */}
            <section className="space-y-3 pt-4 border-t border-[var(--border)]">
              <h2 className="text-base font-bold">انتخاب مستقیم حالت بازی (فقط ۴ حالت رسمی)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {ALLOWED_BOARD_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => startNewMatch({ size: s })}
                    className="p-4 text-right rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-extrabold tabular-nums">
                        {s}×{s}
                      </span>
                      <Play className="w-4 h-4 text-[var(--text-secondary)]" />
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">{SIZE_COPY_FA[s]}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* Quick Stats + Theme Selector Row */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
              <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">بازی‌های انجام‌شده</div>
                  <div className="text-xl font-bold mt-1">{profile.stats.played}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">درصد برد</div>
                  <div className="text-xl font-bold mt-1">{winRate}٪</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">بهترین برد پیاپی</div>
                  <div className="text-xl font-bold mt-1">{profile.stats.bestStreak}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">دستاوردها</div>
                  <div className="text-xl font-bold mt-1">
                    {profile.unlockedAchievementIds.length}/{ACHIEVEMENTS.length}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">تغییر آنی تم (ذخیره خودکار)</div>
                <div className="grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheme(t.id)}
                      className={`px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                        theme === t.id
                          ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                          : 'border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--cell-hover)]'
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        {t.swatch.map((c) => (
                          <span
                            key={c}
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                      <span className="whitespace-nowrap">{t.nameFa}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        );

      // 8. New Game
      case 'new-game':
        return (
          <div className="max-w-2xl space-y-6 animate-panel">
            <h2 className="text-2xl font-bold">بازی جدید</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => navigate('offline-setup')}
                className="p-6 text-right rounded-2xl border border-[var(--accent)] bg-[var(--surface-elevated)] space-y-2 cursor-pointer"
              >
                <Cpu className="w-6 h-6" style={{ color: 'var(--accent-strong)' }} />
                <div className="text-lg font-bold">بازی آفلاین و هوش مصنوعی</div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  دو‌نفره روی یک دستگاه یا در برابر هوش مصنوعی (آسان، متوسط، سخت). بدون نیاز به اینترنت و بدون تغییر رده‌بندی آنلاین.
                </p>
              </button>
              <button
                type="button"
                onClick={() => navigate('online-setup')}
                className="p-6 text-right rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] space-y-2 cursor-pointer"
              >
                <Users className="w-6 h-6 text-[var(--text-secondary)]" />
                <div className="text-lg font-bold">بازی آنلاین و اتاق خصوصی</div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  رقابت دو‌نفره با سرور مرجع، مهلت اتصال مجدد ۱۵ ثانیه و حداکثر یک بازی فعال هم‌زمان.
                </p>
              </button>
            </div>
          </div>
        );

      // 9. Offline Setup
      case 'offline-setup':
        return (
          <div className="max-w-2xl space-y-6 animate-panel">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold">تنظیمات بازی آفلاین</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                شروع‌کننده و تخصیص نماد X / O در هر مسابقه به‌صورت کاملاً تصادفی انتخاب می‌شود.
              </p>
            </div>

            {/* Mode */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">نوع مسابقه</div>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                <button
                  type="button"
                  onClick={() => setSetupMode('vs-ai')}
                  className={`py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    setupMode === 'vs-ai'
                      ? 'bg-[var(--surface-elevated)] border border-[var(--accent)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  در برابر هوش مصنوعی
                </button>
                <button
                  type="button"
                  onClick={() => setSetupMode('local-2p')}
                  className={`py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    setupMode === 'local-2p'
                      ? 'bg-[var(--surface-elevated)] border border-[var(--accent)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  دو‌نفره محلی
                </button>
              </div>
            </div>

            {/* Strict 4 board sizes */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">اندازه صفحه (فقط ۴ حالت استاندارد)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ALLOWED_BOARD_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSetupSize(s)}
                    className={`p-3 rounded-xl border text-center space-y-1 cursor-pointer transition-colors ${
                      setupSize === s
                        ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)]'
                    }`}
                  >
                    <div className="text-base font-extrabold tabular-nums">{s}×{s}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{s} هم‌ردیف</div>
                  </button>
                ))}
              </div>
            </div>

            {/* AI Difficulty or Player 2 name */}
            {setupMode === 'vs-ai' ? (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">سطح هوش مصنوعی</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSetupDifficulty(d)}
                      className={`py-2.5 rounded-xl border text-sm font-semibold cursor-pointer ${
                        setupDifficulty === d
                          ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                          : 'border-[var(--border)] bg-[var(--surface)]'
                      }`}
                    >
                      {DIFF_LABEL_FA[d]}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  در تخته ۳×۳ سطح سخت از Minimax دقیق با هرس Alpha-Beta استفاده می‌کند (بدون باخت). در تخته‌های بزرگ‌تر از جستجوی محدود و ارزیابی خطوط باز بهره می‌برد.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">نام بازیکن دوم</label>
                <input
                  type="text"
                  value={setupPlayer2Name}
                  onChange={(e) => setSetupPlayer2Name(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-sm"
                />
              </div>
            )}

            {/* Early dead-board draw toggle */}
            <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold">تشخیص تساوی زودهنگام ریاضی</div>
                <div className="text-xs text-[var(--text-secondary)]">
                  در تخته‌های ۶×۶، ۹×۹ و ۱۲×۱۲ هرگاه تمام خطوط برد ممکن توسط دو طرف مسدود شوند، بازی فوراً مساوی اعلام می‌شود تا حرکت اضافه انجام نشود.
                </div>
              </div>
              <input
                type="checkbox"
                checked={earlyDrawEnabled}
                onChange={(e) => setEarlyDrawEnabled(e.target.checked)}
                className="w-4 h-4 mt-1 accent-[#D6B66C]"
              />
            </label>

            <button
              type="button"
              onClick={() => startNewMatch()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 text-sm font-semibold rounded-xl cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Play className="w-4 h-4" />
              شروع مسابقه
            </button>
          </div>
        );

      // 10. Online Setup
      case 'online-setup':
        return (
          <OnlineScreenCard
            titleFa="تنظیمات بازی آنلاین"
            subtitleFa="مسابقه دو‌نفره با تاییدیه سرور، رده‌بندی واقعی و مهلت دقیق ۱۵ ثانیه برای اتصال مجدد."
            contractItems={[
              'حداکثر ۲ بازیکن در هر مسابقه و حداکثر ۱ بازی آنلاین فعال برای هر حساب.',
              'هر دعوت‌نامه ورودی در حین بازی فعال، مسدود و تا پایان بازی در صف انتظار نگه داشته می‌شود.',
              'اعتبارسنجی نوبت، خانه پر و تشخیص برد فقط در سمت سرور انجام می‌شود.',
            ]}
            primaryLabel="بررسی شبیه‌ساز ۱۵ ثانیه‌ای"
            onPrimary={() => navigate('reconnect')}
          />
        );

      // 11. Matchmaking
      case 'matchmaking':
        return (
          <OnlineScreenCard
            titleFa="جستجوی حریف آنلاین"
            subtitleFa="صف همسان‌سازی بر اساس اندازه تخته (۳×۳، ۶×۶، ۹×۹ یا ۱۲×۱۲) و امتیاز Elo بازیکن."
            contractItems={[
              'ساخت اتمی مسابقه در Firestore Transaction برای جلوگیری از جفت‌سازی تکراری.',
              'امکان لغو جستجو پیش از قفل‌شدن حریف.',
            ]}
            primaryLabel="شروع بازی با هوش مصنوعی"
            onPrimary={() => navigate('offline-setup')}
          />
        );

      // 12. Game Board
      case 'game-board':
        if (!match) {
          return (
            <div className="max-w-lg mx-auto py-12 text-center space-y-4">
              <h2 className="text-xl font-bold">هنوز مسابقه‌ای فعال نیست</h2>
              <button
                type="button"
                onClick={() => startNewMatch()}
                className="px-6 py-2.5 text-sm font-semibold rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                شروع سریع بازی ۳×۳
              </button>
            </div>
          );
        }
        return (
          <GameBoardView
            match={match}
            isAiThinking={isAiThinking}
            onCellClick={handleCellClick}
            onRematch={() => startNewMatch({ size: match.size, mode: match.mode, difficulty: match.difficulty })}
            onOpenResult={() => navigate('game-result')}
            onExitToSetup={() => navigate('offline-setup')}
          />
        );

      // 13. Game Result
      case 'game-result': {
        const latest = match && match.status !== 'playing' ? match : null;
        return (
          <div className="max-w-xl mx-auto space-y-6 animate-panel">
            <div className="rounded-2xl border border-[var(--accent)] bg-[var(--surface-elevated)] p-6 text-center space-y-4">
              <Trophy className="w-10 h-10 mx-auto" style={{ color: 'var(--accent-strong)' }} />
              {latest ? (
                <>
                  <h2 className="text-2xl font-bold">
                    {latest.status === 'win' && latest.winnerSlot !== null
                      ? `پیروزی ${latest.players[latest.winnerSlot].name}`
                      : 'مساوی'}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {latest.size}×{latest.size} · {latest.moveHistory.length} حرکت
                    {latest.status === 'draw'
                      ? latest.drawReason === 'no-open-lines'
                        ? ' · تمام خطوط برد مسدود شد'
                        : ' · تمام خانه‌ها پر شد'
                      : ` · برنده نماد ${latest.winnerMark}`}
                  </p>
                  {lastUnlockedNames.length > 0 && (
                    <div className="rounded-xl border border-[var(--accent)] bg-[var(--cell-last)] p-3 text-xs font-semibold">
                      دستاورد جدید باز شد: {lastUnlockedNames.join('، ')}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3 pt-2 text-right">
                    {latest.players.map((p) => (
                      <div key={p.slot} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AvatarGlyph avatarId={p.avatarId} size={32} />
                          <span className="text-xs font-semibold truncate">{p.name}</span>
                        </div>
                        <div className="w-6 h-6 shrink-0"><MarkGlyph mark={p.mark} /></div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-bold">هنوز نتیجه بازی پایان‌یافته‌ای انتخاب نشده</h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    برای مشاهده تاریخچه نتایج قبلی به صفحه «تاریخچه بازی‌ها» بروید.
                  </p>
                </>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => startNewMatch()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-xl cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  <RotateCcw className="w-4 h-4" />
                  مسابقه مجدد
                </button>
                <button
                  type="button"
                  onClick={() => navigate('history')}
                  className="px-5 py-2.5 text-sm font-semibold rounded-xl border border-[var(--border)] bg-[var(--surface)] cursor-pointer"
                >
                  تاریخچه بازی‌ها
                </button>
              </div>
            </div>
          </div>
        );
      }

      // 14–17. Social & Private Rooms
      case 'friends':
        return (
          <OnlineScreenCard
            titleFa="دوستان"
            subtitleFa="فهرست دوستان، وضعیت حضور آنلاین و ارسال دعوت بازی بدون امکان دور زدن بلاک یا صف بازی فعال."
            contractItems={[
              'بررسی لیست مسدودی (Block) در سمت سرور پیش از ارسال هر دعوت‌نامه.',
              'وضعیت آنلاین/آفلاین فقط از RTDB Presence خوانده می‌شود.',
            ]}
          />
        );
      case 'friend-requests':
        return (
          <OnlineScreenCard
            titleFa="درخواست‌های دوستی"
            subtitleFa="تأیید، رد یا مسدودسازی درخواست‌های ورودی با ثبت اتمی در سرور."
            contractItems={[
              'جلوگیری از ایجاد درخواست دوستی تکراری یا پس از بلاک متقابل.',
            ]}
          />
        );
      case 'private-room':
        return (
          <OnlineScreenCard
            titleFa="اتاق خصوصی"
            subtitleFa="ساخت یا ورود با کد دعوت برای بازی با دوست در اندازه ۳×۳، ۶×۶، ۹×۹ یا ۱۲×۱۲."
            contractItems={[
              'ظرفیت حداکثر ۲ بازیکن؛ انقضای خودکار اتاق پس از عدم حضور.',
              'تخصیص تصادفی شروع‌کننده و X/O توسط سرور پس از پیوستن نفر دوم.',
            ]}
          >
            <div className="space-y-2">
              <label className="block text-xs font-semibold">کد اتاق خصوصی</label>
              <input
                type="text"
                dir="ltr"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="XO-4821"
                className="w-48 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-sm font-mono-ltr text-center"
              />
            </div>
          </OnlineScreenCard>
        );
      case 'waiting-room':
        return (
          <OnlineScreenCard
            titleFa="اتاق انتظار"
            subtitleFa="انتظار برای پیوستن حریف یا آماده شدن هر دو بازیکن پیش از شروع مسابقه."
            contractItems={[
              'قفل شدن اتاق در لحظه ورود نفر دوم و ایجاد شناسه یکتای مسابقه.',
              'حذف امن اتاق اگر سازنده پیش از شروع خارج شود.',
            ]}
          />
        );

      // 18. Player Profile
      case 'profile':
        return (
          <div className="max-w-3xl space-y-6 animate-panel">
            <div className="flex flex-wrap items-center justify-between gap-4 p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center gap-4">
                <AvatarGlyph avatarId={profile.avatarId} size={68} />
                <div className="space-y-1">
                  <h2 className="text-2xl font-bold">{profile.displayName}</h2>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {profile.isGuest ? 'حساب مهمان (آفلاین)' : 'حساب متصل'} · آواتار فعال
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('avatars')}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--accent)] bg-[var(--cell-last)] cursor-pointer"
              >
                تغییر آواتار
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              {[
                ['مجموع بازی‌ها', profile.stats.played],
                ['پیروزی', profile.stats.wins],
                ['شکست', profile.stats.losses],
                ['تساوی', profile.stats.draws],
                ['نرخ برد', `${winRate}٪`],
                ['برد سخت هوش مصنوعی', profile.stats.aiHardWins],
                ['برد تخته‌های بزرگ', profile.stats.largeBoardWins],
                ['بهترین زنجیره برد', profile.stats.bestStreak],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  <div className="text-xs text-[var(--text-secondary)]">{label}</div>
                  <div className="text-xl font-bold mt-1">{val}</div>
                </div>
              ))}
            </div>
          </div>
        );

      // 19. Avatar Selection (20 bespoke flat 2D avatars + unlocks)
      case 'avatars':
        return (
          <div className="space-y-5 animate-panel">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold">انتخاب آواتار (۲۰ طرح هندسی)</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                بدون خرید درون‌برنامه‌ای — آواتارهای قفل‌شده با کسب دستاوردهای داخل بازی آزاد می‌شوند.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {AVATARS.map((av) => {
                const unlocked = isAvatarUnlocked(av, profile.unlockedAchievementIds);
                const selected = profile.avatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      setProfile((p) => ({ ...p, avatarId: av.id }));
                      showToast(`آواتار «${av.nameFa}» انتخاب شد.`);
                    }}
                    className={`p-3 rounded-2xl border flex flex-col items-center gap-2 text-center transition-colors ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                        : unlocked
                        ? 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--cell-hover)] cursor-pointer'
                        : 'border-[var(--border)] bg-[var(--surface)] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="relative">
                      <AvatarGlyph avatarId={av.id} size={56} />
                      {selected && (
                        <span
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center"
                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                      {!unlocked && (
                        <span className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-[var(--bg)] border border-[var(--border)] flex items-center justify-center">
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold">{av.nameFa}</div>
                    {!unlocked && av.unlockHintFa && (
                      <div className="text-[10px] text-[var(--text-secondary)]">{av.unlockHintFa}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );

      // 20. Achievements
      case 'achievements':
        return (
          <div className="max-w-3xl space-y-5 animate-panel">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold">دستاوردها</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                پیشرفت شما به‌صورت زنده از بازی‌های واقعی ثبت‌شده محاسبه می‌شود.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ACHIEVEMENTS.map((ach) => {
                const prog = ach.progress(profile.stats);
                const done = profile.unlockedAchievementIds.includes(ach.id) || prog.current >= prog.target;
                const pct = Math.min(100, Math.round((prog.current / prog.target) * 100));
                return (
                  <div
                    key={ach.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      done
                        ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold">{ach.titleFa}</div>
                        <div className="text-xs text-[var(--text-secondary)] mt-0.5">{ach.descriptionFa}</div>
                      </div>
                      <Award
                        className="w-4 h-4 shrink-0"
                        style={{ color: done ? 'var(--accent-strong)' : 'var(--text-secondary)' }}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full overflow-hidden bg-[var(--board-bg)] border border-[var(--border)]">
                        <div
                          className="h-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {done ? 'آزاد شده' : `${prog.current} از ${prog.target}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      // 21. Match History
      case 'history':
        return (
          <div className="max-w-3xl space-y-5 animate-panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-2xl font-bold">تاریخچه بازی‌های آفلاین</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  بازی‌های آفلاین هرگز رده‌بندی آنلاین را تغییر نمی‌دهند.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                {(['all', 3, 6, 9, 12] as const).map((f) => (
                  <button
                    key={String(f)}
                    type="button"
                    onClick={() => setHistorySizeFilter(f)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      historySizeFilter === f
                        ? 'bg-[var(--surface-elevated)] text-[var(--text)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {f === 'all' ? 'همه' : `${f}×${f}`}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-3">
                <History className="w-8 h-8 mx-auto text-[var(--text-secondary)]" />
                <p className="text-sm text-[var(--text-secondary)]">هنوز مسابقه‌ای در این فیلتر ثبت نشده است.</p>
                <button
                  type="button"
                  onClick={() => startNewMatch()}
                  className="px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  شروع اولین بازی
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                {filteredHistory.map((item) => (
                  <div key={item.id} className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-sm">
                        {item.status === 'win'
                          ? `برنده: ${item.winnerName} (${item.winnerMark})`
                          : item.drawReason === 'no-open-lines'
                          ? 'تساوی ریاضی (نبود خط باز)'
                          : 'تساوی (تکمیل صفحه)'}
                      </div>
                      <div className="text-[var(--text-secondary)] tabular-nums">
                        {item.size}×{item.size} · {item.movesCount} حرکت · {item.mode === 'vs-ai' ? `هوش مصنوعی (${DIFF_LABEL_FA[item.difficulty ?? 'medium']})` : 'دو‌نفره محلی'} · آفلاین
                      </div>
                    </div>
                    <div className="text-[var(--text-secondary)] tabular-nums">
                      {new Date(item.endedAt).toLocaleString('fa-IR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      // 22. Leaderboards
      case 'leaderboards':
        return (
          <OnlineScreenCard
            titleFa="رده‌بندی جهانی"
            subtitleFa="رتبه‌بندی واقعی فقط از نتایج سرورمحور و یکتای مسابقات آنلاین استخراج می‌شود."
            contractItems={[
              'تفکیک رده‌بندی بر اساس اندازه صفحه (۳×۳، ۶×۶، ۹×۹، ۱۲×۱۲).',
              'هیچ امتیاز ساختگی یا داده آفلاین وارد جدول رده‌بندی نمی‌شود.',
            ]}
          />
        );

      // 23. Settings (Exit App visually separated from Logout!)
      case 'settings':
        return (
          <div className="max-w-2xl space-y-6 animate-panel">
            <h2 className="text-2xl font-bold">تنظیمات</h2>

            {/* Themes */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="text-sm font-bold">تم نمایشی (اعمال آنی و ماندگار)</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    className={`p-3 rounded-xl border text-right space-y-2 cursor-pointer ${
                      theme === t.id
                        ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                        : 'border-[var(--border)] bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {t.swatch.map((c) => (
                        <span key={c} className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <div className="text-sm font-semibold">{t.nameFa}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{t.descFa}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* Independent SFX, BGM, Vibration */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
              <div className="text-sm font-bold">صدا و بازخورد لمسی (متصل به موتور Web Audio)</div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {audio.sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    افکت‌های صوتی (SFX)
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        arenaAudio.unlock();
                        arenaAudio.playPlaceMark('X');
                      }}
                      className="text-xs px-2.5 py-1 rounded-lg border border-[var(--border)] hover:bg-[var(--cell-hover)] cursor-pointer"
                    >
                      تست صدا
                    </button>
                    <input
                      type="checkbox"
                      checked={audio.sfxEnabled}
                      onChange={(e) => setAudio((a) => ({ ...a, sfxEnabled: e.target.checked }))}
                      className="w-4 h-4 accent-[#D6B66C]"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.sfxVolume}
                  disabled={!audio.sfxEnabled}
                  onChange={(e) => setAudio((a) => ({ ...a, sfxVolume: parseFloat(e.target.value) }))}
                  className="w-full accent-[#D6B66C]"
                />
              </div>

              <div className="space-y-2 pt-3 border-t border-[var(--border)]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {audio.bgmEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    موسیقی پس‌زمینه آرام (BGM)
                  </div>
                  <input
                    type="checkbox"
                    checked={audio.bgmEnabled}
                    onChange={(e) => {
                      arenaAudio.unlock();
                      setAudio((a) => ({ ...a, bgmEnabled: e.target.checked }));
                    }}
                    className="w-4 h-4 accent-[#D6B66C]"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.bgmVolume}
                  disabled={!audio.bgmEnabled}
                  onChange={(e) => setAudio((a) => ({ ...a, bgmVolume: parseFloat(e.target.value) }))}
                  className="w-full accent-[#D6B66C]"
                />
              </div>

              <label className="flex items-center justify-between pt-3 border-t border-[var(--border)] cursor-pointer">
                <span className="text-sm font-medium">لرزش (Vibration) هنگام ثبت مهره و پایان</span>
                <input
                  type="checkbox"
                  checked={audio.vibrationEnabled}
                  onChange={(e) => setAudio((a) => ({ ...a, vibrationEnabled: e.target.checked }))}
                  className="w-4 h-4 accent-[#D6B66C]"
                />
              </label>
            </section>

            {/* Visually separated Exit App vs Logout sections */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">خروج از حساب کاربری (Logout)</div>
                <div className="text-xs text-[var(--text-secondary)]">پاکسازی نشست فعلی و بازگشت به صفحه ورود.</div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDialog('logout')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--cell-hover)] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                خروج از حساب
              </button>
            </section>

            <div className="pt-2 border-t border-dashed border-[var(--border)]">
              <section className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
                    بستن برنامه (Exit App)
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    به‌صورت بصری کاملاً از «خروج از حساب» جدا شده تا با Logout اشتباه نشود.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDialog('exit')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--danger)]/50 cursor-pointer whitespace-nowrap"
                  style={{ color: 'var(--danger)' }}
                >
                  <Power className="w-3.5 h-3.5" />
                  خروج از برنامه
                </button>
              </section>
            </div>
          </div>
        );

      // 24. Notifications & Dialogs (Invite Queue Blocking Rule)
      case 'notifications':
        return (
          <div className="max-w-2xl space-y-6 animate-panel">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold">اعلان‌ها و دیالوگ‌ها</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                پیش‌نمایش قانون صف و مسدودسازی دعوت‌نامه‌ها در زمان وجود مسابقه آنلاین فعال.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">شبیه‌سازی وضعیت بازی آنلاین فعال</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    وقتی فعال است، دعوت‌نامه‌های جدید در صف انتظار باقی می‌مانند و مزاحم بازی نمی‌شوند.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={activeMatchBlocksInvites}
                  onChange={(e) => setActiveMatchBlocksInvites(e.target.checked)}
                  className="w-4 h-4 accent-[#D6B66C]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (activeMatchBlocksInvites) {
                    setPendingInviteQueue((q) => [
                      `دعوت‌نامه در صف #${q.length + 1} (مهدی — ۹×۹)`,
                      ...q,
                    ]);
                    showToast('دعوت‌نامه جدید تا پایان بازی فعال در صف قرار گرفت.');
                  } else {
                    showToast('چون بازی فعالی نیست، دعوت‌نامه بلافاصله نمایش داده می‌شود.');
                  }
                }}
                className="px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                ارسال دعوت‌نامه تستی
              </button>

              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl overflow-hidden bg-[var(--surface-elevated)]">
                {pendingInviteQueue.length === 0 ? (
                  <div className="p-4 text-xs text-[var(--text-secondary)] text-center">صف دعوت‌نامه‌ها خالی است.</div>
                ) : (
                  pendingInviteQueue.map((item, idx) => (
                    <div key={idx} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2">
                        <Bell className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        {item}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingInviteQueue((q) => q.filter((_, i) => i !== idx))}
                        className="text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );

      // 25. Disconnect / Reconnect States
      case 'reconnect':
        return <ReconnectSimulatorView />;

      // 26. Account Management
      case 'account-mgmt':
        return (
          <div className="max-w-2xl space-y-6 animate-panel">
            <h2 className="text-2xl font-bold">مدیریت حساب کاربری</h2>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <label className="block text-sm font-semibold">نام نمایشی بازیکن</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = nameDraft.trim() || 'بازیکن مهمان';
                    setProfile((p) => ({ ...p, displayName: clean }));
                    setNameDraft(clean);
                    showToast('نام نمایشی با موفقیت ذخیره شد.');
                  }}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  ذخیره نام
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Shield className="w-4 h-4" />
                ارتقای حساب مهمان به حساب دائمی
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-6">
                در نسخه متصل به Firebase، ارتقای حساب مهمان با Google یا Phone OTP بدون از دست رفتن آواتارها و سوابق انجام می‌شود.
              </p>
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="text-xs font-semibold underline cursor-pointer"
                style={{ color: 'var(--accent-strong)' }}
              >
                رفتن به گزینه‌های ورود و اتصال
              </button>
            </section>

            <section className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
                  حذف داده‌های محلی حساب
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  تمامی تاریخچه، آمار، دستاوردها و تنظیمات ذخیره‌شده در این مرورگر پاک می‌شوند.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDialog('delete-data')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--danger)]/50 cursor-pointer whitespace-nowrap"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف داده‌ها
              </button>
            </section>
          </div>
        );

      // Live Audit & Unit Test Runner
      case 'audit':
        return <AuditReportView />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Strict 1-row, 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm flex items-center justify-between gap-6">
        {/* Zone 1: Brand mark (only English allowed) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className="lg:hidden p-2 rounded-lg border border-[var(--border)] hover:bg-[var(--surface)] cursor-pointer"
            aria-label="فهرست صفحات"
          >
            {drawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => navigate('main-menu')}
            className="font-brand text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            XO <span style={{ color: 'var(--accent-strong)' }}>ARENA</span>
          </button>
        </div>

        {/* Zone 2: 4–5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]">
          {(
            [
              ['main-menu', 'منوی اصلی'],
              ['offline-setup', 'بازی آفلاین'],
              ['reconnect', 'قطع اتصال'],
              ['settings', 'تنظیمات'],
              ['audit', 'ممیزی و تست'],
            ] as Array<[ScreenId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                screen === id
                  ? 'text-[var(--text)] font-semibold'
                  : 'hover:text-[var(--text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <button
          type="button"
          onClick={() => startNewMatch()}
          className="px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          شروع بازی
        </button>
      </header>

      {/* Main layout: collapsible 26-screen directory + active viewport */}
      <div className="flex-1 flex relative max-w-[1440px] w-full mx-auto">
        {/* Sidebar (desktop permanent, mobile overlay drawer) */}
        <aside
          className={`${
            drawerOpen ? 'fixed inset-y-16 right-0 z-40 w-72 shadow-xl' : 'hidden lg:block lg:w-64'
          } shrink-0 border-l border-[var(--border)] bg-[var(--surface)] overflow-y-auto h-[calc(100vh-4rem)] sticky top-16 p-4 space-y-5`}
        >
          {/* Compact player summary */}
          <button
            type="button"
            onClick={() => navigate('profile')}
            className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] transition-colors text-right cursor-pointer"
          >
            <AvatarGlyph avatarId={profile.avatarId} size={36} />
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{profile.displayName}</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {profile.stats.wins} برد · {profile.stats.played} بازی
              </div>
            </div>
          </button>

          {/* Engineering Audit shortcut */}
          <button
            type="button"
            onClick={() => navigate('audit')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
              screen === 'audit'
                ? 'border-[var(--accent)] bg-[var(--cell-last)]'
                : 'border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--cell-hover)]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <ClipboardCheck className="w-3.5 h-3.5" style={{ color: 'var(--accent-strong)' }} />
              ممیزی فنی و تست زنده
            </span>
          </button>

          {/* All 26 Required Screens */}
          <div className="space-y-4 pb-6">
            {Object.entries(groupedScreens).map(([groupKey, items]) => (
              <div key={groupKey} className="space-y-1">
                <div className="px-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                  {GROUP_LABEL_FA[groupKey]}
                </div>
                {items.map((s) => {
                  const active = screen === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => navigate(s.id)}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 text-right transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--cell-last)] text-[var(--text)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--cell-hover)]'
                      }`}
                    >
                      <span className="truncate">
                        <span className="tabular-nums opacity-60 ml-1">{s.number}.</span>
                        {s.titleFa}
                      </span>
                      {s.requiresOnline && (
                        <WifiOff className="w-3 h-3 shrink-0 opacity-45" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>

        {/* Backdrop on mobile drawer */}
        {drawerOpen && (
          <div
            className="fixed inset-0 top-16 z-30 bg-black/40 lg:hidden"
            onClick={() => setDrawerOpen(false)}
          />
        )}

        {/* Active content canvas */}
        <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10">
          {currentScreenMeta && screen !== 'main-menu' && screen !== 'game-board' && (
            <div className="mb-4 text-[11px] text-[var(--text-secondary)] flex items-center gap-2 tabular-nums">
              <span>صفحه {currentScreenMeta.number} از ۲۶</span>
              <span aria-hidden="true">·</span>
              <span>{GROUP_LABEL_FA[currentScreenMeta.group]}</span>
              {currentScreenMeta.requiresOnline && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>نیازمند سرور آنلاین</span>
                </>
              )}
            </div>
          )}
          {renderScreenContent()}
        </main>
      </div>

      {/* Transient toast notification */}
      {toastFa && (
        <div
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl border border-[var(--accent)] bg-[var(--surface-elevated)] text-xs font-semibold shadow-lg whitespace-nowrap"
          role="status"
        >
          {toastFa}
        </div>
      )}

      {/* Confirmation dialogs (never window.confirm/alert) */}
      {confirmDialog !== 'none' && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 space-y-4">
            <h3 className="text-base font-bold">
              {confirmDialog === 'delete-data'
                ? 'حذف داده‌های محلی'
                : confirmDialog === 'logout'
                ? 'خروج از حساب کاربری'
                : 'خروج از برنامه'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-6">
              {confirmDialog === 'delete-data'
                ? 'آیا مطمئن هستید که می‌خواهید تاریخچه بازی‌ها، آمار و دستاوردهای محلی را پاک کنید؟'
                : confirmDialog === 'logout'
                ? 'نشست فعلی بسته شده و به صفحه ورود هدایت می‌شوید.'
                : 'آیا می‌خواهید از محیط XO ARENA خارج شوید؟ داده‌های شما حفظ خواهد شد.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog('none')}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--border)] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDialog === 'delete-data') {
                    clearAllLocalData();
                    setProfile(DEFAULT_PROFILE);
                    setAudio(DEFAULT_AUDIO);
                    setHistory([]);
                    setMatch(null);
                    setNameDraft(DEFAULT_PROFILE.displayName);
                    showToast('تمامی داده‌های محلی پاکسازی شدند.');
                  } else if (confirmDialog === 'logout') {
                    setProfile((p) => ({ ...p, isGuest: true }));
                    setScreen('auth');
                    showToast('از نشست کاربری خارج شدید.');
                  } else {
                    setExitedNotice(true);
                  }
                  setConfirmDialog('none');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
                style={{
                  backgroundColor: confirmDialog === 'delete-data' ? 'var(--danger)' : 'var(--accent)',
                  color: confirmDialog === 'delete-data' ? '#FFFFFF' : 'var(--accent-ink)',
                }}
              >
                تأیید
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
