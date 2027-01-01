import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("prune expired sessions", { minutes: 30 }, internal.sessions.pruneExpiredInternal, {});
crons.interval("prune expired seeks", { minutes: 15 }, internal.seeks.pruneExpiredInternal, {});
crons.interval("prune stale waiting and arena games", { minutes: 30 }, internal.games.pruneStaleInternal, {});
crons.interval("prune expired password resets", { minutes: 30 }, internal.passwordResets.pruneExpiredInternal, {});
crons.interval("archive expired provisional tournaments", { minutes: 15 }, internal.tournaments.archiveExpiredRatedInternal, {});
crons.interval("drain push notifications and live activities", { minutes: 1 }, internal.push.drainDue, {});

export default crons;
