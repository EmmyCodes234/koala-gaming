import crypto from "crypto";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { PrivateUser, PublicUser } from "./authStore";
import { getUserById } from "./authStore";
import { convexMutation, convexPublicQuery, convexQuery } from "./convex";
import { createGameRecord, getStoredGameById, type StoredGameRecord } from "./gameStore";
import type { DictionaryName } from "./ackeePool";
import type { ChallengeRule } from "@/lib/gameFormat";
import { resolveBiggies, resolveLiveBiggies, type BiggiesGameLike } from "@/lib/vegasBiggies";

/**
 * Koala Vegas bout orchestration (Next server). Owns validation, invite
 * tokens, the coin toss, next-game creation, and the idempotent sync that
 * derives Biggies from finished games and advances the bout. Convex holds
 * the durable bout state; this module is the only writer via serverKey.
 */

export type BoutDoc = Doc<"bouts">;
export type BoutGameDoc = Doc<"boutGames">;

const INVITE_TTL_MS = 7 * 24 * 60 * 60_000;

function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function expiryFor(scheduledStartAt: number | undefined, now: number): number {
  const inviteExpiry = now + INVITE_TTL_MS;
  if (!scheduledStartAt) return inviteExpiry;
  return Math.min(inviteExpiry, scheduledStartAt + 60 * 60_000);
}

type Conditions = {
  title?: string;
  description?: string;
  formatBestOf: number;
  gamesRequiredToWin: number;
  matchStakeKobo: number;
  biggieValueKobo: number;
  rated: boolean;
  dictionary: string;
  minutesPerSide: number;
  challengeRule: string;
  visibility: string;
  scheduledStartAt?: number;
};

function parseConditions(input: {
  title?: unknown;
  description?: unknown;
  formatBestOf?: unknown;
  stakeNaira?: unknown;
  biggieValueNaira?: unknown;
  rated?: unknown;
  visibility?: unknown;
  scheduledStartAt?: unknown;
}): Conditions | { error: string } {
  const formatBestOf = Number(input.formatBestOf);
  if (!Number.isInteger(formatBestOf) || formatBestOf < 1 || formatBestOf > 15 || formatBestOf % 2 === 0) {
    return { error: "Format must be an odd best-of from 1 to 15." };
  }
  const toKobo = (v: unknown): number | null => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
    return Math.round(n * 100);
  };
  const matchStakeKobo = toKobo(input.stakeNaira ?? 0);
  const biggieValueKobo = toKobo(input.biggieValueNaira ?? 0);
  if (matchStakeKobo === null || biggieValueKobo === null) {
    return { error: "Stake and Biggie value must be amounts of ₦10,000,000 or less." };
  }
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 80) || undefined : undefined;
  const description =
    typeof input.description === "string" ? input.description.trim().slice(0, 500) || undefined : undefined;
  const scheduledStartAt =
    typeof input.scheduledStartAt === "number" && Number.isFinite(input.scheduledStartAt) && input.scheduledStartAt > 0
      ? Math.round(input.scheduledStartAt)
      : undefined;
  return {
    title,
    description,
    formatBestOf,
    gamesRequiredToWin: Math.floor(formatBestOf / 2) + 1,
    matchStakeKobo,
    biggieValueKobo,
    rated: input.rated !== false,
    dictionary: "CSW24",
    minutesPerSide: 10,
    challengeRule: "double",
    visibility: input.visibility === "unlisted" ? "unlisted" : "public",
    scheduledStartAt,
  };
}

async function loadBout(boutId: Id<"bouts">): Promise<BoutDoc | null> {
  return convexQuery<BoutDoc | null>(api.vegas.getBoutAdmin, { boutId });
}

export type CreateBoutResult =
  | { ok: true; id: Id<"bouts">; inviteToken: string }
  | { ok: false; error: string; status: number };

