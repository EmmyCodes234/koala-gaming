import { ConvexHttpClient } from "convex/browser";
import { clean } from "../../convex/lib/guards";

let client: ConvexHttpClient | null = null;

function getClient(): ConvexHttpClient {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error("NEXT_PUBLIC_CONVEX_URL is not configured.");
  }
  if (!client) client = new ConvexHttpClient(url);
  return client;
}

export function getConvexServerKey(): string {
  const key = process.env.KOALA_SERVER_KEY;
  if (!key || key.length < 24) {
    throw new Error("KOALA_SERVER_KEY is not configured.");
  }
  return key;
}

/** Trusted server query: injects the shared server key. */
export async function convexQuery<T>(
  fn: Parameters<ConvexHttpClient["query"]>[0],
  args: Record<string, unknown> = {},
): Promise<T> {
  return (await getClient().query(fn, clean({ ...args, serverKey: getConvexServerKey() }))) as T;
}

/** Trusted server mutation: injects the shared server key. */
export async function convexMutation<T>(
  fn: Parameters<ConvexHttpClient["mutation"]>[0],
  args: Record<string, unknown> = {},
): Promise<T> {
  return (await getClient().mutation(fn, clean({ ...args, serverKey: getConvexServerKey() }))) as T;
}

/** Public, sanitized query. Never sends the server key. */
export async function convexPublicQuery<T>(
  fn: Parameters<ConvexHttpClient["query"]>[0],
  args: Record<string, unknown> = {},
): Promise<T> {
  return (await getClient().query(fn, clean(args))) as T;
}

export { clean as cleanForConvex };
