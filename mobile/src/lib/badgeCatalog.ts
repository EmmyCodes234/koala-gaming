// Generated from src/lib/achievements.ts + src/lib/patrons.ts (web catalog).
// Regenerate with tmp_gen_catalogs.py when the web catalog changes.
export type BadgeRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type BadgeKind = "trophy" | "badge";
export type BadgeSymbol = "crown" | "leaf" | "star" | "laurel" | "flame" | "tile" | "bolt" | "compass" | "target";
export type BadgeFamily = "first" | "volume" | "wins" | "craft" | "rating" | "streaks" | "explorer" | "events" | "patrons";
export type BadgeMetric = "gamesPlayed" | "gamesWon" | "bingosPlayed" | "challengesWon" | "bestPlay" | "highGame" | "bestRating" | "dailyBestStreak" | "forgeBestStreak" | "formatsPlayed" | "lexiconsPlayed";

export interface BadgeDef {
  id: string; name: string; description: string; rarity: BadgeRarity; kind: BadgeKind;
  symbol: BadgeSymbol; priority: number; family: BadgeFamily;
  metric?: BadgeMetric; target?: number; minGames?: number; unit?: string;
  thresholdLabel?: string; tooltipFooter?: string;
}

export interface UserAchievement { badgeId: string; earnedAt: number; eventId?: string; season?: string; detail?: string; }

export const BADGE_FAMILIES: Array<{ id: BadgeFamily; label: string; blurb: string }> = [
  { id: "first", label: "First steps", blurb: "The opening moves every player makes." },
  { id: "volume", label: "Experience", blurb: "Games played, from debut to the thousandth." },
  { id: "wins", label: "Winning", blurb: "Rated games won." },
  { id: "craft", label: "Word craft", blurb: "Bingos, big plays and high games." },
  { id: "rating", label: "Rating", blurb: "Ratings reached over a real sample of games." },
  { id: "streaks", label: "Streaks", blurb: "Showing up, day after day." },
  { id: "explorer", label: "Explorer", blurb: "Formats, lexicons and variety." },
  { id: "events", label: "Events", blurb: "Seasonal events and community play." },
  { id: "patrons", label: "Patrons", blurb: "Supporters who keep the gum trees watered." },
];

