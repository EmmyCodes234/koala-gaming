import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { assertServerKey, clean } from "./lib/guards";

type AnyRecord = Record<string, unknown>;

async function withLogoUrl(ctx: QueryCtx | MutationCtx, row: { data: unknown; logoStorageId?: unknown }) {
  const data = (row.data ?? {}) as AnyRecord;
  const storageId = (row.logoStorageId ?? data.logoStorageId) as string | undefined;
  const logoUrl = storageId ? await ctx.storage.getUrl(storageId as any) : null;
  return clean({ ...data, logoStorageId: storageId ?? undefined, logoUrl: logoUrl ?? undefined });
}

async function touchClub(ctx: MutationCtx, clubId: string, now: number): Promise<void> {
  const row = await ctx.db
    .query("clubs")
    .withIndex("by_public_id", (q) => q.eq("id", clubId))
    .unique();
  if (!row) return;
  const data = row.data as AnyRecord;
  await ctx.db.patch(row._id, {
    updatedAt: now,
    data: clean({ ...data, updatedAt: now }),
  });
}

export const roomRevision = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("clubs")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (!row) return null;
    return { id: row.id, updatedAt: row.updatedAt };
  },
});

export const list = query({
  args: { serverKey: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const take = Math.min(Math.max(args.limit ?? 120, 1), 200);
    const rows = await ctx.db.query("clubs").withIndex("by_updatedAt").order("desc").take(take);
    return await Promise.all(rows.map((r) => withLogoUrl(ctx, r)));
  },
});

export const getBySlug = query({
  args: { serverKey: v.string(), slug: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("clubs")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    return row ? await withLogoUrl(ctx, row) : null;
  },
});

export const getById = query({
  args: { serverKey: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("clubs")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    return row ? await withLogoUrl(ctx, row) : null;
  },
});

export const getRoomBundle = query({
  args: { serverKey: v.string(), clubId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const club = await ctx.db
      .query("clubs")
      .withIndex("by_public_id", (q) => q.eq("id", args.clubId))
      .unique();
    if (!club) return null;

    const members = await ctx.db
      .query("clubMembers")
      .withIndex("by_clubId", (q) => q.eq("clubId", args.clubId))
      .take(500);
    const messages = await ctx.db
      .query("clubMessages")
      .withIndex("by_clubId_and_createdAt", (q) => q.eq("clubId", args.clubId))
      .order("desc")
      .take(80);
    const announcements = await ctx.db
      .query("clubAnnouncements")
      .withIndex("by_clubId_and_createdAt", (q) => q.eq("clubId", args.clubId))
      .order("desc")
      .take(40);

    return {
      club: await withLogoUrl(ctx, club),
      members: members.map((r) => r.data),
      messages: messages.map((r) => r.data).reverse(),
      announcements: announcements.map((r) => r.data),
    };
  },
});

export const listForUser = query({
  args: { serverKey: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const memberships = await ctx.db
      .query("clubMembers")
      .withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", args.userId))
      .order("desc")
      .take(200);
    const active = memberships.filter((m) => (m.status === "active" || m.status === "pending"));
    const out: AnyRecord[] = [];
    for (const m of active) {
      const club = await ctx.db
        .query("clubs")
        .withIndex("by_public_id", (q) => q.eq("id", m.clubId))
        .unique();
      if (club) out.push({ ...((await withLogoUrl(ctx, club)) as AnyRecord), myRole: m.role, myStatus: m.status });
    }
    return out;
  },
});

