// Ported from src/lib/preferences.ts (web). Server syncs via PATCH /api/auth/me { preferences }.
export type BoardTheme = 'classic' | 'walnut' | 'slate' | 'forest';
export type TileStyle = 'ivory' | 'onyx' | 'maple';
export type SoundVolume = 'soft' | 'medium' | 'crisp';
export type AppearanceMode = 'dark' | 'light' | 'system';

export interface KoalaPreferences {
  appearance: AppearanceMode;
  defaultDictionary: 'CSW24' | 'NWL23';
  defaultMinutes: number;
  defaultChallengeRule: string;
  defaultRated: boolean;
  confirmMoves: boolean;
  showLiveWordCheck: boolean;
  boardTheme: BoardTheme;
  tileStyle: TileStyle;
  showBoardCoords: boolean;
  highlightLastMove: boolean;
  showArenaRacks: boolean;
  autoOpenAnalyzer: boolean;
  soundEnabled: boolean;
  soundVolume: SoundVolume;
  emailNotifications: boolean;

  // Push notifications & lock-screen updates
  pushEnabled: boolean;
  pushYourTurn: boolean;
  pushMatches: boolean;
  pushResults: boolean;
  pushTournaments: boolean;
  pushClubs: boolean;
  pushClubAnnouncements: boolean;
  pushMentions: boolean;
  pushVegas: boolean;
  pushPreviews: boolean;
  liveActivitiesEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  pushDigest: boolean;
  notificationsPausedUntil: number;
  musicEnabled: boolean;
  musicPlaylistUri: string;
}

export const DEFAULT_PREFERENCES: KoalaPreferences = {
  appearance: 'dark',
  defaultDictionary: 'CSW24',
  defaultMinutes: 10,
  defaultChallengeRule: 'void',
  defaultRated: true,
  confirmMoves: false,
  showLiveWordCheck: true,
  boardTheme: 'classic',
  tileStyle: 'ivory',
  showBoardCoords: true,
  highlightLastMove: true,
  showArenaRacks: true,
  autoOpenAnalyzer: false,
  soundEnabled: true,
  soundVolume: 'medium',
  emailNotifications: true,
  pushEnabled: true,
  pushYourTurn: true,
  pushMatches: true,
  pushResults: true,
  pushTournaments: true,
  pushClubs: true,
  pushClubAnnouncements: true,
  pushMentions: true,
  pushVegas: true,
  pushPreviews: false,
  liveActivitiesEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "07:00",
  pushDigest: false,
  notificationsPausedUntil: 0,
  musicEnabled: false,
  musicPlaylistUri: 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn',
};

export const BOARD_THEMES: Record<BoardTheme, {
  label: string; description: string; frameBg: string; gridBg: string; cellBg: string;
  cellText: string; twBg: string; dwBg: string; tlBg: string; dlBg: string;
}> = {
  classic: {
    label: 'Tournament Linen',
    description: 'Warm tournament ivory & rose/sky bonus squares',
    frameBg: '#21201D', gridBg: '#B8AF9C', cellBg: '#E4DDD0', cellText: '#5E584D',
    twBg: '#AE5C57', dwBg: '#D4A29B', tlBg: '#4E7A98', dlBg: '#A6C2D4',
  },
  walnut: {
    label: 'Espresso Walnut',
    description: 'Rich clubroom oak frame with amber & teal accents',
    frameBg: '#1A1612', gridBg: '#7D6A54', cellBg: '#D7C9B4', cellText: '#4B3F33',
    twBg: '#B34234', dwBg: '#D68A6E', tlBg: '#265E7D', dlBg: '#7BA5BC',
  },
  slate: {
    label: 'Midnight Slate',
    description: 'Cool low-glare graphite board for late sessions',
    frameBg: '#16181D', gridBg: '#4B5260', cellBg: '#CBD2DC', cellText: '#363D49',
    twBg: '#B64155', dwBg: '#D48896', tlBg: '#2B6699', dlBg: '#7FA9CF',
  },
  forest: {
    label: 'Clubhouse Felt',
    description: 'Deep baize green grid inspired by tabletop clubs',
    frameBg: '#17201B', gridBg: '#3F5E4D', cellBg: '#D8E0D5', cellText: '#354A3E',
    twBg: '#B54545', dwBg: '#D28E89', tlBg: '#29698C', dlBg: '#7FAFC4',
  },
};

// Web .koala-tile-* palette (gradient top/bottom + edge + inset highlight).
export const TILE_STYLE_META: Record<TileStyle, { label: string; bg: string; border: string; text: string; top: string; edge: string; inset: string }> = {
  ivory: { label: 'Classic Ivory', bg: '#F5EBD4', border: '#D5C7AA', text: '#181715', top: '#FFFDF8', edge: '#C8BCA4', inset: 'rgba(255,255,255,0.92)' },
  maple: { label: 'Warm Maple', bg: '#E1B86D', border: '#B58742', text: '#2B1B0A', top: '#F7DFAD', edge: '#9B6F2F', inset: 'rgba(255,255,255,0.55)' },
  onyx: { label: 'Graphite Onyx', bg: '#1C1A17', border: '#48443D', text: '#F7F4EC', top: '#32302C', edge: '#0E0D0B', inset: 'rgba(255,255,255,0.14)' },
};