export const BADGES: Record<string, BadgeDef> = {
  "santa_slayer": {"id": "santa_slayer", "name": "Santa Slayer", "description": "Took a Christmas series from Santa.", "rarity": "epic", "kind": "trophy", "symbol": "bolt", "priority": 880, "family": "events"},
  "santa_legend": {"id": "santa_legend", "name": "Christmas Legend", "description": "Took all twelve Christmas series.", "rarity": "legendary", "kind": "trophy", "symbol": "crown", "priority": 950, "family": "events"},
  "santa_runner_up": {"id": "santa_runner_up", "name": "Santa's Runner-up", "description": "Finished second in Santa's Twelve Doors.", "rarity": "epic", "kind": "trophy", "symbol": "star", "priority": 900, "family": "events"},
  "santa_third_place": {"id": "santa_third_place", "name": "Third at the Doors", "description": "Finished third in Santa's Twelve Doors.", "rarity": "rare", "kind": "trophy", "symbol": "tile", "priority": 860, "family": "events"},
  "santa_nice_list": {"id": "santa_nice_list", "name": "Nice List", "description": "Took a Christmas series on three different days.", "rarity": "rare", "kind": "badge", "symbol": "star", "priority": 720, "family": "events"},
  "santa_reindeer": {"id": "santa_reindeer", "name": "Reindeer", "description": "Took a Christmas series on seven different days.", "rarity": "epic", "kind": "badge", "symbol": "compass", "priority": 760, "family": "events"},
  "santa_twelve_days": {"id": "santa_twelve_days", "name": "Twelve Days", "description": "Opened all twelve doors of Santa's event.", "rarity": "epic", "kind": "badge", "symbol": "tile", "priority": 740, "family": "events"},
  "founding_player": {"id": "founding_player", "name": "Founding Player", "description": "One of the first 116 registered players on Koala.", "rarity": "legendary", "kind": "badge", "symbol": "star", "priority": 790, "family": "events"},
  "first_game": {"id": "first_game", "name": "First Game", "description": "Play your first game.", "rarity": "common", "kind": "badge", "symbol": "leaf", "priority": 300, "family": "first", "metric": "gamesPlayed", "target": 1, "unit": "games"},
  "first_win": {"id": "first_win", "name": "First Win", "description": "Win your first game.", "rarity": "common", "kind": "badge", "symbol": "laurel", "priority": 301, "family": "first", "metric": "gamesWon", "target": 1, "unit": "wins"},
  "first_bingo": {"id": "first_bingo", "name": "First Bingo", "description": "Play your first seven-tile bonus.", "rarity": "common", "kind": "badge", "symbol": "flame", "priority": 302, "family": "first", "metric": "bingosPlayed", "target": 1, "unit": "bingos"},
  "first_daily": {"id": "first_daily", "name": "Daily Debut", "description": "Solve your first Daily puzzle.", "rarity": "common", "kind": "badge", "symbol": "star", "priority": 303, "family": "first", "metric": "dailyBestStreak", "target": 1, "unit": "day streak"},
  "games_10": {"id": "games_10", "name": "Regular", "description": "Play ten games.", "rarity": "uncommon", "kind": "badge", "symbol": "tile", "priority": 400, "family": "volume", "metric": "gamesPlayed", "target": 10, "unit": "games"},
  "fifty_games": {"id": "fifty_games", "name": "Fifty Games", "description": "Play fifty games.", "rarity": "rare", "kind": "badge", "symbol": "tile", "priority": 500, "family": "volume", "metric": "gamesPlayed", "target": 50, "unit": "games"},
  "games_500": {"id": "games_500", "name": "Veteran", "description": "Play five hundred games.", "rarity": "epic", "kind": "badge", "symbol": "tile", "priority": 600, "family": "volume", "metric": "gamesPlayed", "target": 500, "unit": "games"},
  "games_1000": {"id": "games_1000", "name": "Thousand", "description": "Play one thousand games.", "rarity": "legendary", "kind": "badge", "symbol": "tile", "priority": 700, "family": "volume", "metric": "gamesPlayed", "target": 1000, "unit": "games"},
  "ten_wins": {"id": "ten_wins", "name": "Ten Wins", "description": "Win ten games.", "rarity": "uncommon", "kind": "badge", "symbol": "laurel", "priority": 401, "family": "wins", "metric": "gamesWon", "target": 10, "unit": "wins"},
  "wins_50": {"id": "wins_50", "name": "Contender", "description": "Win fifty games.", "rarity": "rare", "kind": "badge", "symbol": "laurel", "priority": 501, "family": "wins", "metric": "gamesWon", "target": 50, "unit": "wins"},
  "wins_200": {"id": "wins_200", "name": "Champion", "description": "Win two hundred games.", "rarity": "epic", "kind": "badge", "symbol": "laurel", "priority": 601, "family": "wins", "metric": "gamesWon", "target": 200, "unit": "wins"},
  "bingo_25": {"id": "bingo_25", "name": "Bingo Hunter", "description": "Play twenty-five bingos.", "rarity": "uncommon", "kind": "badge", "symbol": "flame", "priority": 402, "family": "craft", "metric": "bingosPlayed", "target": 25, "unit": "bingos"},
  "bingo_100": {"id": "bingo_100", "name": "Bingo Machine", "description": "Play one hundred bingos.", "rarity": "rare", "kind": "badge", "symbol": "flame", "priority": 502, "family": "craft", "metric": "bingosPlayed", "target": 100, "unit": "bingos"},
  "best_play_75": {"id": "best_play_75", "name": "Big Play", "description": "Score 75 points in a single play.", "rarity": "uncommon", "kind": "badge", "symbol": "flame", "priority": 403, "family": "craft", "metric": "bestPlay", "target": 75, "unit": "points"},
  "best_play_100": {"id": "best_play_100", "name": "Century Play", "description": "Score 100 points in a single play.", "rarity": "epic", "kind": "badge", "symbol": "flame", "priority": 602, "family": "craft", "metric": "bestPlay", "target": 100, "unit": "points"},
  "high_game_600": {"id": "high_game_600", "name": "Six Hundred", "description": "Score 600 in a single game.", "rarity": "epic", "kind": "badge", "symbol": "star", "priority": 603, "family": "craft", "metric": "highGame", "target": 600, "unit": "points"},
  "rating_1600": {"id": "rating_1600", "name": "1600 Club", "description": "Reach a 1600 rating after ten games.", "rarity": "rare", "kind": "badge", "symbol": "star", "priority": 503, "family": "rating", "metric": "bestRating", "target": 1600, "minGames": 10, "unit": "rating"},
  "rating_1800": {"id": "rating_1800", "name": "1800 Club", "description": "Reach an 1800 rating after ten games.", "rarity": "epic", "kind": "badge", "symbol": "star", "priority": 604, "family": "rating", "metric": "bestRating", "target": 1800, "minGames": 10, "unit": "rating"},
  "rating_2000": {"id": "rating_2000", "name": "2000 Club", "description": "Reach a 2000 rating after ten games.", "rarity": "legendary", "kind": "badge", "symbol": "star", "priority": 701, "family": "rating", "metric": "bestRating", "target": 2000, "minGames": 10, "unit": "rating"},
  "daily_7": {"id": "daily_7", "name": "Seven Days", "description": "Hold a seven-day Daily streak.", "rarity": "uncommon", "kind": "badge", "symbol": "bolt", "priority": 404, "family": "streaks", "metric": "dailyBestStreak", "target": 7, "unit": "day streak"},
  "daily_30": {"id": "daily_30", "name": "Month of Words", "description": "Hold a thirty-day Daily streak.", "rarity": "rare", "kind": "badge", "symbol": "bolt", "priority": 504, "family": "streaks", "metric": "dailyBestStreak", "target": 30, "unit": "day streak"},
  "forge_14": {"id": "forge_14", "name": "Forge Fortnight", "description": "Hold a fourteen-day Forge streak.", "rarity": "rare", "kind": "badge", "symbol": "bolt", "priority": 505, "family": "streaks", "metric": "forgeBestStreak", "target": 14, "unit": "day streak"},
  "all_formats": {"id": "all_formats", "name": "All Formats", "description": "Play Rapid, Regular, Blitz and NWL.", "rarity": "rare", "kind": "badge", "symbol": "compass", "priority": 506, "family": "explorer", "metric": "formatsPlayed", "target": 4, "unit": "formats"},
  "two_lexicons": {"id": "two_lexicons", "name": "Two Lexicons", "description": "Play both CSW and NWL games.", "rarity": "uncommon", "kind": "badge", "symbol": "compass", "priority": 405, "family": "explorer", "metric": "lexiconsPlayed", "target": 2, "unit": "lexicons"},
  "host_first": {"id": "host_first", "name": "Host", "description": "Host your first tournament.", "rarity": "uncommon", "kind": "badge", "symbol": "target", "priority": 406, "family": "events"},
  "beta_tester": {"id": "beta_tester", "name": "Beta Tester", "description": "Helped test Koala before the crowd arrived.", "rarity": "rare", "kind": "badge", "symbol": "star", "priority": 550, "family": "events"},
  "patron_joey": {"id": "patron_joey", "name": "Joey Tier", "description": "Gave ₦2,000+ during Koala's 2026 Founding Patron Drive.", "rarity": "common", "kind": "badge", "symbol": "leaf", "priority": 580, "family": "patrons", "thresholdLabel": "₦2,000+"},
  "patron_bilby": {"id": "patron_bilby", "name": "Bilby Tier", "description": "Gave ₦10,000+ during Koala's 2026 Founding Patron Drive.", "rarity": "uncommon", "kind": "badge", "symbol": "compass", "priority": 620, "family": "patrons", "thresholdLabel": "₦10,000+"},
  "patron_quokka": {"id": "patron_quokka", "name": "Quokka Tier", "description": "Gave ₦25,000+ during Koala's 2026 Founding Patron Drive.", "rarity": "rare", "kind": "badge", "symbol": "star", "priority": 660, "family": "patrons", "thresholdLabel": "₦25,000+"},
  "patron_wombat": {"id": "patron_wombat", "name": "Wombat Tier", "description": "Gave ₦50,000+ during Koala's 2026 Founding Patron Drive.", "rarity": "epic", "kind": "badge", "symbol": "tile", "priority": 700, "family": "patrons", "thresholdLabel": "₦50,000+"},
  "patron_guardian": {"id": "patron_guardian", "name": "Guardian Tier", "description": "Gave ₦150,000+ during Koala's 2026 Founding Patron Drive.", "rarity": "legendary", "kind": "badge", "symbol": "crown", "priority": 830, "family": "patrons", "thresholdLabel": "₦150,000+"},
  "patron_sponsor": {"id": "patron_sponsor", "name": "Sponsor Tier", "description": "Gave ₦500,000+ during Koala's 2026 Founding Patron Drive.", "rarity": "legendary", "kind": "badge", "symbol": "bolt", "priority": 850, "family": "patrons", "thresholdLabel": "₦500,000+"},
};

