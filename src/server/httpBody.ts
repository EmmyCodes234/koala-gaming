import { NextRequest } from "next/server";

export class BodyTooLargeError extends Error {
  constructor(public readonly limit: number) {
    super(`Request body exceeds ${limit} bytes`);
    this.name = "BodyTooLargeError";
  }
}

export class InvalidJsonError extends Error {
  constructor() {
    super("Invalid JSON body");
    this.name = "InvalidJsonError";
  }
}

/**
 * Read a request body with a hard byte limit and safe JSON parsing.
 * Returns `null` for an empty body. Throws BodyTooLargeError / InvalidJsonError.
 */
export async function readJsonBody<T>(req: NextRequest, maxBytes: number): Promise<T | null> {
  const contentLength = req.headers.get("content-length");
  if (contentLength !== null) {
    const len = Number(contentLength);
    if (Number.isFinite(len) && len > maxBytes) {
      throw new BodyTooLargeError(maxBytes);
    }
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    throw new InvalidJsonError();
  }

  if (text.length > maxBytes) {
    throw new BodyTooLargeError(maxBytes);
  }
  if (text.trim().length === 0) {
    return null;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new InvalidJsonError();
  }
}

export function isString(v: unknown, maxLen: number): v is string {
  return typeof v === "string" && v.length <= maxLen;
}

export function cleanString(v: unknown, maxLen: number, fallback = ""): string {
  if (typeof v !== "string") return fallback;
  const t = v.trim();
  return t.length > maxLen ? t.slice(0, maxLen) : t;
}

export function safeInteger(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  const n = Math.round(v);
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