export const upsert = mutation({
  args: { serverKey: v.string(), club: v.any(), expectedUpdatedAt: v.optional(v.number()) },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const club = clean(args.club as AnyRecord) as AnyRecord;
    const id = String(club.id);
    const slug = String(club.slug);
    const existing = await ctx.db
      .query("clubs")
      .withIndex("by_public_id", (q) => q.eq("id", id))
      .unique();
    if (args.expectedUpdatedAt !== undefined) {
      if (!existing) throw new Error("CLUB_NOT_FOUND");
      if (existing.updatedAt !== args.expectedUpdatedAt) throw new Error("OCC_CONFLICT");
    }
    const slugOwner = await ctx.db
      .query("clubs")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (slugOwner && slugOwner.id !== id) throw new Error("SLUG_TAKEN");
    const logoStorageId = (club.logoStorageId as string | undefined) ?? (existing?.logoStorageId as string | undefined);
    const doc = {
      data: club,
      id,
      slug,
      name: String(club.name ?? ""),
      nameLower: String(club.nameLower ?? String(club.name ?? "").toLowerCase()),
      ownerUserId: String(club.ownerUserId ?? ""),
      visibility: String(club.visibility ?? "public"),
      joinMode: String(club.joinMode ?? "open"),
      ...(logoStorageId ? { logoStorageId: logoStorageId as any } : {}),
      createdAt: Number(club.createdAt ?? Date.now()),
      updatedAt: Number(club.updatedAt ?? Date.now()),
    };
    if (existing) {
      if (!logoStorageId && existing.logoStorageId) {
        // preserve existing logo when not explicitly set
        await ctx.db.patch(existing._id, { ...doc, logoStorageId: existing.logoStorageId });
      } else {
        await ctx.db.patch(existing._id, doc);
      }
    } else {
      await ctx.db.insert("clubs", doc);
    }
    return id;
  },
});

export const generateLogoUploadUrl = mutation({
  args: { serverKey: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    return await ctx.storage.generateUploadUrl();
  },
});

export const setLogo = mutation({
  args: { serverKey: v.string(), clubId: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db.query("clubs").withIndex("by_public_id", (q) => q.eq("id", args.clubId)).unique();
    if (!row) throw new Error("CLUB_NOT_FOUND");
    const data = clean({ ...((row.data ?? {}) as AnyRecord), logoStorageId: args.storageId, updatedAt: Date.now() });
    await ctx.db.patch(row._id, { data, logoStorageId: args.storageId, updatedAt: Date.now() });
    return { ok: true };
  },
});

export const clearLogo = mutation({
  args: { serverKey: v.string(), clubId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db.query("clubs").withIndex("by_public_id", (q) => q.eq("id", args.clubId)).unique();
    if (!row) throw new Error("CLUB_NOT_FOUND");
    const next = { ...((row.data ?? {}) as AnyRecord) };
    delete next.logoStorageId;
    delete next.logoUrl;
    next.updatedAt = Date.now();
    await ctx.db.patch(row._id, { data: clean(next), logoStorageId: undefined, updatedAt: Date.now() });
    return { ok: true };
  },
});

export const upsertMember = mutation({
  args: { serverKey: v.string(), member: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const member = clean(args.member as AnyRecord) as AnyRecord;
    const id = String(member.id);
    const existing = await ctx.db
      .query("clubMembers")
      .withIndex("by_public_id", (q) => q.eq("id", id))
      .unique();
    const doc = {
      data: member,
      id,
      clubId: String(member.clubId),
      userId: String(member.userId),
      role: String(member.role ?? "member"),
      status: String(member.status ?? "active"),
      createdAt: Number(member.createdAt ?? Date.now()),
      updatedAt: Number(member.updatedAt ?? Date.now()),
    };
    if (existing) await ctx.db.patch(existing._id, doc);
    else await ctx.db.insert("clubMembers", doc);
    await touchClub(ctx, doc.clubId, doc.updatedAt);
    return id;
  },
});

export const getMember = query({
  args: { serverKey: v.string(), clubId: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("clubMembers")
      .withIndex("by_clubId_and_userId", (q) => q.eq("clubId", args.clubId).eq("userId", args.userId))
      .unique();
    return row?.data ?? null;
  },
});

export const listMembers = query({
  args: { serverKey: v.string(), clubId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const rows = await ctx.db
      .query("clubMembers")
      .withIndex("by_clubId", (q) => q.eq("clubId", args.clubId))
      .take(500);
    return rows.map((r) => r.data);
  },
});