export const BACKFILL_DETAIL = "retroactive";

export function familyLabel(family: string): string {
  return BADGE_FAMILIES.find((e) => e.id === family)?.label ?? family;
}

export function sanitizeAchievements(raw: unknown): UserAchievement[] {
  if (!Array.isArray(raw)) return [];
  const out: UserAchievement[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const badgeId = typeof obj.badgeId === "string" ? obj.badgeId : "";
    const eventId = typeof obj.eventId === "string" ? obj.eventId : undefined;
    const key = `${badgeId}:${eventId ?? "global"}`;
    if (!BADGES[badgeId] || seen.has(key)) continue;
    seen.add(key);
    out.push({
      badgeId,
      earnedAt: typeof obj.earnedAt === "number" && Number.isFinite(obj.earnedAt) ? obj.earnedAt : Date.now(),
      ...(eventId ? { eventId } : {}),
      ...(typeof obj.season === "string" ? { season: obj.season } : {}),
      ...(typeof obj.detail === "string" ? { detail: obj.detail.slice(0, 120) } : {}),
    });
  }
  return out;
}

export function highestAchievement(
  achievements: UserAchievement[] | undefined,
  kind?: BadgeKind,
): { achievement: UserAchievement; badge: BadgeDef } | null {
  const entries = sanitizeAchievements(achievements)
    .map((achievement) => ({ achievement, badge: BADGES[achievement.badgeId] }))
    .filter((entry): entry is { achievement: UserAchievement; badge: BadgeDef } =>
      Boolean(entry.badge) && (!kind || entry.badge.kind === kind),
    )
    .sort((a, b) => b.badge.priority - a.badge.priority);
  return entries[0] ?? null;
}

