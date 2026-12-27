"use client";

import { useState } from "react";

/**
 * Opt-in Spotify embed player for board pages.
 *
 * Spotify's Web Playback SDK and Player API are Premium-only, and 30-second
 * previews were deprecated for new apps in Nov 2024 — but the official embed
 * widget works for free accounts (with ads, shuffle-only playlists). The
 * iframe only mounts after the user expands the panel, so games carry no
 * third-party load until music is deliberately opened.
 */
export const MUSIC_PRESETS: Array<{ label: string; uri: string }> = [
  { label: "Lofi Beats (Spotify)", uri: "spotify:playlist:37i9dQZF1DWWQRwui0ExPn" },
  { label: "New Lofi (Spotify)", uri: "spotify:playlist:37i9dQZF1DX3SNr5BeQZSd" },
  { label: "Lofi Girl — beats to relax/study to", uri: "spotify:playlist:0vvXsWCC9xrXsKd4FyS8kM" },
];

export function spotifyUriToUrl(uri: string): string {
  const m = uri.match(/^spotify:(playlist|album):([A-Za-z0-9]{22})$/);
  return m ? `https://open.spotify.com/${m[1]}/${m[2]}` : uri;
}

function embedSrc(uri: string): string | null {
  const m = uri.match(/^spotify:(playlist|album):([A-Za-z0-9]{22})$/);
  if (!m) return null;
  return `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=koala&theme=0`;
}

export function SpotifyMusicPanel({ uri }: { uri: string }) {
  const [open, setOpen] = useState(false);
  const src = embedSrc(uri);
  if (!src) return null;

  return (
    <div className="rounded-[16px] border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-bold text-ink">Music</span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="cursor-pointer text-[11.5px] font-bold text-gold-ink hover:underline underline-offset-4"
        >
          {open ? "Hide player" : "Show player"}
        </button>
      </div>
      {open ? (
        <iframe
          key={src}
          src={src}
          title="Spotify music player"
          width="100%"
          height="152"
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          className="mt-2 w-full rounded-[12px]"
          style={{ border: 0 }}
        />
      ) : (
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Spotify embed — free accounts hear ads between tracks.
        </p>
      )}
    </div>
  );
}
