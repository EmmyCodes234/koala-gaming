import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * The domain records are stored as a single `data` value plus a small set of
 * indexed columns. The game engine (Scrabble rules, dictionary validation and
 * bot search) runs in the Next.js Node server because it needs the KWG/KLV
 * lexicon files and CPU-heavy search; Convex is the durable system of record
 * and the realtime change feed.
 *
 * Only the trusted Next server may write (`serverKey`). Public queries return
 * sanitized, hidden-information-safe views.
 */
export default defineSchema({
  users: defineTable({
    data: v.any(),
    id: v.string(),
    handleLower: v.string(),
    email: v.string(),
    lastSeenAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_handleLower", ["handleLower"])
    .index("by_email", ["email"])
    .index("by_lastSeenAt", ["lastSeenAt"]),

  sessions: defineTable({
    jti: v.string(),
    userId: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_jti", ["jti"])
    .index("by_userId", ["userId"])
    .index("by_expiresAt", ["expiresAt"]),

  games: defineTable({
    data: v.any(),
    id: v.string(),
    status: v.string(),
    mode: v.string(),
    arenaSlot: v.optional(v.number()),
    playerOneUserId: v.optional(v.string()),
    playerTwoUserId: v.optional(v.string()),
    updatedAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_status", ["status"])
    .index("by_status_updatedAt", ["status", "updatedAt"])
    .index("by_mode", ["mode"])
    .index("by_mode_arenaSlot_status", ["mode", "arenaSlot", "status"])
    .index("by_playerOneUserId", ["playerOneUserId"])
    .index("by_playerTwoUserId", ["playerTwoUserId"])
    .index("by_playerOneUserId_and_status", ["playerOneUserId", "status"])
    .index("by_playerTwoUserId_and_status", ["playerTwoUserId", "status"])
    .index("by_updatedAt", ["updatedAt"]),

  /**
   * Tiny projection of finished Santa's Twelve Doors games so the public
   * leaderboard never has to scan full game blobs (board + moves + chat).
   */
  santaResults: defineTable({
    gameId: v.string(),
    seriesId: v.string(),
    winnerIndex: v.optional(v.any()),
    playerOne: v.any(),
    playerTwo: v.any(),
    updatedAt: v.number(),
  })
    .index("by_gameId", ["gameId"])
    .index("by_seriesId", ["seriesId"]),

  /**
   * Founding Patron Drive gifts confirmed by the Bachs webhook. Private
   * bookkeeping only — never exposed by a public query, so patron identities
   * are not disclosed anywhere on the site.
   */
  donations: defineTable({
    eventId: v.string(),
    checkoutId: v.optional(v.string()),
    reference: v.optional(v.string()),
    userId: v.string(),
    amountNgn: v.number(),
    /** Amount the donor actually paid, in `currency`. */
    paidAmount: v.optional(v.number()),
    tierId: v.optional(v.string()),
    currency: v.string(),
    badgeGranted: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_userId", ["userId"])
    .index("by_createdAt", ["createdAt"]),

  seeks: defineTable({
    data: v.any(),
    id: v.string(),
    creatorUserId: v.string(),
    status: v.string(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_status", ["status"])
    .index("by_creatorUserId", ["creatorUserId"])
    .index("by_createdAt", ["createdAt"]),

  lobbyChat: defineTable({
    data: v.any(),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  passwordResets: defineTable({
    tokenHash: v.string(),
    userId: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
    usedAt: v.optional(v.number()),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_userId", ["userId"])
    .index("by_expiresAt", ["expiresAt"]),

  tournaments: defineTable({
    data: v.any(),
    id: v.string(),
    slug: v.string(),
    status: v.string(),
    kind: v.string(),
    visibility: v.string(),
    rated: v.boolean(),
    hostUserId: v.string(),
    clubId: v.optional(v.string()),
    startsAt: v.number(),
    provisionalUntil: v.optional(v.number()),
    revision: v.number(),
    updatedAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_slug", ["slug"])
    .index("by_status_and_startsAt", ["status", "startsAt"])
    .index("by_hostUserId_and_createdAt", ["hostUserId", "createdAt"])
    .index("by_clubId_and_updatedAt", ["clubId", "updatedAt"])
    .index("by_updatedAt", ["updatedAt"]),

  tournamentEntries: defineTable({
    data: v.any(),
    id: v.string(),
    tournamentId: v.string(),
    userId: v.string(),
    status: v.string(),
    divisionId: v.string(),
    updatedAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_tournamentId", ["tournamentId"])
    .index("by_tournamentId_and_userId", ["tournamentId", "userId"])
    .index("by_userId_and_updatedAt", ["userId", "updatedAt"]),

  tournamentRounds: defineTable({
    data: v.any(),
    id: v.string(),
    tournamentId: v.string(),
    roundNumber: v.number(),
    status: v.string(),
    updatedAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_tournamentId_and_roundNumber", ["tournamentId", "roundNumber"]),

  tournamentTables: defineTable({
    data: v.any(),
    id: v.string(),
    tournamentId: v.string(),
    roundNumber: v.number(),
    tableNumber: v.number(),
    status: v.string(),
    playerOneUserId: v.optional(v.string()),
    playerTwoUserId: v.optional(v.string()),
    gameId: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_tournamentId_and_roundNumber", ["tournamentId", "roundNumber"])
    .index("by_tournamentId_and_tableNumber", ["tournamentId", "tableNumber"])
    .index("by_gameId", ["gameId"])
    .index("by_playerOneUserId", ["playerOneUserId"])
    .index("by_playerTwoUserId", ["playerTwoUserId"]),

  tournamentFeed: defineTable({
    data: v.any(),
    id: v.string(),
    tournamentId: v.string(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_tournamentId_and_createdAt", ["tournamentId", "createdAt"]),

  tournamentAudit: defineTable({
    data: v.any(),
    id: v.string(),
    tournamentId: v.string(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_tournamentId_and_createdAt", ["tournamentId", "createdAt"]),

  tournamentChat: defineTable({
    data: v.any(),
    id: v.string(),
    tournamentId: v.string(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_tournamentId_and_createdAt", ["tournamentId", "createdAt"]),

  hostRules: defineTable({
    data: v.any(),
    userId: v.string(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  /**
   * Koala League Season 1 team registrations. `contact` is private (captain
   * WhatsApp/email) and is only ever returned by the server-key admin query;
   * the public query exposes team name, captain handle, and squad handles.
   */
  leagueRegistrations: defineTable({
    season: v.string(),
    teamName: v.string(),
    teamNameLower: v.string(),
    captainUserId: v.string(),
    captainHandle: v.string(),
    contact: v.string(),
    playerUserIds: v.array(v.string()),
    playerHandles: v.array(v.string()),
    status: v.string(),
    claimed: v.optional(v.boolean()),
    completedAt: v.optional(v.number()),
    logoStorageId: v.optional(v.id("_storage")),
    logoStatus: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_season_and_teamNameLower", ["season", "teamNameLower"])
    .index("by_season_and_createdAt", ["season", "createdAt"])
    .index("by_captainUserId_and_season", ["captainUserId", "season"]),

  /**
   * Koala Vegas bouts: two-player best-of-X with agreed stake/Biggie value.
   * Koala never custodies money — these fields record the conditions both
   * players accepted (versioned) and the calculated Biggie advantage.
   * Invite tokens are stored only as SHA-256 hashes.
   */
  bouts: defineTable({
    creatorId: v.string(),
    playerOneId: v.string(),
    playerTwoId: v.optional(v.string()),
    invitedPlayerId: v.optional(v.string()),
    inviteTokenHash: v.string(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    formatBestOf: v.number(),
    gamesRequiredToWin: v.number(),
    matchStakeKobo: v.number(),
    biggieValueKobo: v.number(),
    rated: v.boolean(),
    dictionary: v.string(),
    minutesPerSide: v.number(),
    challengeRule: v.string(),
    visibility: v.string(),
    status: v.string(),
    conditionsVersion: v.number(),
    acceptedVersionP1: v.number(),
    acceptedVersionP2: v.number(),
    firstPlayerIndex: v.optional(v.number()),
    currentGameNumber: v.number(),
    playerOneWins: v.number(),
    playerTwoWins: v.number(),
    scheduledStartAt: v.optional(v.number()),
    expiresAt: v.number(),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    declinedBy: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_creatorId_and_createdAt", ["creatorId", "createdAt"])
    .index("by_playerOneId_and_updatedAt", ["playerOneId", "updatedAt"])
    .index("by_playerTwoId_and_updatedAt", ["playerTwoId", "updatedAt"])
    .index("by_status_and_updatedAt", ["status", "updatedAt"]),

  boutGames: defineTable({
    boutId: v.id("bouts"),
    gameId: v.optional(v.string()),
    gameNumber: v.number(),
    seatPlayerIds: v.array(v.string()),
    status: v.string(),
    playerOneScore: v.optional(v.number()),
    playerTwoScore: v.optional(v.number()),
    winnerBoutPlayer: v.optional(v.number()),
    resolutionType: v.optional(v.string()),
    endReason: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_boutId_and_gameNumber", ["boutId", "gameNumber"])
    .index("by_gameId", ["gameId"]),

  biggieEvents: defineTable({
    boutId: v.id("bouts"),
    boutGameId: v.id("boutGames"),
    gameId: v.string(),
    category: v.string(),
    boutPlayerIndex: v.number(),
    resolutionType: v.string(),
    sourceTurn: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_boutGameId_and_category", ["boutGameId", "category"])
    .index("by_boutId", ["boutId"]),

  /**
   * Koala Clubs: persistent homes for real Scrabble clubs and friend groups.
   * `data` holds the full club record (description, defaults, city/country,
   * avatar, etc.). Director actions are auditable via clubAudit.
   */
  clubs: defineTable({
    data: v.any(),
    id: v.string(),
    slug: v.string(),
    name: v.string(),
    nameLower: v.string(),
    ownerUserId: v.string(),
    visibility: v.string(), // public | private
    joinMode: v.string(), // open | approval
    logoStorageId: v.optional(v.id("_storage")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_slug", ["slug"])
    .index("by_nameLower", ["nameLower"])
    .index("by_ownerUserId_and_createdAt", ["ownerUserId", "createdAt"])
    .index("by_updatedAt", ["updatedAt"]),

  clubMembers: defineTable({
    data: v.any(),
    id: v.string(),
    clubId: v.string(),
    userId: v.string(),
    role: v.string(), // owner | director | member
    status: v.string(), // active | pending | banned
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_clubId", ["clubId"])
    .index("by_clubId_and_userId", ["clubId", "userId"])
    .index("by_userId_and_updatedAt", ["userId", "updatedAt"]),

  clubMessages: defineTable({
    data: v.any(),
    id: v.string(),
    clubId: v.string(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_clubId_and_createdAt", ["clubId", "createdAt"]),

  clubAnnouncements: defineTable({
    data: v.any(),
    id: v.string(),
    clubId: v.string(),
    pinned: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_clubId_and_createdAt", ["clubId", "createdAt"]),

  clubAudit: defineTable({
    data: v.any(),
    id: v.string(),
    clubId: v.string(),
    createdAt: v.number(),
  })
    .index("by_public_id", ["id"])
    .index("by_clubId_and_createdAt", ["clubId", "createdAt"]),

  /**
   * Push notification & lock-screen activity infrastructure.
   * Devices are keyed per install so users can have multiple phones/tablets.
   */
  pushDevices: defineTable({
    userId: v.string(),
    deviceId: v.string(),
    platform: v.string(), // ios | android
    pushToken: v.optional(v.string()),
    pushEnvironment: v.optional(v.string()), // production | sandbox
    liveActivityStartToken: v.optional(v.string()),
    appVersion: v.optional(v.string()),
    timezone: v.optional(v.string()),
    locale: v.optional(v.string()),
    notificationsEnabled: v.boolean(),
    liveActivitiesEnabled: v.boolean(),
    activeGameId: v.optional(v.string()),
    lastSeenAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    invalidatedAt: v.optional(v.number()),
    tokenInvalidReason: v.optional(v.string()),
  })
    .index("by_deviceId", ["deviceId"])
    .index("by_userId", ["userId"])
    .index("by_userId_and_deviceId", ["userId", "deviceId"])
    .index("by_pushToken", ["pushToken"]),

  liveActivities: defineTable({
    userId: v.string(),
    deviceId: v.string(),
    gameId: v.string(),
    activityId: v.string(),
    platform: v.string(), // ios | android
    pushToken: v.optional(v.string()),
    pushEnvironment: v.optional(v.string()),
    viewingAs: v.optional(v.string()), // playing | watching
    status: v.string(), // active | ended
    lastSnapshotHash: v.optional(v.string()),
    startedAt: v.number(),
    updatedAt: v.number(),
    endedAt: v.optional(v.number()),
  })
    .index("by_gameId", ["gameId"])
    .index("by_userId", ["userId"])
    .index("by_deviceId", ["deviceId"])
    .index("by_activityId", ["activityId"])
    .index("by_status_and_updatedAt", ["status", "updatedAt"]),

  notificationJobs: defineTable({
    userId: v.string(),
    kind: v.string(),
    category: v.string(),
    title: v.string(),
    body: v.string(),
    url: v.optional(v.string()),
    data: v.optional(v.any()),
    collapseKey: v.optional(v.string()),
    threadId: v.optional(v.string()),
    priority: v.string(), // high | normal
    sound: v.optional(v.string()),
    channelId: v.optional(v.string()),
    scheduledFor: v.number(),
    expiresAt: v.optional(v.number()),
    dedupeKey: v.optional(v.string()),
    status: v.string(), // pending | sent | skipped | failed | cancelled
    attempts: v.number(),
    nextAttemptAt: v.number(),
    lastError: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    sentAt: v.optional(v.number()),
  })
    .index("by_status_and_nextAttemptAt", ["status", "nextAttemptAt"])
    .index("by_dedupeKey", ["dedupeKey"])
    .index("by_userId_and_status", ["userId", "status"]),

  liveActivityUpdates: defineTable({
    gameId: v.string(),
    snapshot: v.any(),
    snapshotHash: v.string(),
    status: v.string(), // pending | sent | failed | skipped
    attempts: v.number(),
    nextAttemptAt: v.number(),
    lastError: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_gameId", ["gameId"])
    .index("by_status_and_nextAttemptAt", ["status", "nextAttemptAt"])
    .index("by_status_and_updatedAt", ["status", "updatedAt"]),
});
