import { promises as fs } from "fs";
import path from "path";

/**
 * Voice-note storage adapter (server disk for now).
 *
 * R2-ready: the only requirement is that (fileId) -> file on disk.
 * Swap the three helpers for R2 presigned upload/download without touching
 * the chat code.
 */

const VOICE_DIR =
  process.env.KOALA_VOICE_DIR ||
  process.env.KOALA_DATA_DIR ||
  path.join(process.cwd(), "data", "voice");

export async function saveVoiceNote(fileId: string, data: Buffer): Promise<void> {
  await fs.mkdir(VOICE_DIR, { recursive: true });
  await fs.writeFile(path.join(VOICE_DIR, fileId), data);
}

export async function readVoiceNote(fileId: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(path.join(VOICE_DIR, fileId));
  } catch {
    return null;
  }
}

export async function deleteVoiceNote(fileId: string): Promise<void> {
  try {
    await fs.unlink(path.join(VOICE_DIR, fileId));
  } catch {
    // already gone
  }
}
