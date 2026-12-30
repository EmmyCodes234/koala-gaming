import crypto from "crypto";
import { api } from "../../convex/_generated/api";
import { getRatingBucket, isChallengeRule, type ChallengeRule } from "@/lib/gameFormat";
import type { DictionaryName } from "./ackeePool";
import { convexMutation, convexQuery } from "./convex";
import { getUserById, type PublicUser } from "./authStore";

export type ClubRole = "owner" | "director" | "member";
export type ClubMemberStatus = "active" | "pending" | "banned" | "left";
export type ClubJoinMode = "open" | "approval";
export type ClubVisibility = "public" | "private";

export interface ClubDefaults {
  dictionary: DictionaryName;
  minutesPerSide: number;
  incrementSec: number;
  overtimeMinutes: number;
  challengeRule: ChallengeRule;
  rated: boolean;
  vegasScoring: boolean;
}

export interface ClubRecord {
  id: string;
  slug: string;
  name: string;
  nameLower: string;
  description: string;
  city: string;
  countryCode?: string;
  avatarUrl?: string;
  visibility: ClubVisibility;
  joinMode: ClubJoinMode;
  defaults: ClubDefaults;
  ownerUserId: string;
  ownerHandle: string;
  createdAt: number;
  updatedAt: number;
}

export interface ClubMemberRecord {
  id: string;
  clubId: string;
  userId: string;
  handle: string;
  name: string;
  avatarUrl?: string;
  role: ClubRole;
  status: ClubMemberStatus;
  joinedAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface ClubMessageRecord {
  id: string;
  clubId: string;
  userId: string;
  handle: string;
  name: string;
  avatarUrl?: string;
  body: string;
  createdAt: number;
}

export interface ClubAnnouncementRecord {
  id: string;
  clubId: string;
  authorUserId: string;
  authorHandle: string;
  authorName: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ClubListItem extends ClubRecord {
  memberCount: number;
  myRole?: ClubRole;
  myStatus?: ClubMemberStatus;
}

export interface ClubRoomSnapshot {
  now: number;
  club: ClubRecord;
  members: ClubMemberRecord[];
  messages: ClubMessageRecord[];
  announcements: ClubAnnouncementRecord[];
  myMember: ClubMemberRecord | null;
  isDirector: boolean;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || `club-${crypto.randomBytes(3).toString("hex")}`;
}

function normalizeDefaults(raw: Partial<ClubDefaults> | undefined): ClubDefaults {
  const dictionary: DictionaryName = raw?.dictionary === "NWL23" ? "NWL23" : "CSW24";
  const minutes = Number(raw?.minutesPerSide);
  const minutesPerSide = Number.isFinite(minutes) ? Math.min(60, Math.max(1, Math.round(minutes))) : 15;
  const increment = Number(raw?.incrementSec);
  const incrementSec = Number.isFinite(increment) ? Math.min(30, Math.max(0, Math.round(increment))) : 0;
  const overtime = Number(raw?.overtimeMinutes);
  const overtimeMinutes = Number.isFinite(overtime) ? Math.min(15, Math.max(0, Math.round(overtime))) : 5;
  const challengeRule: ChallengeRule = isChallengeRule(raw?.challengeRule) ? raw!.challengeRule : "double";
  return {
    dictionary,
    minutesPerSide,
    incrementSec,
    overtimeMinutes,
    challengeRule,
    rated: raw?.rated !== false,
    vegasScoring: raw?.vegasScoring === true,
  };
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function canManage(club: ClubRecord, member: ClubMemberRecord | null): boolean {
  if (!member || member.status !== "active") return false;
  return member.role === "owner" || member.role === "director" || member.userId === club.ownerUserId;
}

function canOwner(club: ClubRecord, actor: PublicUser): boolean {
  return club.ownerUserId === actor.id;
}

async function memberFromUser(clubId: string, user: PublicUser, role: ClubRole, status: ClubMemberStatus): Promise<ClubMemberRecord> {
  const now = Date.now();
  return {
    id: uid("clm"),
    clubId,
    userId: user.id,
    handle: user.handle,
    name: user.fullName || user.handle,
    avatarUrl: user.avatarUrl,
    role,
    status,
    joinedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export async function listClubs(limit = 120): Promise<ClubListItem[]> {
  const rows = await convexQuery<ClubRecord[]>((api as any).clubs.list, { limit });
  const out: ClubListItem[] = [];
  for (const club of rows) {
    if (club.visibility !== "public") continue;
    const members = await convexQuery<ClubMemberRecord[]>((api as any).clubs.listMembers, { clubId: club.id });
    const activeCount = members.filter((m) => m.status === "active").length;
    out.push({ ...club, memberCount: activeCount });
  }
  return out;
}

export async function listMyClubs(userId: string): Promise<ClubListItem[]> {
  const rows = await convexQuery<(ClubRecord & { myRole?: ClubRole; myStatus?: ClubMemberStatus })[]>((api as any).clubs.listForUser, { userId });
  const out: ClubListItem[] = [];
  for (const club of rows) {
    const members = await convexQuery<ClubMemberRecord[]>((api as any).clubs.listMembers, { clubId: club.id });
    const activeCount = members.filter((m) => m.status === "active").length;
    out.push({ ...club, memberCount: activeCount });
  }
  return out;
}

export async function getClubBySlug(slug: string): Promise<ClubRecord | null> {
  return await convexQuery<ClubRecord | null>((api as any).clubs.getBySlug, { slug });
}

export async function getClubRoom(slug: string, viewerUserId?: string): Promise<ClubRoomSnapshot | null> {
  const club = await getClubBySlug(slug);
  if (!club) return null;
  const bundle = await convexQuery<{
    club: ClubRecord;
    members: ClubMemberRecord[];
    messages: ClubMessageRecord[];
    announcements: ClubAnnouncementRecord[];
  } | null>((api as any).clubs.getRoomBundle, { clubId: club.id });
  if (!bundle) return null;

  const members = [...bundle.members].sort((a, b) => {
    const rank = (r: ClubRole) => (r === "owner" ? 0 : r === "director" ? 1 : 2);
    const rs = (s: ClubMemberStatus) => (s === "active" ? 0 : s === "pending" ? 1 : 2);
    return rank(a.role) - rank(b.role) || rs(a.status) - rs(b.status) || a.joinedAt - b.joinedAt;
  });
  const myMember = viewerUserId ? members.find((m) => m.userId === viewerUserId) ?? null : null;
  const isDirector = canManage(club, myMember);
  const announcements = [...bundle.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);

  // Private clubs: non-members see only the club shell.
  if (club.visibility === "private" && (!myMember || myMember.status !== "active")) {
    return {
      now: Date.now(),
      club,
      members: members.filter((m) => m.status === "active").map((m) => ({ ...m })),
      messages: [],
      announcements: [],
      myMember,
      isDirector: false,
    };
  }

  return {
    now: Date.now(),
    club,
    members,
    messages: bundle.messages,
    announcements,
    myMember,
    isDirector,
  };
}

export async function createClub(actor: PublicUser, input: {
  name: string;
  description?: string;
  city?: string;
  countryCode?: string;
  visibility?: ClubVisibility;
  joinMode?: ClubJoinMode;
  defaults?: Partial<ClubDefaults>;
}): Promise<{ club: ClubRecord; created: boolean; reason?: string }> {
  if (actor.isGuest) throw new Error("SIGN_IN_REQUIRED");
  const name = cleanText(input.name, 60);
  if (name.length < 3) throw new Error("CLUB_NAME_TOO_SHORT");
  const description = cleanText(input.description, 500);
  const city = cleanText(input.city, 60);
  const countryCode = cleanText(input.countryCode, 3).toUpperCase() || undefined;
  const visibility: ClubVisibility = input.visibility === "private" ? "private" : "public";
  const joinMode: ClubJoinMode = input.joinMode === "approval" ? "approval" : "open";
  const defaults = normalizeDefaults(input.defaults);
  const nameLower = name.toLowerCase();

  const existing = await convexQuery<ClubRecord[]>((api as any).clubs.list, { limit: 200 });
  const dup = existing.find((c) => c.nameLower === nameLower);
  if (dup) return { club: dup, created: false, reason: "NAME_TAKEN" };

  const base = slugify(name);
  let slug = base;
  for (let i = 0; i < 5; i++) {
    const taken = await convexQuery<ClubRecord | null>((api as any).clubs.getBySlug, { slug });
    if (!taken) break;
    slug = `${base}-${crypto.randomBytes(2).toString("hex")}`;
  }
  if (!SLUG_RE.test(slug)) slug = `club-${crypto.randomBytes(3).toString("hex")}`;

  const now = Date.now();
  const club: ClubRecord = {
    id: uid("club"),
    slug,
    name,
    nameLower,
    description,
    city,
    countryCode,
    visibility,
    joinMode,
    defaults,
    ownerUserId: actor.id,
    ownerHandle: actor.handle,
    createdAt: now,
    updatedAt: now,
  };
  await convexMutation((api as any).clubs.upsert, { club });
  const ownerMember = await memberFromUser(club.id, actor, "owner", "active");
  await convexMutation((api as any).clubs.upsertMember, { member: ownerMember });
  await convexMutation((api as any).clubs.appendAudit, {
    entry: {
      id: uid("ca"),
      clubId: club.id,
      kind: "club_created",
      actorUserId: actor.id,
      actorHandle: actor.handle,
      createdAt: now,
    },
  });
  return { club, created: true };
}

export async function joinClub(slug: string, actor: PublicUser): Promise<{ ok: boolean; status: ClubMemberStatus | "already"; error?: string }> {
  if (actor.isGuest) return { ok: false, status: "pending", error: "SIGN_IN_REQUIRED" };
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, status: "pending", error: "NOT_FOUND" };
  const existing = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (existing && existing.status === "active") return { ok: true, status: "already" };
  if (existing && existing.status === "pending") return { ok: true, status: "pending" };
  if (existing && existing.status === "banned") return { ok: false, status: "banned", error: "BANNED" };

  const status: ClubMemberStatus = club.joinMode === "approval" && club.ownerUserId !== actor.id ? "pending" : "active";
  const now = Date.now();
  const member: ClubMemberRecord = existing
    ? { ...existing, status, updatedAt: now, handle: actor.handle, name: actor.fullName || actor.handle, avatarUrl: actor.avatarUrl }
    : await memberFromUser(club.id, actor, club.ownerUserId === actor.id ? "owner" : "member", status);
  member.status = status;
  member.updatedAt = now;
  await convexMutation((api as any).clubs.upsertMember, { member });
  await convexMutation((api as any).clubs.appendAudit, {
    entry: { id: uid("ca"), clubId: club.id, kind: status === "pending" ? "join_requested" : "member_joined", actorUserId: actor.id, actorHandle: actor.handle, createdAt: now },
  });
  return { ok: true, status };
}

export async function leaveClub(slug: string, actor: PublicUser): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  if (club.ownerUserId === actor.id) return { ok: false, error: "OWNER_CANNOT_LEAVE" };
  const existing = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!existing) return { ok: true };
  await convexMutation((api as any).clubs.upsertMember, {
    member: { ...existing, status: "left" as ClubMemberStatus, role: "member", updatedAt: Date.now() },
  });
  await convexMutation((api as any).clubs.appendAudit, {
    entry: { id: uid("ca"), clubId: club.id, kind: "member_left", actorUserId: actor.id, actorHandle: actor.handle, createdAt: Date.now() },
  });
  return { ok: true };
}

export async function setClubMemberStatus(
  slug: string,
  actor: PublicUser,
  targetUserId: string,
  status: "active" | "banned",
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const actorMember = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, actorMember)) return { ok: false, error: "FORBIDDEN" };
  if (targetUserId === club.ownerUserId) return { ok: false, error: "CANNOT_MODIFY_OWNER" };
  const target = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: targetUserId });
  if (!target) return { ok: false, error: "NOT_FOUND" };
  if (target.role === "director" && actorMember?.role !== "owner" && actor.id !== club.ownerUserId) {
    return { ok: false, error: "FORBIDDEN" };
  }
  await convexMutation((api as any).clubs.upsertMember, { member: { ...target, status, updatedAt: Date.now() } });
  await convexMutation((api as any).clubs.appendAudit, {
    entry: { id: uid("ca"), clubId: club.id, kind: status === "active" ? "member_approved" : "member_banned", actorUserId: actor.id, actorHandle: actor.handle, targetUserId, createdAt: Date.now() },
  });
  return { ok: true };
}