const VALID_APPEARANCE = new Set(['dark', 'light', 'system']);
const VALID_THEMES = new Set(['classic', 'walnut', 'slate', 'forest']);
const VALID_TILES = new Set(['ivory', 'onyx', 'maple']);
const VALID_VOLUMES = new Set(['soft', 'medium', 'crisp']);
const VALID_RULES = new Set(['void', 'single', 'double', 'five', 'ten', 'triple']);

export function normalizeSpotifyUri(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const m = raw.match(/(?:spotify:(playlist|album):|open\.spotify\.com\/(?:embed\/)?(playlist|album)\/)([A-Za-z0-9]{22})/);
  if (!m) return undefined;
  return `spotify:${m[1] ?? m[2]}:${m[3]}`;
}

export function sanitizePreferences(raw: unknown): Partial<KoalaPreferences> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<KoalaPreferences> = {};
  if (typeof obj.appearance === 'string' && VALID_APPEARANCE.has(obj.appearance)) out.appearance = obj.appearance as AppearanceMode;
  if (obj.defaultDictionary === 'CSW24' || obj.defaultDictionary === 'NWL23') out.defaultDictionary = obj.defaultDictionary;
  if (typeof obj.defaultMinutes === 'number' && Number.isInteger(obj.defaultMinutes) && obj.defaultMinutes >= 1 && obj.defaultMinutes <= 180) out.defaultMinutes = obj.defaultMinutes;
  if (typeof obj.defaultChallengeRule === 'string' && VALID_RULES.has(obj.defaultChallengeRule)) out.defaultChallengeRule = obj.defaultChallengeRule;
  if (typeof obj.defaultRated === 'boolean') out.defaultRated = obj.defaultRated;
  if (typeof obj.confirmMoves === 'boolean') out.confirmMoves = obj.confirmMoves;
  if (typeof obj.showLiveWordCheck === 'boolean') out.showLiveWordCheck = obj.showLiveWordCheck;
  if (typeof obj.boardTheme === 'string' && VALID_THEMES.has(obj.boardTheme)) out.boardTheme = obj.boardTheme as BoardTheme;
  if (typeof obj.tileStyle === 'string' && VALID_TILES.has(obj.tileStyle)) out.tileStyle = obj.tileStyle as TileStyle;
  if (typeof obj.showBoardCoords === 'boolean') out.showBoardCoords = obj.showBoardCoords;
  if (typeof obj.highlightLastMove === 'boolean') out.highlightLastMove = obj.highlightLastMove;
  if (typeof obj.showArenaRacks === 'boolean') out.showArenaRacks = obj.showArenaRacks;
  if (typeof obj.autoOpenAnalyzer === 'boolean') out.autoOpenAnalyzer = obj.autoOpenAnalyzer;
  if (typeof obj.soundEnabled === 'boolean') out.soundEnabled = obj.soundEnabled;
  if (typeof obj.soundVolume === 'string' && VALID_VOLUMES.has(obj.soundVolume)) out.soundVolume = obj.soundVolume as SoundVolume;
  if (typeof obj.emailNotifications === 'boolean') out.emailNotifications = obj.emailNotifications;
  for (const key of [
    "pushEnabled", "pushYourTurn", "pushMatches", "pushResults", "pushTournaments",
    "pushClubs", "pushClubAnnouncements", "pushMentions", "pushVegas", "pushPreviews",
    "liveActivitiesEnabled", "quietHoursEnabled", "pushDigest",
  ] as const) {
    if (typeof obj[key] === "boolean") out[key] = obj[key] as never;
  }
  for (const key of ["quietHoursStart", "quietHoursEnd"] as const) {
    if (typeof obj[key] === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(obj[key] as string)) {
      out[key] = obj[key] as never;
    }
  }
  if (typeof obj.notificationsPausedUntil === "number" && Number.isFinite(obj.notificationsPausedUntil)) {
    out.notificationsPausedUntil = Math.max(0, obj.notificationsPausedUntil);
  }
  if (typeof obj.musicEnabled === 'boolean') out.musicEnabled = obj.musicEnabled;
  const musicUri = normalizeSpotifyUri(obj.musicPlaylistUri);
  if (musicUri) out.musicPlaylistUri = musicUri;
  return out;
}

export function mergePreferences(...partials: Array<Partial<KoalaPreferences> | undefined | null>): KoalaPreferences {
  const result: KoalaPreferences = { ...DEFAULT_PREFERENCES };
  for (const part of partials) {
    if (!part) continue;
    Object.assign(result, sanitizePreferences(part));
  }
  return result;
}
