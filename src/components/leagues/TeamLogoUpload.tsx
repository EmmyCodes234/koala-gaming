"use client";

import { useRef, useState } from "react";

const MAX_BYTES = 3_000_000;
const ALLOWED = ["image/png", "image/jpeg", "image/webp"];

/**
 * Captain self-service logo upload. Flow: signed Convex storage URL ->
 * direct browser upload -> attach to the captain's registration as
 * "pending". The director approves (Convex admin) before it can appear
 * in the Album. Deadline (13 Jan 20:00 WAT) is enforced server-side.
 */
export function TeamLogoUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function pick(next: File | null) {
    setError(null);
    setDone(false);
    if (preview) URL.revokeObjectURL(preview);
    if (!next) {
      setFile(null);
      setPreview(null);
      return;
    }
    if (!ALLOWED.includes(next.type)) {
      setError("Use a PNG, JPG or WebP image.");
      setFile(null);
      setPreview(null);
      return;
    }
    if (next.size > MAX_BYTES) {
      setError("Logo must be 3MB or smaller.");
      setFile(null);
      setPreview(null);
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const signRes = await fetch("/api/leagues/logo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sign" }),
      });
      const signData = (await signRes.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!signRes.ok || !signData?.url) {
        throw new Error(signData?.error ?? "Could not start the upload. Try again in a moment.");
      }
      const form = new FormData();
      form.append("file", file);
      const up = await fetch(signData.url, { method: "POST", body: form });
      if (!up.ok) throw new Error("Upload failed — try a smaller PNG, JPG or WebP.");
      const { storageId } = (await up.json()) as { storageId?: string };
      if (!storageId) throw new Error("Upload failed — no storage reference returned.");
      const res = await fetch("/api/leagues/logo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "attach", storageId }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "Could not attach the logo.");
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[20px] border-2 border-dashed border-[#111111]/20 bg-[#FCFCFC] p-4 text-left">
      <p className="text-xs font-bold tracking-[0.14em] text-[#111111]/60">TEAM LOGO — OPTIONAL NOW, DUE 13 JAN</p>
      {done ? (
        <p className="mt-3 text-[14px] font-semibold leading-relaxed text-[#005A37]">
          Logo received — pending director approval. It appears in the Album once approved, then locks at the draw.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-center gap-3">
            {preview ? (
              <img
                src={preview}
                alt="Your team logo preview"
                className="h-16 w-16 shrink-0 rounded-2xl border border-[#111111]/10 bg-white object-contain p-1"
              />
            ) : null}
            <div className="min-w-0">
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => pick(e.target.files?.[0] ?? null)}
                aria-label="Choose team logo file"
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-full border border-[#111111]/20 bg-white px-4 py-2 text-sm font-bold transition hover:-rotate-1"
              >
                {file ? "Change file" : "Choose logo file"}
              </button>
              <p className="mt-1.5 truncate text-xs text-[#111111]/55">
                {file ? file.name : "PNG, JPG or WebP · up to 3MB · square works best"}
              </p>
            </div>
          </div>
          {error ? (
            <p role="alert" className="mt-3 rounded-xl bg-[#C11F00]/10 px-3 py-2 text-[13px] font-semibold text-[#C11F00]">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={upload}
            disabled={!file || busy}
            className="mt-3 w-full rounded-full bg-[#08251A] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-45"
          >
            {busy ? "Uploading…" : "Upload logo for approval"}
          </button>
          <p className="mt-2 text-xs leading-relaxed text-[#111111]/50">
            No logo by the deadline? We assign a tile crest at the draw — permanent for the season.
          </p>
        </>
      )}
    </div>
  );
}