export async function setClubMemberRole(
  slug: string,
  actor: PublicUser,
  targetUserId: string,
  role: "director" | "member",
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  if (!canOwner(club, actor)) return { ok: false, error: "FORBIDDEN" };
  if (targetUserId === club.ownerUserId) return { ok: false, error: "CANNOT_MODIFY_OWNER" };
  const target = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: targetUserId });
  if (!target || target.status !== "active") return { ok: false, error: "NOT_FOUND" };
  await convexMutation((api as any).clubs.upsertMember, { member: { ...target, role, updatedAt: Date.now() } });
  await convexMutation((api as any).clubs.appendAudit, {
    entry: { id: uid("ca"), clubId: club.id, kind: "member_role_changed", actorUserId: actor.id, actorHandle: actor.handle, targetUserId, role, createdAt: Date.now() },
  });
  return { ok: true };
}

export async function postClubMessage(slug: string, actor: PublicUser, body: string): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!member || member.status !== "active") return { ok: false, error: "FORBIDDEN" };
  const text = cleanText(body, 800);
  if (!text) return { ok: false, error: "EMPTY" };
  const now = Date.now();
  await convexMutation((api as any).clubs.postMessage, {
    message: {
      id: uid("cm"),
      clubId: club.id,
      userId: actor.id,
      handle: actor.handle,
      name: actor.fullName || actor.handle,
      avatarUrl: actor.avatarUrl,
      body: text,
      createdAt: now,
    },
  });
  return { ok: true };
}