export interface AchievementSignals {
  gamesPlayed: number; gamesWon: number; bingosPlayed: number; challengesWon: number;
  bestPlay: number; highGame: number; bestRating: number; dailyBestStreak: number;
  forgeBestStreak: number; formatsPlayed: number; lexiconsPlayed: number;
}

export function achievementSignals(sources: {
  stats?: { gamesPlayed?: number; gamesWon?: number; bingosPlayed?: number; challengesWon?: number; bestPlay?: number; highGame?: number; bucketStats?: Partial<Record<string, { gamesPlayed?: number } | undefined>> } | null;
  ratings?: Partial<Record<string, number>> | null;
  dailyBestStreak?: number; forgeBestStreak?: number;
}): AchievementSignals {
  const stats = sources.stats ?? null;
  const bucketGames = (key: string) => stats?.bucketStats?.[key]?.gamesPlayed ?? 0;
  const ratings = sources.ratings ?? {};
  const CSW = ["cswRapid", "cswRegular", "cswBlitz"];
  const ALL = [...CSW, "nwlRapid"];
  const cswPlayed = CSW.some((k) => bucketGames(k) > 0);
  const nwlPlayed = bucketGames("nwlRapid") > 0;
  const playedRatings = ALL.filter((k) => bucketGames(k) > 0).map((k) => {
    const v = ratings[k];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  });
  return {
    gamesPlayed: stats?.gamesPlayed ?? 0,
    gamesWon: stats?.gamesWon ?? 0,
    bingosPlayed: stats?.bingosPlayed ?? 0,
    challengesWon: stats?.challengesWon ?? 0,
    bestPlay: stats?.bestPlay ?? 0,
    highGame: stats?.highGame ?? 0,
    bestRating: Math.max(0, ...playedRatings),
    dailyBestStreak: sources.dailyBestStreak ?? 0,
    forgeBestStreak: sources.forgeBestStreak ?? 0,
    formatsPlayed: ALL.filter((k) => bucketGames(k) > 0).length,
    lexiconsPlayed: (cswPlayed ? 1 : 0) + (nwlPlayed ? 1 : 0),
  };
}

export interface AchievementProgress { current: number; target: number; ratio: number; unit: string; ready: boolean; }

export function achievementProgress(badgeId: string, signals: AchievementSignals): AchievementProgress | null {
  const badge = BADGES[badgeId];
  if (!badge || !badge.metric || badge.target === undefined) return null;
  const ready = !badge.minGames || signals.gamesPlayed >= badge.minGames;
  if (!ready) {
    const games = signals.gamesPlayed;
    const target = badge.minGames ?? 1;
    return { current: Math.min(games, target), target, ratio: target > 0 ? Math.max(0, Math.min(1, games / target)) : 1, unit: "games", ready: false };
  }
  const current = signals[badge.metric];
  return {
    current: Math.min(current, badge.target),
    target: badge.target,
    ratio: badge.target > 0 ? Math.max(0, Math.min(1, current / badge.target)) : 1,
    unit: badge.unit ?? badge.metric,
    ready: true,
  };
}
