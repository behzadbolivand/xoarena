import type {
  AudioSettings,
  MatchResultSummary,
  ProfileState,
  ThemeId,
} from './types';

const KEYS = {
  theme: 'xo_arena_theme_v1',
  audio: 'xo_arena_audio_v1',
  profile: 'xo_arena_profile_v1',
  history: 'xo_arena_history_v1',
} as const;

export const DEFAULT_AUDIO: AudioSettings = {
  sfxEnabled: true,
  sfxVolume: 0.72,
  bgmEnabled: false,
  bgmVolume: 0.25,
  vibrationEnabled: true,
};

export const DEFAULT_PROFILE: ProfileState = {
  displayName: 'بازیکن مهمان',
  isGuest: true,
  avatarId: 'geo-01',
  unlockedAchievementIds: [],
  stats: {
    played: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    aiHardWins: 0,
    largeBoardWins: 0,
    currentStreak: 0,
    bestStreak: 0,
    wins3: 0,
    wins6: 0,
    wins9: 0,
    wins12: 0,
  },
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or privacy mode; fail silently
  }
}

export function loadTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(KEYS.theme);
    if (raw === 'classic' || raw === 'dark' || raw === 'black-gold') return raw;
  } catch {
    // Ignore
  }
  return 'classic';
}

export function saveTheme(theme: ThemeId): void {
  try {
    window.localStorage.setItem(KEYS.theme, theme);
  } catch {
    // Ignore
  }
}

export function loadAudio(): AudioSettings {
  return { ...DEFAULT_AUDIO, ...safeRead<Partial<AudioSettings>>(KEYS.audio, {}) };
}

export function saveAudio(audio: AudioSettings): void {
  safeWrite(KEYS.audio, audio);
}

export function loadProfile(): ProfileState {
  const loaded = safeRead<Partial<ProfileState>>(KEYS.profile, {});
  return {
    ...DEFAULT_PROFILE,
    ...loaded,
    stats: {
      ...DEFAULT_PROFILE.stats,
      ...(loaded.stats ?? {}),
    },
    unlockedAchievementIds: Array.isArray(loaded.unlockedAchievementIds)
      ? loaded.unlockedAchievementIds
      : [],
  };
}

export function saveProfile(profile: ProfileState): void {
  safeWrite(KEYS.profile, profile);
}

export function loadHistory(): MatchResultSummary[] {
  const loaded = safeRead<MatchResultSummary[]>(KEYS.history, []);
  return Array.isArray(loaded) ? loaded : [];
}

export function saveHistory(history: MatchResultSummary[]): void {
  safeWrite(KEYS.history, history.slice(0, 60));
}

export function clearAllLocalData(): void {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}