export async function createBout(
  user: PrivateUser,
  input: {
    mode?: unknown;
    invitedHandle?: unknown;
    title?: unknown;
    description?: unknown;
    formatBestOf?: unknown;
    stakeNaira?: unknown;
    biggieValueNaira?: unknown;
    rated?: unknown;
    visibility?: unknown;
    scheduledStartAt?: unknown;
  },
): Promise<CreateBoutResult> {
  const conditions = parseConditions(input);
  if ("error" in conditions) return { ok: false, error: conditions.error, status: 400 };

  let playerTwoId: string | undefined;
  let invitedPlayerId: string | undefined;
  if (input.mode === "direct") {
    const invitedHandle = typeof input.invitedHandle === "string" ? input.invitedHandle.trim() : "";
    if (!invitedHandle) return { ok: false, error: "Pick the player you’re challenging.", status: 400 };
    const invited = await getUserByIdOrHandle(invitedHandle);
    if (!invited) return { ok: false, error: `No registered Koala account found for ${invitedHandle.startsWith("@") ? invitedHandle : `@${invitedHandle}`}.`, status: 400 };
    if (invited.id === user.id) return { ok: false, error: "You can’t challenge yourself, pick someone else.", status: 400 };
    playerTwoId = invited.id;
    invitedPlayerId = invited.id;
  } else if (typeof input.invitedHandle === "string" && input.invitedHandle.trim()) {
    const invited = await getUserByIdOrHandle(input.invitedHandle);
    if (!invited) return { ok: false, error: "That directed invite handle has no Koala account.", status: 400 };
    invitedPlayerId = invited.id;
  }

  const now = Date.now();
  const inviteToken = crypto.randomBytes(24).toString("hex");
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.createBout, {
    creatorId: user.id,
    playerTwoId,
    invitedPlayerId,
    inviteTokenHash: sha256Hex(inviteToken),
    expiresAt: expiryFor(conditions.scheduledStartAt, now),
    now,
    ...conditions,
  })) as { ok?: unknown; id?: unknown };
  if (res?.ok !== true || typeof res.id !== "string") {
    return { ok: false, error: "Could not create the bout. Try again in a moment.", status: 500 };
  }
  if (invitedPlayerId && invitedPlayerId !== user.id) {
    void import("./push")
      .then(({ notifyVegasInvite }) =>
        notifyVegasInvite({
          boutId: String(res.id),
          invitedUserId: invitedPlayerId!,
          creatorHandle: user.handle,
          creatorName: user.fullName || user.handle,
          bestOf: conditions.formatBestOf,
          inviteToken: playerTwoId ? undefined : inviteToken,
        }),
      )
      .catch((err) => console.error("[push] vegas invite failed", err));
  }
  return { ok: true, id: res.id as Id<"bouts">, inviteToken };
}

async function getUserByIdOrHandle(handleRaw: string): Promise<PublicUser | null> {
  const clean = handleRaw.trim().replace(/^@/, "");
  if (!clean) return null;
  if (clean.startsWith("usr_")) return getUserById(clean).catch(() => null);
  const { getPrivateUserByHandle } = await import("./authStore");
  const priv = await getPrivateUserByHandle(clean).catch(() => null);
  return priv ? getUserById(priv.id).catch(() => null) : null;
}

export async function acceptBout(
  user: PrivateUser,
  boutId: Id<"bouts">,
  token: string | undefined,
): Promise<{ ok: boolean; error?: string }> {
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.acceptBout, {
    boutId,
    userId: user.id,
    token,
    now: Date.now(),
  })) as { ok?: unknown; error?: unknown };
  return res?.ok === true ? { ok: true } : { ok: false, error: typeof res?.error === "string" ? res.error : "Could not accept this bout." };
}

export async function declineBout(user: PrivateUser, boutId: Id<"bouts">): Promise<{ ok: boolean; error?: string }> {
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.declineBout, {
    boutId,
    userId: user.id,
    now: Date.now(),
  })) as { ok?: unknown; error?: unknown };
  return res?.ok === true ? { ok: true } : { ok: false, error: typeof res?.error === "string" ? res.error : "Could not decline this bout." };
}

