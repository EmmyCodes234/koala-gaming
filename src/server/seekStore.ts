import { api } from "../../convex/_generated/api";
import { DictionaryName } from "./ackeePool";
import { getUserById, PublicUser } from "./authStore";
import { convexMutation, convexPublicQuery, convexQuery } from "./convex";
import { createGameRecord, pickRating } from "./gameStore";

export interface OpenSeekRecord {
  id: string;
  creatorUserId: string;
  hostName: string;
  hostHandle: string;
  avatarUrl: string;
  countryCode: string;
  rating: number;
  dictionary: DictionaryName;
  minutesPerSide: number;
  challengeRule: "void" | "double" | "five";
  rated: boolean;
  status: "open" | "matched" | "cancelled";
  matchedGameId?: string;
  createdAt: number;
}

export async function listActiveSeeks(): Promise<OpenSeekRecord[]> {
  return await convexPublicQuery<OpenSeekRecord[]>(api.seeks.listActive, { now: Date.now() });
}

export async function findMatchedSeekForUser(userId: string): Promise<OpenSeekRecord | null> {
  return await convexQuery<OpenSeekRecord | null>(api.seeks.findMatchedForUser, {
    userId,
    now: Date.now(),
  });
}

export async function consumeMatchedSeek(userId: string, gameId: string): Promise<void> {
  await convexMutation(api.seeks.consumeMatched, { userId, gameId });
}

export async function createOpenSeek(
  creator: PublicUser,
  options: {
    dictionary: DictionaryName;
    minutesPerSide: number;
    challengeRule: "void" | "double" | "five";
    rated: boolean;
  },
): Promise<OpenSeekRecord> {
  const seek: OpenSeekRecord = {
    id: `seek_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    creatorUserId: creator.id,
    hostName: creator.fullName,
    hostHandle: creator.handle,
    avatarUrl: creator.avatarUrl,
    countryCode: creator.countryCode,
    rating: pickRating(creator, options.dictionary, options.minutesPerSide),
    dictionary: options.dictionary,
    minutesPerSide: options.minutesPerSide,
    challengeRule: options.challengeRule,
    rated: options.rated,
    status: "open",
    createdAt: Date.now(),
  };

  await convexMutation(api.seeks.create, { seek });
  return seek;
}

export async function cancelOpenSeek(seekId: string, userId: string): Promise<boolean> {
  await convexMutation(api.seeks.cancel, { id: seekId, userId });
  return true;
}

export async function acceptOpenSeek(
  seekId: string,
  acceptor: PublicUser,
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  const claimed = await convexMutation<
    { ok: true; seek: OpenSeekRecord } | { ok: false; error: string }
  >(api.seeks.claim, { id: seekId, acceptorId: acceptor.id });
  if (!claimed.ok) return claimed;

  const seek = claimed.seek;

  const creatorUser: PublicUser = (await getUserById(seek.creatorUserId)) ?? {
    id: seek.creatorUserId,
    handle: seek.hostHandle,
    fullName: seek.hostName,
    countryCode: seek.countryCode,
    avatarUrl: seek.avatarUrl,
    bio: "",
    ratings: {
      cswRapid: seek.rating,
      cswRegular: seek.rating,
      cswBlitz: seek.rating,
      nwlRapid: seek.rating,
    },
    online: true,
  };

  try {
    const game = await createGameRecord({
      mode: "seek",
      creator: creatorUser,
      opponentUser: acceptor,
      dictionary: seek.dictionary,
      minutesPerSide: seek.minutesPerSide,
      challengeRule: seek.challengeRule,
      rated: seek.rated,
    });
    await convexMutation(api.seeks.markMatched, { id: seek.id, gameId: game.id });
    return { ok: true, gameId: game.id };
  } catch (e) {
    // Never leave a claimed-but-gameless seek behind.
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    throw e;
  }
}
