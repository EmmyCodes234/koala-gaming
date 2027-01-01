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

export type ClubAccent = "gold" | "emerald" | "sky" | "crimson" | "slate";

export interface ClubRecord {
  id: string;
  slug: string;
  name: string;
  nameLower: string;
  description: string;
  motto?: string;
  meetingRhythm?: string;
  city: string;
  countryCode?: string;
  accent: ClubAccent;
  logoStorageId?: string;
  logoUrl?: string;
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

export type ClubAccessLevel = "public" | "member" | "director" | "owner" | "pending" | "blocked";

export interface ClubRoomSnapshot {
  now: number;
  club: ClubRecord;
  members: ClubMemberRecord[];
  memberCount: number;
  messages: ClubMessageRecord[];
  announcements: ClubAnnouncementRecord[];
  myMember: ClubMemberRecord | null;
  isDirector: boolean;
  access: ClubAccessLevel;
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

function normalizeAccent(raw: unknown): ClubAccent | undefined {
  const v = String(raw ?? "").trim();
  return v === "emerald" || v === "sky" || v === "crimson" || v === "slate" || v === "gold" ? (v as ClubAccent) : undefined;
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
  const rows = await convexQuery<ClubRecord[]>(api.clubs.list, { limit });
  const out: ClubListItem[] = [];
  for (const club of rows) {
    if (club.visibility !== "public") continue;
    const members = await convexQuery<ClubMemberRecord[]>(api.clubs.listMembers, { clubId: club.id });
    const activeCount = members.filter((m) => m.status === "active").length;
    out.push({ ...club, memberCount: activeCount });
  }
  return out;
}

export async function listMyClubs(userId: string): Promise<ClubListItem[]> {
  const rows = await convexQuery<(ClubRecord & { myRole?: ClubRole; myStatus?: ClubMemberStatus })[]>(api.clubs.listForUser, { userId });
  const out: ClubListItem[] = [];
  for (const club of rows) {
    const members = await convexQuery<ClubMemberRecord[]>(api.clubs.listMembers, { clubId: club.id });
    const activeCount = members.filter((m) => m.status === "active").length;
    out.push({ ...club, memberCount: activeCount });
  }
  return out;
}

export async function getClubBySlug(slug: string): Promise<ClubRecord | null> {
  return await convexQuery<ClubRecord | null>(api.clubs.getBySlug, { slug });
}

function accessFor(club: ClubRecord, member: ClubMemberRecord | null): ClubAccessLevel {
  if (member?.status === "banned") return "blocked";
  if (member?.status === "pending") return "pending";
  if (member?.status === "active") {
    if (member.role === "owner" || club.ownerUserId === member.userId) return "owner";
    if (member.role === "director") return "director";
    return "member";
  }
  return "public";
}

function redactPrivateClub(club: ClubRecord): ClubRecord {
  return {
    ...club,
    description: club.description, // teaser allowed
    motto: undefined,
    meetingRhythm: undefined,
    city: "",
    countryCode: undefined,
    defaults: {
      dictionary: club.defaults.dictionary,
      minutesPerSide: club.defaults.minutesPerSide,
      incrementSec: 0,
      overtimeMinutes: 0,
      challengeRule: "single",
      rated: true,
      vegasScoring: false,
    },
  };
}

export async function getClubRoom(slug: string, viewerUserId?: string): Promise<ClubRoomSnapshot | null> {
  const club = await getClubBySlug(slug);
  if (!club) return null;
  const bundle = await convexQuery<{
    club: ClubRecord;
    members: ClubMemberRecord[];
    messages: ClubMessageRecord[];
    announcements: ClubAnnouncementRecord[];
  } | null>(api.clubs.getRoomBundle, { clubId: club.id });
  if (!bundle) return null;

  const members = [...bundle.members].sort((a, b) => {
    const rank = (r: ClubRole) => (r === "owner" ? 0 : r === "director" ? 1 : 2);
    const rs = (s: ClubMemberStatus) => (s === "active" ? 0 : s === "pending" ? 1 : 2);
    return rank(a.role) - rank(b.role) || rs(a.status) - rs(b.status) || a.joinedAt - b.joinedAt;
  });
  const myMember = viewerUserId ? members.find((m) => m.userId === viewerUserId) ?? null : null;
  const isDirector = canManage(club, myMember);
  const access = accessFor(club, myMember);
  const announcements = [...bundle.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
  const activeMembers = members.filter((m) => m.status === "active");
  const directorsOnly = activeMembers.filter((m) => m.role === "owner" || m.role === "director");
  const memberCount = activeMembers.length;

  // Private club: non-active members get shell only.
  if (club.visibility === "private" && (!myMember || myMember.status !== "active")) {
    return {
      now: Date.now(),
      club: redactPrivateClub(club),
      members: directorsOnly,
      memberCount,
      messages: [],
      announcements: [],
      myMember,
      isDirector: false,
      access,
    };
  }

  // Blocked/banned: no content.
  if (access === "blocked") {
    return {
      now: Date.now(),
      club: club.visibility === "private" ? redactPrivateClub(club) : club,
      members: [],
      memberCount,
      messages: [],
      announcements: [],
      myMember,
      isDirector: false,
      access,
    };
  }

  // Public club, not an active member (includes pending/logged-out): no chat; limited roster.
  const isActiveMember = myMember?.status === "active";
  if (!isActiveMember) {
    return {
      now: Date.now(),
      club,
      members: directorsOnly,
      memberCount,
      messages: [],
      announcements,
      myMember,
      isDirector: false,
      access,
    };
  }

  return {
    now: Date.now(),
    club,
    members,
    memberCount,
    messages: bundle.messages,
    announcements,
    myMember,
    isDirector,
    access,
  };
}

export async function createClub(actor: PublicUser, input: {
  name: string;
  description?: string;
  motto?: string;
  meetingRhythm?: string;
  city?: string;
  countryCode?: string;
  accent?: ClubAccent;
  visibility?: ClubVisibility;
  joinMode?: ClubJoinMode;
  defaults?: Partial<ClubDefaults>;
}): Promise<{ club: ClubRecord; created: boolean; reason?: string }> {
  if (actor.isGuest) throw new Error("SIGN_IN_REQUIRED");
  const name = cleanText(input.name, 60);
  if (name.length < 3) throw new Error("CLUB_NAME_TOO_SHORT");
  const description = cleanText(input.description, 500);
  const motto = cleanText(input.motto, 80) || undefined;
  const meetingRhythm = cleanText(input.meetingRhythm, 80) || undefined;
  const city = cleanText(input.city, 60);
  const countryCode = cleanText(input.countryCode, 3).toUpperCase() || undefined;
  const accent = normalizeAccent(input.accent) ?? "gold";
  const visibility: ClubVisibility = input.visibility === "private" ? "private" : "public";
  const joinMode: ClubJoinMode = input.joinMode === "approval" ? "approval" : "open";
  const defaults = normalizeDefaults(input.defaults);
  const nameLower = name.toLowerCase();

  const existing = await convexQuery<ClubRecord[]>(api.clubs.list, { limit: 200 });
  const dup = existing.find((c) => c.nameLower === nameLower);
  if (dup) return { club: dup, created: false, reason: "NAME_TAKEN" };

  const base = slugify(name);
  let slug = base;
  for (let i = 0; i < 5; i++) {
    const taken = await convexQuery<ClubRecord | null>(api.clubs.getBySlug, { slug });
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
    motto,
    meetingRhythm,
    city,
    countryCode,
    accent,
    visibility,
    joinMode,
    defaults,
    ownerUserId: actor.id,
    ownerHandle: actor.handle,
    createdAt: now,
    updatedAt: now,
  };
  await convexMutation(api.clubs.upsert, { club });
  const ownerMember = await memberFromUser(club.id, actor, "owner", "active");
  await convexMutation(api.clubs.upsertMember, { member: ownerMember });
  await convexMutation(api.clubs.appendAudit, {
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
  const existing = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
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
  await convexMutation(api.clubs.upsertMember, { member });
  await convexMutation(api.clubs.appendAudit, {
    entry: { id: uid("ca"), clubId: club.id, kind: status === "pending" ? "join_requested" : "member_joined", actorUserId: actor.id, actorHandle: actor.handle, createdAt: now },
  });
  if (status === "pending") {
    void import("./push")
      .then(({ notifyClubJoinRequest }) =>
        notifyClubJoinRequest({
          clubId: club.id,
          clubName: club.name,
          slug: club.slug,
          actorHandle: actor.handle,
          actorName: actor.fullName || actor.handle,
          actorUserId: actor.id,
        }),
      )
      .catch((err) => console.error("[push] club join request failed", err));
  }
  return { ok: true, status };
}

export async function leaveClub(slug: string, actor: PublicUser): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  if (club.ownerUserId === actor.id) return { ok: false, error: "OWNER_CANNOT_LEAVE" };
  const existing = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!existing) return { ok: true };
  await convexMutation(api.clubs.upsertMember, {
    member: { ...existing, status: "left" as ClubMemberStatus, role: "member", updatedAt: Date.now() },
  });
  await convexMutation(api.clubs.appendAudit, {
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
  const actorMember = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, actorMember)) return { ok: false, error: "FORBIDDEN" };
  if (targetUserId === club.ownerUserId) return { ok: false, error: "CANNOT_MODIFY_OWNER" };
  const target = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: targetUserId });
  if (!target) return { ok: false, error: "NOT_FOUND" };
  if (target.role === "director" && actorMember?.role !== "owner" && actor.id !== club.ownerUserId) {
    return { ok: false, error: "FORBIDDEN" };
  }
  await convexMutation(api.clubs.upsertMember, { member: { ...target, status, updatedAt: Date.now() } });
  await convexMutation(api.clubs.appendAudit, {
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
  const target = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: targetUserId });
  if (!target || target.status !== "active") return { ok: false, error: "NOT_FOUND" };
  await convexMutation(api.clubs.upsertMember, { member: { ...target, role, updatedAt: Date.now() } });
  await convexMutation(api.clubs.appendAudit, {
    entry: { id: uid("ca"), clubId: club.id, kind: "member_role_changed", actorUserId: actor.id, actorHandle: actor.handle, targetUserId, role, createdAt: Date.now() },
  });
  return { ok: true };
}

export async function postClubMessage(slug: string, actor: PublicUser, body: string): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!member || member.status !== "active") return { ok: false, error: "FORBIDDEN" };
  const text = cleanText(body, 800);
  if (!text) return { ok: false, error: "EMPTY" };
  const now = Date.now();
  const messageId = uid("cm");
  await convexMutation(api.clubs.postMessage, {
    message: {
      id: messageId,
      clubId: club.id,
      userId: actor.id,
      handle: actor.handle,
      name: actor.fullName || actor.handle,
      avatarUrl: actor.avatarUrl,
      body: text,
      createdAt: now,
    },
  });
  if (text.includes("@")) {
    void import("./push")
      .then(({ notifyClubMentions }) =>
        notifyClubMentions({
          clubId: club.id,
          clubName: club.name,
          slug: club.slug,
          messageId,
          text,
          actorUserId: actor.id,
          actorHandle: actor.handle,
        }),
      )
      .catch((err) => console.error("[push] club mention failed", err));
  }
  return { ok: true };
}