export async function cancelBout(user: PrivateUser, boutId: Id<"bouts">): Promise<{ ok: boolean; error?: string }> {
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.cancelBout, {
    boutId,
    actorUserId: user.id,
    now: Date.now(),
  })) as { ok?: unknown; error?: unknown };
  return res?.ok === true ? { ok: true } : { ok: false, error: typeof res?.error === "string" ? res.error : "Could not cancel this bout." };
}

export async function editBout(
  user: PrivateUser,
  boutId: Id<"bouts">,
  input: Parameters<typeof parseConditions>[0],
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const bout = await loadBout(boutId);
  if (!bout) return { ok: false, error: "Bout not found.", status: 404 };
  if (bout.creatorId !== user.id) return { ok: false, error: "Only the creator can edit these conditions.", status: 403 };
  const conditions = parseConditions(input);
  if ("error" in conditions) return { ok: false, error: conditions.error, status: 400 };
  const now = Date.now();
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.editBout, {
    boutId,
    creatorId: user.id,
    expiresAt: expiryFor(conditions.scheduledStartAt ?? bout.scheduledStartAt, now),
    now,
    ...conditions,
  })) as { ok?: unknown; error?: unknown };
  return res?.ok === true ? { ok: true } : { ok: false, error: typeof res?.error === "string" ? res.error : "Could not save the changes.", status: 409 };
}

export async function regenerateInviteLink(
  user: PrivateUser,
  boutId: Id<"bouts">,
): Promise<{ ok: boolean; error?: string; inviteToken?: string }> {
  const inviteToken = crypto.randomBytes(24).toString("hex");
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.regenerateInviteToken, {
    boutId,
    creatorId: user.id,
    inviteTokenHash: sha256Hex(inviteToken),
    now: Date.now(),
  })) as { ok?: unknown; error?: unknown };
  return res?.ok === true ? { ok: true, inviteToken } : { ok: false, error: typeof res?.error === "string" ? res.error : "Could not regenerate the link." };
}

export async function startBout(user: PrivateUser, boutId: Id<"bouts">): Promise<{ ok: boolean; error?: string }> {
  const bout = await loadBout(boutId);
  if (!bout) return { ok: false, error: "Bout not found." };
  if (user.id !== bout.playerOneId && user.id !== bout.playerTwoId) {
    return { ok: false, error: "Only the two players can start this bout." };
  }
  if (bout.status !== "ready") return { ok: false, error: "Both players must accept the current conditions first." };
  const firstPlayerIndex = crypto.randomInt(2);
  const res = (await convexMutation<Record<string, unknown>>(api.vegas.beginBout, {
    boutId,
    firstPlayerIndex,
    now: Date.now(),
  })) as { ok?: unknown; error?: unknown };
  if (res?.ok !== true) return { ok: false, error: typeof res?.error === "string" ? res.error : "Could not start the bout." };
  await ensureNextGame(boutId).catch(() => undefined);
  return { ok: true };
}