export const postMessage = mutation({
  args: { serverKey: v.string(), message: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const message = clean(args.message as AnyRecord) as AnyRecord;
    const id = String(message.id);
    const existing = await ctx.db
      .query("clubMessages")
      .withIndex("by_public_id", (q) => q.eq("id", id))
      .unique();
    if (existing) return id;
    const doc = {
      data: message,
      id,
      clubId: String(message.clubId),
      createdAt: Number(message.createdAt ?? Date.now()),
    };
    await ctx.db.insert("clubMessages", doc);
    await touchClub(ctx, doc.clubId, doc.createdAt);
    return id;
  },
});

export const postAnnouncement = mutation({
  args: { serverKey: v.string(), announcement: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const announcement = clean(args.announcement as AnyRecord) as AnyRecord;
    const id = String(announcement.id);
    const existing = await ctx.db
      .query("clubAnnouncements")
      .withIndex("by_public_id", (q) => q.eq("id", id))
      .unique();
    const doc = {
      data: announcement,
      id,
      clubId: String(announcement.clubId),
      pinned: Boolean(announcement.pinned),
      createdAt: Number(announcement.createdAt ?? Date.now()),
      updatedAt: Number(announcement.updatedAt ?? Date.now()),
    };
    if (existing) await ctx.db.patch(existing._id, doc);
    else await ctx.db.insert("clubAnnouncements", doc);
    await touchClub(ctx, doc.clubId, doc.updatedAt);
    return id;
  },
});

export const updateAnnouncement = mutation({
  args: { serverKey: v.string(), clubId: v.string(), id: v.string(), patch: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("clubAnnouncements")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row || row.clubId !== args.clubId) throw new Error("NOT_FOUND");
    const patch = clean(args.patch as AnyRecord) as AnyRecord;
    const next = clean({ ...((row.data ?? {}) as AnyRecord), ...patch, updatedAt: Date.now() });
    await ctx.db.patch(row._id, {
      data: next,
      pinned: Boolean((next as AnyRecord).pinned),
      updatedAt: Date.now(),
    });
    await touchClub(ctx, args.clubId, Date.now());
    return true;
  },
});

export const removeAnnouncement = mutation({
  args: { serverKey: v.string(), clubId: v.string(), id: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const row = await ctx.db
      .query("clubAnnouncements")
      .withIndex("by_public_id", (q) => q.eq("id", args.id))
      .unique();
    if (!row || row.clubId !== args.clubId) return false;
    await ctx.db.delete(row._id);
    await touchClub(ctx, args.clubId, Date.now());
    return true;
  },
});

export const deleteClub = mutation({
  args: { serverKey: v.string(), clubId: v.string() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const club = await ctx.db.query("clubs").withIndex("by_public_id", (q) => q.eq("id", args.clubId)).unique();
    if (!club) return false;
    const members = await ctx.db.query("clubMembers").withIndex("by_clubId", (q) => q.eq("clubId", args.clubId)).take(500);
    for (const row of members) await ctx.db.delete(row._id);
    const messages = await ctx.db.query("clubMessages").withIndex("by_clubId_and_createdAt", (q) => q.eq("clubId", args.clubId)).take(500);
    for (const row of messages) await ctx.db.delete(row._id);
    const anns = await ctx.db.query("clubAnnouncements").withIndex("by_clubId_and_createdAt", (q) => q.eq("clubId", args.clubId)).take(500);
    for (const row of anns) await ctx.db.delete(row._id);
    const audit = await ctx.db.query("clubAudit").withIndex("by_clubId_and_createdAt", (q) => q.eq("clubId", args.clubId)).take(500);
    for (const row of audit) await ctx.db.delete(row._id);
    await ctx.db.delete(club._id);
    return true;
  },
});

export const appendAudit = mutation({
  args: { serverKey: v.string(), entry: v.any() },
  handler: async (ctx, args) => {
    assertServerKey(args.serverKey);
    const entry = clean(args.entry as AnyRecord) as AnyRecord;
    await ctx.db.insert("clubAudit", {
      data: entry,
      id: String(entry.id),
      clubId: String(entry.clubId),
      createdAt: Number(entry.createdAt ?? Date.now()),
    });
  },
});