export async function postClubAnnouncement(
  slug: string,
  actor: PublicUser,
  input: { title: string; body: string; pinned?: boolean },
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  const title = cleanText(input.title, 100);
  const body = cleanText(input.body, 2000);
  if (!title || !body) return { ok: false, error: "INVALID" };
  const now = Date.now();
  const announcementId = uid("can");
  await convexMutation(api.clubs.postAnnouncement, {
    announcement: {
      id: announcementId,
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
  void import("./push")
    .then(({ notifyClubAnnouncement }) =>
      notifyClubAnnouncement({
        clubId: club.id,
        clubName: club.name,
        slug: club.slug,
        announcementId,
        title,
        body,
        actorUserId: actor.id,
      }),
    )
    .catch((err) => console.error("[push] club announcement failed", err));
  return { ok: true };
}

export async function deleteClubAnnouncement(slug: string, actor: PublicUser, announcementId: string): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  await convexMutation(api.clubs.removeAnnouncement, { clubId: club.id, id: announcementId });
  return { ok: true };
}

export async function updateClub(
  slug: string,
  actor: PublicUser,
  patch: Partial<Pick<ClubRecord, "name" | "description" | "motto" | "meetingRhythm" | "city" | "countryCode" | "accent" | "visibility" | "joinMode" | "defaults">>,
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  const name = patch.name !== undefined ? cleanText(patch.name, 60) : club.name;
  if (name.length < 3) return { ok: false, error: "INVALID" };
  const next: ClubRecord = {
    ...club,
    name,
    nameLower: name.toLowerCase(),
    description: patch.description !== undefined ? cleanText(patch.description, 500) : club.description,
    motto: patch.motto !== undefined ? (cleanText(patch.motto, 90) || undefined) : club.motto,
    meetingRhythm: patch.meetingRhythm !== undefined ? (cleanText(patch.meetingRhythm, 60) || undefined) : club.meetingRhythm,
    city: patch.city !== undefined ? cleanText(patch.city, 60) : club.city,
    countryCode: patch.countryCode !== undefined ? (cleanText(patch.countryCode, 3).toUpperCase() || undefined) : club.countryCode,
    accent: normalizeAccent(patch.accent) ?? club.accent,
    visibility: patch.visibility ?? club.visibility,
    joinMode: patch.joinMode ?? club.joinMode,
    defaults: patch.defaults ? normalizeDefaults({ ...club.defaults, ...patch.defaults }) : club.defaults,
    updatedAt: Date.now(),
  };
  await convexMutation(api.clubs.upsert, { club: next, expectedUpdatedAt: club.updatedAt });
  return { ok: true };
}

export async function getClubLogoUploadUrl(slug: string, actor: PublicUser): Promise<{ ok: boolean; uploadUrl?: string; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  const uploadUrl = await convexMutation<string>(api.clubs.generateLogoUploadUrl, {});
  return { ok: true, uploadUrl };
}

export async function setClubLogo(slug: string, actor: PublicUser, storageId: string): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  if (!storageId || typeof storageId !== "string") return { ok: false, error: "INVALID" };
  await convexMutation(api.clubs.setLogo, { clubId: club.id, storageId });
  return { ok: true };
}

export async function clearClubLogo(slug: string, actor: PublicUser): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  await convexMutation(api.clubs.clearLogo, { clubId: club.id });
  return { ok: true };
}
export async function updateClubAnnouncement(
  slug: string,
  actor: PublicUser,
  announcementId: string,
  input: { title: string; body: string; pinned?: boolean },
): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  const member = await convexQuery<ClubMemberRecord | null>(api.clubs.getMember, { clubId: club.id, userId: actor.id });
  if (!canManage(club, member)) return { ok: false, error: "FORBIDDEN" };
  const title = cleanText(input.title, 100);
  const body = cleanText(input.body, 2000);
  if (!title || !body) return { ok: false, error: "INVALID" };
  await convexMutation(api.clubs.updateAnnouncement, {
    clubId: club.id,
    id: announcementId,
    patch: { title, body, pinned: input.pinned === true, updatedAt: Date.now() },
  });
  return { ok: true };
}

export async function deleteClub(slug: string, actor: PublicUser): Promise<{ ok: boolean; error?: string }> {
  const club = await getClubBySlug(slug);
  if (!club) return { ok: false, error: "NOT_FOUND" };
  if (!canOwner(club, actor)) return { ok: false, error: "FORBIDDEN" };
  await convexMutation(api.clubs.deleteClub, { clubId: club.id });
  return { ok: true };
}
