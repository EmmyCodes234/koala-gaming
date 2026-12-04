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
  }
}
