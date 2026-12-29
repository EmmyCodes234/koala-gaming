export async function register() {
  // Node-only startup checks.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const missing: string[] = [];
    if (!process.env.NEXT_PUBLIC_CONVEX_URL) missing.push("NEXT_PUBLIC_CONVEX_URL");
    if (!process.env.KOALA_SERVER_KEY || process.env.KOALA_SERVER_KEY.length < 24) {
      missing.push("KOALA_SERVER_KEY (24+ chars)");
    }
    const sessionSecret = process.env.SESSION_SECRET || process.env.KOALA_SESSION_SECRET;
    if (!sessionSecret || sessionSecret.length < 32) {
      missing.push("SESSION_SECRET (32+ chars)");
    }
    if (missing.length > 0) {
      // eslint-disable-next-line no-console
      console.error(`[koala] missing or invalid required environment variables: ${missing.join(", ")}`);
    }

    // Settle games whose clocks expired with nobody watching (abandoned
    // tournament tables especially). Read-time settlement still covers
    // watched games; this only fires for games past their overtime cap.
    const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
    if (!isBuildPhase && process.env.KOALA_TIMEOUT_SWEEP !== "0") {
      try {
        const { startTimeoutSweeper } = await import("./server/gameStore");
        startTimeoutSweeper();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[koala] could not start timeout sweeper", err);
      }
    }
    if (!isBuildPhase && process.env.KOALA_TOURNAMENT_SWEEP !== "0") {
      try {
        const { startTournamentSweeper } = await import("./server/tournamentStore");
        startTournamentSweeper();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[koala] could not start tournament sweeper", err);
      }
    }
    if (!isBuildPhase && process.env.KOALA_VEGAS_SWEEP !== "0") {
      try {
        const { startVegasSweeper } = await import("./server/vegasStore");
        startVegasSweeper();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[koala] could not start vegas sweeper", err);
      }
    }
  }
}
