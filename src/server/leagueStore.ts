import { api } from "../../convex/_generated/api";
import type { PrivateUser } from "./authStore";
import { convexMutation, convexPublicQuery, convexQuery } from "./convex";

/**
 * Koala League Season 1 registrations. The captain's Koala session (Next
 * server) is the identity; handles are resolved to users here, then the
 * trusted Convex mutation enforces squad/name uniqueness.
 */

export const LEAGUE_SEASON = "2027-s1";
const REGISTRATION_CLOSE_MS = Date.parse("2027-01-10T23:59:00+01:00");
const SQUAD_SIZE = 6;

export type PublicLeagueTeam = {
  teamName: string;
  captainHandle: string;
  playerHandles: string[];
  status: string;
  logoUrl: string | null;
  createdAt: number;
};

type UserData = {
  id?: unknown;
  handle?: unknown;
  isGuest?: unknown;
} | null;

function normalizeHandle(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/^@/, "").toLowerCase() : "";
}

export type RegisterResult =
  | { ok: true; teamName: string; position: number; status: string; teamsRegistered: number; claimed: boolean }
  | { ok: false; error: string; status: number };

export async function registerLeagueTeam(
  user: PrivateUser | null,
  input: { teamName: unknown; contact: unknown; handles: unknown },
): Promise<RegisterResult> {
  if (Date.now() > REGISTRATION_CLOSE_MS) {
    return { ok: false, error: "Registration closed on 10 January. The draw is next — see you at the fixtures.", status: 409 };
  }
  const teamName = typeof input.teamName === "string" ? input.teamName.trim() : "";
  if (teamName.length < 2 || teamName.length > 40) {
    return { ok: false, error: "Team name must be 2–40 characters.", status: 400 };
  }
  const contact = typeof input.contact === "string" ? input.contact.trim() : "";
  if (contact.length < 7 || contact.length > 120) {
    return { ok: false, error: "Captain contact must be a WhatsApp number or email (7–120 characters).", status: 400 };
  }
  const rawHandles = Array.isArray(input.handles) ? input.handles : [];
  const handles = rawHandles.map(normalizeHandle).filter(Boolean);
  if (handles.length < 1 || handles.length > SQUAD_SIZE || handles.some((h) => !/^[a-z0-9_]{3,20}$/.test(h))) {
    return {
      ok: false,
      error: `Add the captain now, plus up to ${SQUAD_SIZE - 1} more squad handles — interest first, complete six by 10 January.`,
      status: 400,
    };
  }
  if (new Set(handles).size !== handles.length) {
    return { ok: false, error: "A squad cannot contain the same player twice.", status: 400 };
  }
  const captainLower = handles[0] ?? "";
  if (user && captainLower !== normalizeHandle(user.handle)) {
    return {
      ok: false,
      error: `Captain handle must match your logged-in account (@${user.handle}). Log in as the captain to register them.`,
      status: 400,
    };
  }

  const players: { userId: string; handle: string }[] = [];
  let captainHandle = handles[0] ?? "";
  for (const handleLower of handles) {
    const data = (await convexQuery<UserData>(api.users.getByHandle, { handleLower })) ?? null;
    const id = data && typeof data.id === "string" ? data.id : "";
    const handle = data && typeof data.handle === "string" ? data.handle : "";
    if (!data || !id || !handle) {
      return { ok: false, error: `No Koala account found for @${handleLower}. Check the spelling and try again.`, status: 400 };
    }
    if (data.isGuest === true || handleLower.startsWith("guest_")) {
      return { ok: false, error: `@${handleLower} is a guest account. League players need a registered Koala account.`, status: 400 };
    }
    if (handleLower === captainLower) captainHandle = handle;
    players.push({ userId: id, handle });
  }

  const res = (await convexMutation<Record<string, unknown>>(api.leagues.registerTeam, {
    season: LEAGUE_SEASON,
    teamName,
    captainUserId: user?.id ?? "",
    captainHandle,
    contact,
    players,
    claimed: Boolean(user),
  })) as { ok?: unknown; error?: unknown; position?: unknown; status?: unknown; teamsRegistered?: unknown; claimed?: unknown };

  if (res?.ok !== true) {
    return {
      ok: false,
      error: typeof res?.error === "string" ? res.error : "Registration failed. Try again in a moment.",
      status: 409,
    };
  }
  return {
    ok: true,
    teamName,
    position: typeof res.position === "number" ? res.position : 0,
    status: typeof res.status === "string" ? res.status : "registered",
    teamsRegistered: typeof res.teamsRegistered === "number" ? res.teamsRegistered : 0,
    claimed: typeof res.claimed === "boolean" ? res.claimed : Boolean(user),
  };
}

export async function withdrawLeagueTeam(
  user: PrivateUser,
): Promise<{ ok: boolean; error?: string; teamName?: string }> {
  const res = (await convexMutation<Record<string, unknown>>(api.leagues.withdrawTeam, {
    season: LEAGUE_SEASON,
    captainUserId: user.id,
    captainHandle: user.handle,
  })) as { ok?: unknown; error?: unknown; teamName?: unknown };
  if (res?.ok !== true) {
    return { ok: false, error: typeof res?.error === "string" ? res.error : "Nothing to withdraw." };
  }
  return { ok: true, teamName: typeof res.teamName === "string" ? res.teamName : undefined };
}

export async function listLeagueRegistrationsPublic(): Promise<PublicLeagueTeam[]> {
  try {
    const rows = await convexPublicQuery<unknown>(api.leagues.listPublicRegistrations, {
      season: LEAGUE_SEASON,
    });
    return Array.isArray(rows) ? (rows as PublicLeagueTeam[]) : [];
  } catch {
    return [];
  }
}

/** Signed Convex storage URL for a captain logo upload (browser uploads direct). */
export async function signTeamLogoUpload(user: PrivateUser): Promise<string> {
  void user;
  return convexMutation<string>(api.leagues.generateLogoUploadUrl, {});
}

export async function attachTeamLogo(
  user: PrivateUser,
  storageId: unknown,
): Promise<{ ok: boolean; error?: string; teamName?: string }> {
  if (typeof storageId !== "string" || !storageId || storageId.length > 128) {
    return { ok: false, error: "Invalid upload reference. Please upload the logo again." };
  }
  const res = (await convexMutation<Record<string, unknown>>(api.leagues.attachLogo, {
    season: LEAGUE_SEASON,
    captainUserId: user.id,
    captainHandle: user.handle,
    storageId,
  })) as { ok?: unknown; error?: unknown; teamName?: unknown };
  if (res?.ok !== true) {
    return { ok: false, error: typeof res?.error === "string" ? res.error : "Could not attach the logo." };
  }
  return { ok: true, teamName: typeof res.teamName === "string" ? res.teamName : undefined };
}