async function ensureNextGame(boutId: Id<"bouts">): Promise<void> {
  const bout = await loadBout(boutId);
  if (!bout || bout.status !== "in_progress" || !bout.playerTwoId) return;
  const gameNumber = bout.currentGameNumber;
  const first = bout.firstPlayerIndex ?? 0;
  const seat0BoutPlayer = gameNumber % 2 === 1 ? first : 1 - first;
  const seatPlayerIds =
    seat0BoutPlayer === 0 ? [bout.playerOneId, bout.playerTwoId] : [bout.playerTwoId, bout.playerOneId];
  const reserved = (await convexMutation<Record<string, unknown>>(api.vegas.reserveNextGame, {
    boutId,
    gameNumber,
    seatPlayerIds,
    now: Date.now(),
  })) as { ok?: unknown; boutGameId?: unknown; existing?: unknown; gameId?: unknown };
  if (reserved?.ok !== true || typeof reserved.boutGameId !== "string") return;
  const boutGameId = reserved.boutGameId as Id<"boutGames">;
  if (reserved.existing === true && typeof reserved.gameId === "string" && reserved.gameId) return;
  const [seat0User, seat1User] = await Promise.all([
    getUserById(seatPlayerIds[0] as string).catch(() => null),
    getUserById(seatPlayerIds[1] as string).catch(() => null),
  ]);
  if (!seat0User || !seat1User) return;
  try {
    const game = await createGameRecord({
      mode: "friend",
      creator: seat0User,
      opponentUser: seat1User,
      dictionary: bout.dictionary as DictionaryName,
      minutesPerSide: bout.minutesPerSide,
      challengeRule: bout.challengeRule as ChallengeRule,
      rated: bout.rated,
      seriesId: boutId,
      seriesGameNumber: gameNumber,
      boutMeta: { boutId, boutGameId, gameNumber },
      vegasScoring: true,
    });
    await convexMutation(api.vegas.attachGameId, { boutGameId, gameId: game.id, now: Date.now() });
  } catch {
    // e.g. a player is mid-game elsewhere, the pending slot stays reserved
    // and the sweeper retries creation on the next pass.
  }
}

function seatToBoutPlayer(bout: BoutDoc, boutGame: { seatPlayerIds: string[] }, seat: 0 | 1): 0 | 1 {
  return boutGame.seatPlayerIds[seat] === bout.playerOneId ? 0 : 1;
}

async function resolveBoutGame(bout: BoutDoc, gameRow: { id: Id<"boutGames">; gameId?: string; seatPlayerIds: string[] }, game: StoredGameRecord): Promise<void> {
  const derivation = resolveBiggies(game as unknown as BiggiesGameLike);
  const isVoid =
    /void/i.test(game.endReason ?? "") ||
    (game.winnerIndex === undefined && /abort/i.test(game.endReason ?? ""));
  const isDraw = game.winnerIndex === "draw";
  const winnerBoutPlayer =
    typeof game.winnerIndex === "number" ? seatToBoutPlayer(bout, gameRow, game.winnerIndex) : null;
  const seat0IsBoutP1 = gameRow.seatPlayerIds[0] === bout.playerOneId;
  await convexMutation(api.vegas.recordGameResolution, {
    boutGameId: gameRow.id,
    now: Date.now(),
    winnerBoutPlayer,
    isDraw,
    isVoid,
    playerOneScore: seat0IsBoutP1 ? game.playerOne.score : game.playerTwo.score,
    playerTwoScore: seat0IsBoutP1 ? game.playerTwo.score : game.playerOne.score,
    endReason: game.endReason,
    awards: isVoid
      ? []
      : derivation.awards.map((a) => ({
          category: a.category,
          boutPlayerIndex: seatToBoutPlayer(bout, gameRow, a.playerIndex),
          resolutionType: a.resolutionType,
          sourceTurn: a.turn,
        })),
  });
}

