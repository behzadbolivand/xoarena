export type BoardSize = 3 | 6 | 9 | 12;
export type Mark = 'X' | 'O';
export type CellValue = Mark | null;
export type Difficulty = 'easy' | 'medium' | 'hard';
export type GameMode = 'local-2p' | 'vs-ai';
export type ThemeId = 'classic' | 'dark' | 'black-gold';
export type MatchStatus = 'playing' | 'win' | 'draw';
export type PlayerSlot = 0 | 1;
export type DrawReason = 'board-full' | 'no-open-lines' | null;

export const ALLOWED_BOARD_SIZES: readonly BoardSize[] = [3, 6, 9, 12] as const;

export interface MatchPlayer {
  slot: PlayerSlot;
  name: string;
  mark: Mark;
  isAI: boolean;
  avatarId: string;
}

export interface MoveRecord {
  moveNumber: number;
  cellIndex: number;
  row: number;
  col: number;
  mark: Mark;
  playerSlot: PlayerSlot;
  timestamp: number;
}

export interface MatchState {
  matchId: string;
  size: BoardSize;
  winLength: BoardSize; // Strict: always equals board size
  mode: GameMode;
  difficulty: Difficulty;
  earlyDrawEnabled: boolean;
  board: CellValue[];
  players: [MatchPlayer, MatchPlayer];
  startingPlayerSlot: PlayerSlot;
  currentPlayerSlot: PlayerSlot;
  status: MatchStatus;
  winnerSlot: PlayerSlot | null;
  winnerMark: Mark | null;
  winningLine: number[];
  lastMoveIndex: number | null;
  drawReason: DrawReason;
  openLinesX: number;
  openLinesO: number;
  totalLines: number;
  moveHistory: MoveRecord[];
  startedAt: number;
  endedAt: number | null;
}

export interface MatchResultSummary {
  id: string;
  size: BoardSize;
  mode: GameMode;
  difficulty: Difficulty | null;
  status: 'win' | 'draw';
  winnerName: string | null;
  winnerMark: Mark | null;
  player0Name: string;
  player0Mark: Mark;
  player1Name: string;
  player1Mark: Mark;
  movesCount: number;
  drawReason: DrawReason;
  endedAt: number;
  durationMs: number;
  isLocalOnly: true; // Offline never mutates online rankings
}

export interface AudioSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  bgmEnabled: boolean;
  bgmVolume: number; // 0..1
  vibrationEnabled: boolean;
}

export interface ProfileState {
  displayName: string;
  isGuest: boolean;
  avatarId: string;
  unlockedAchievementIds: string[];
  stats: {
    played: number;
    wins: number;
    losses: number;
    draws: number;
    aiHardWins: number;
    largeBoardWins: number;
    currentStreak: number;
    bestStreak: number;
    wins3: number;
    wins6: number;
    wins9: number;
    wins12: number;
  };
}

export type ScreenId =
  | 'welcome'           // 1
  | 'auth'              // 2
  | 'google-auth'       // 3
  | 'phone-auth'        // 4
  | 'sms-verify'        // 5
  | 'account-recovery'  // 6
  | 'main-menu'         // 7
  | 'new-game'          // 8
  | 'offline-setup'     // 9
  | 'online-setup'      // 10
  | 'matchmaking'       // 11
  | 'game-board'        // 12
  | 'game-result'       // 13
  | 'friends'           // 14
  | 'friend-requests'   // 15
  | 'private-room'      // 16
  | 'waiting-room'      // 17
  | 'profile'           // 18
  | 'avatars'           // 19
  | 'achievements'      // 20
  | 'history'           // 21
  | 'leaderboards'      // 22
  | 'settings'          // 23
  | 'notifications'     // 24
  | 'reconnect'         // 25
  | 'account-mgmt'      // 26
  | 'audit';            // Engineering Audit & Live Test Runner

export interface ScreenMeta {
  id: ScreenId;
  number: number;
  titleFa: string;
  group: 'auth' | 'play' | 'social' | 'profile' | 'system';
  requiresOnline?: boolean;
}

export const ALL_SCREENS: readonly ScreenMeta[] = [
  { id: 'welcome', number: 1, titleFa: 'خوش‌آمدگویی', group: 'auth' },
  { id: 'auth', number: 2, titleFa: 'ثبت‌نام و ورود', group: 'auth' },
  { id: 'google-auth', number: 3, titleFa: 'ورود با گوگل', group: 'auth', requiresOnline: true },
  { id: 'phone-auth', number: 4, titleFa: 'ورود با موبایل', group: 'auth', requiresOnline: true },
  { id: 'sms-verify', number: 5, titleFa: 'تأیید پیامک', group: 'auth', requiresOnline: true },
  { id: 'account-recovery', number: 6, titleFa: 'بازیابی حساب', group: 'auth', requiresOnline: true },
  { id: 'main-menu', number: 7, titleFa: 'منوی اصلی', group: 'play' },
  { id: 'new-game', number: 8, titleFa: 'بازی جدید', group: 'play' },
  { id: 'offline-setup', number: 9, titleFa: 'تنظیمات آفلاین', group: 'play' },
  { id: 'online-setup', number: 10, titleFa: 'تنظیمات آنلاین', group: 'play', requiresOnline: true },
  { id: 'matchmaking', number: 11, titleFa: 'جستجوی حریف', group: 'play', requiresOnline: true },
  { id: 'game-board', number: 12, titleFa: 'صفحه بازی', group: 'play' },
  { id: 'game-result', number: 13, titleFa: 'نتیجه بازی', group: 'play' },
  { id: 'friends', number: 14, titleFa: 'دوستان', group: 'social', requiresOnline: true },
  { id: 'friend-requests', number: 15, titleFa: 'درخواست‌های دوستی', group: 'social', requiresOnline: true },
  { id: 'private-room', number: 16, titleFa: 'اتاق خصوصی', group: 'social', requiresOnline: true },
  { id: 'waiting-room', number: 17, titleFa: 'اتاق انتظار', group: 'social', requiresOnline: true },
  { id: 'profile', number: 18, titleFa: 'پروفایل بازیکن', group: 'profile' },
  { id: 'avatars', number: 19, titleFa: 'انتخاب آواتار', group: 'profile' },
  { id: 'achievements', number: 20, titleFa: 'دستاوردها', group: 'profile' },
  { id: 'history', number: 21, titleFa: 'تاریخچه بازی‌ها', group: 'profile' },
  { id: 'leaderboards', number: 22, titleFa: 'رده‌بندی', group: 'profile', requiresOnline: true },
  { id: 'settings', number: 23, titleFa: 'تنظیمات', group: 'system' },
  { id: 'notifications', number: 24, titleFa: 'اعلان‌ها و دیالوگ‌ها', group: 'system' },
  { id: 'reconnect', number: 25, titleFa: 'قطع و وصل اتصال', group: 'system' },
  { id: 'account-mgmt', number: 26, titleFa: 'مدیریت حساب', group: 'system' },
];