export async function postClubAnnouncement(
  slug: string,
  actor: PublicUser,
  input: { title: string; body: string; pinned?: boolean },
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  const title = cleanText(input.title, 100);
  const body = cleanText(input.body, 2000);
  if (!title || !body) return { ok: false, error: "INVALID" };
  const now = Date.now();
  await convexMutation((api as any).clubs.postAnnouncement, {
    announcement: {
      id: uid("can"),
      clubId: club.id,
      authorUserId: actor.id,
      authorHandle: actor.handle,
      authorName: actor.fullName || actor.handle,
      title,
      body,
      pinned: input.pinned === true,
      createdAt: now,
      updatedAt: now,
    },
  });
  return { ok: true };
}

export async function deleteClubAnnouncement(slug: string, actor: PublicUser, announcementId: string): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  await convexMutation((api as any).clubs.removeAnnouncement, { clubId: club.id, id: announcementId });
  return { ok: true };
}

export async function updateClub(
  slug: string,
  actor: PublicUser,
  patch: Partial<Pick<ClubRecord, "name" | "description" | "city" | "countryCode" | "visibility" | "joinMode" | "defaults">>,
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>((api as any).clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  const name = patch.name !== undefined ? cleanText(patch.name, 60) : club.name;
  if (name.length < 3) return { ok: false, error: "INVALID" };
  const next: ClubRecord = {
    ...club,
    name,
    nameLower: name.toLowerCase(),
    description: patch.description !== undefined ? cleanText(patch.description, 500) : club.description,
    city: patch.city !== undefined ? cleanText(patch.city, 60) : club.city,
    countryCode: patch.countryCode !== undefined ? (cleanText(patch.countryCode, 3).toUpperCase() || undefined) : club.countryCode,
    visibility: patch.visibility ?? club.visibility,
    joinMode: patch.joinMode ?? club.joinMode,
    defaults: patch.defaults ? normalizeDefaults({ ...club.defaults, ...patch.defaults }) : club.defaults,
    updatedAt: Date.now(),
  };
  await convexMutation((api as any).clubs.upsert, { club: next, expectedUpdatedAt: club.updatedAt });
  return { ok: true };
}