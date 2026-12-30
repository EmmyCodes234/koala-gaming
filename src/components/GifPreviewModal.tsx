"use client";

import { useEffect, useState } from "react";
import { downloadBlob } from "@/lib/gif";

/** Object URL for a blob, revoked whenever the blob changes or unmounts. */
export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function GifPreviewModal({
  blob,
  filename,
  width,
  height,
  frameCount,
  onClose,
}: {
  blob: Blob | null;
  filename: string;
  width: number;
  height: number;
  frameCount: number;
  onClose: () => void;
}) {
  const url = useObjectUrl(blob);

  useEffect(() => {
    if (!blob) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blob, onClose]);

  if (!blob || !url) return null;

  const meta = `${width} × ${height} · ${frameCount} frames · ${formatBytes(blob.size)}`;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="GIF preview"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-[18px] border border-line bg-surface p-4 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-extrabold text-ink">GIF preview</h2>
            <p className="mt-0.5 text-[12px] font-semibold text-muted tabular-nums">{meta}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-[12px] font-bold text-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Animated preview of the board replay GIF"
          className="mx-auto mt-3 block max-h-[58dvh] w-auto max-w-full rounded-[12px] border border-line bg-[#07271b]"
        />

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadBlob(blob, filename)}
            className="koala-btn-amber inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[11px] px-4 text-[13px] font-extrabold"
          >
            Download GIF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[13px] font-bold text-ink hover:bg-surface-2"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