const boutLocks = new Map<string, Promise<unknown>>();
function withBoutLock<T>(boutId: string, fn: () => Promise<T>): Promise<T> {
  const prev = boutLocks.get(boutId) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  boutLocks.set(
    boutId,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

/**
 * Idempotent reconciliation: derive Biggies for any finished bout games the
 * resolution mutation hasn't recorded yet (covers every completion path
 * moves, resigns, timeout sweeps, director settles), then advance the bout
 * by creating the next game when needed. Safe to call on every centre load
 * and from the background sweeper.
 */
export async function syncBout(boutId: Id<"bouts">): Promise<void> {
  return withBoutLock(boutId, async () => {
    const bout = await loadBout(boutId);
    if (!bout) return;
    if (bout.status === "awaiting_opponent" && Date.now() > bout.expiresAt) {
      await convexMutation(api.vegas.cancelBout, { boutId, actorUserId: bout.creatorId, now: Date.now() }).catch(() => undefined);
      return;
    }
    if (bout.status !== "in_progress") return;
    const centre = await convexPublicQuery<Record<string, unknown>>(api.vegas.getBoutPublic, {
      boutId,
      viewerUserId: bout.playerOneId,
    });
    const games = (centre?.games as { id: Id<"boutGames">; gameId?: string; seatPlayerIds: string[]; status: string }[]) ?? [];
    for (const row of games) {
      if (!row.gameId || (row.status !== "pending" && row.status !== "live")) continue;
      const game = await getStoredGameById(row.gameId).catch(() => null);
      if (!game || game.status !== "done") continue;
      await resolveBoutGame(bout, row, game);
    }
    await ensureNextGame(boutId).catch(() => undefined);
  });
}

export async function syncAllActiveBouts(): Promise<void> {
  const rows = await convexQuery<BoutDoc[]>(api.vegas.listActiveBouts, {});
  for (const row of rows) {
    await syncBout(row._id).catch(() => undefined);
  }
}

let sweeperStarted = false;
export function startVegasSweeper(intervalMs = 30_000): void {
  if (sweeperStarted) return;
  sweeperStarted = true;
  const timer = setInterval(() => {
    void syncAllActiveBouts().catch(() => undefined);
  }, intervalMs);
  (timer as unknown as { unref?: () => void }).unref?.();
}

export async function listMyBouts(userId: string): Promise<BoutDoc[]> {
  return convexQuery<BoutDoc[]>(api.vegas.listMyBouts, { userId });
}

export type BoutCentreData = {
  centre: Awaited<ReturnType<typeof fetchCentre>>;
  players: [PublicUser | null, PublicUser | null];
  viewerBoutPlayerIndex: 0 | 1 | null;
};

async function fetchCentre(boutId: Id<"bouts">, viewerUserId: string | undefined, token: string | undefined) {
  return convexPublicQuery<Record<string, unknown> | null>(api.vegas.getBoutPublic, {
    boutId,
    token,
    viewerUserId,
  });
}

export async function getBoutCentre(
  boutId: Id<"bouts">,
  viewerUserId: string | undefined,
  token?: string,
): Promise<BoutCentreData | null> {
  await syncBout(boutId).catch(() => undefined);
  const centre = await fetchCentre(boutId, viewerUserId, token);
  if (!centre) return null;
  const bout = (await loadBout(boutId).catch(() => null)) ?? (centre.bout as BoutDoc);
  const centrePlayers = (centre.players as [PublicUser | null, PublicUser | null] | undefined) ?? [null, null];
  const [p1, p2] = centrePlayers;
  const viewerBoutPlayerIndex: 0 | 1 | null = viewerUserId
    ? viewerUserId === bout.playerOneId
      ? 0
      : viewerUserId === bout.playerTwoId
        ? 1
        : null
    : null;
  // Live Biggies preview: played-and-secured categories from the current
  // game, derived server-side from the authoritative game record. These are
  // provisional stamps only, completion resolution stays the source of truth.
  let liveAwards: { boutGameId: string; awards: { category: string; boutPlayerIndex: number; resolutionType: string; sourceTurn?: number }[] } | null = null;
  const centreGames = (centre.games as { id: string; gameId?: string; seatPlayerIds: string[]; status: string }[] | undefined) ?? [];
  const liveRow = centreGames.find((g) => (g.status === "pending" || g.status === "live") && g.gameId);
  if (liveRow?.gameId) {
    const game = await getStoredGameById(liveRow.gameId).catch(() => null);
    if (game && game.status === "live") {
      const derivation = resolveLiveBiggies(game as unknown as BiggiesGameLike);
      liveAwards = {
        boutGameId: liveRow.id,
        awards: derivation.awards.map((a) => ({
          category: a.category,
          boutPlayerIndex: liveRow.seatPlayerIds[a.playerIndex] === bout.playerOneId ? 0 : 1,
          resolutionType: a.resolutionType,
          sourceTurn: a.turn,
        })),
      };
    }
  }
  return {
    centre: { ...centre, liveAwards },
    players: [p1, p2] as [PublicUser | null, PublicUser | null],
    viewerBoutPlayerIndex,
  };
}
