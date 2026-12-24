"use client";

import { useState } from "react";

export function ShareRow({ path, title }: { path: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  function absoluteUrl() {
    if (typeof window === "undefined") return `https://koalas.lol${path}`;
    return `${window.location.origin}${path}`;
  }

  async function copy() {
    const url = absoluteUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  async function share() {
    const url = absoluteUrl();
    if (navigator.share) {
      try {
        await navigator.share({ title: title ?? "Koala journal", url });
        return;
      } catch {
        /* dismissed — fall through to copy */
      }
    }
    await copy();
  }

  const shareText = title
    ? `${title} — via koalas.lol`
    : "41% of five-letter words in CSW24 are dead ends. We counted all 13,018.";
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText,
  )}&url=${encodeURIComponent(`https://koalas.lol${path}`)}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(
    `${shareText}: https://koalas.lol${path}`,
  )}`;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="mr-1 text-[12px] font-bold uppercase tracking-[0.14em] text-[#a39a8b]">
        Share
      </span>
      <button
        type="button"
        onClick={copy}
        className="inline-flex h-9 items-center gap-2 rounded-full border border-[#E4DED1] bg-white px-3.5 text-[13px] font-semibold text-[#111111] transition hover:border-[#111111]"
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
      <a
        href={xHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-9 items-center rounded-full border border-[#E4DED1] bg-white px-3.5 text-[13px] font-semibold text-[#111111] transition hover:border-[#111111]"
      >
        Post on X
      </a>
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-9 items-center rounded-full border border-[#E4DED1] bg-white px-3.5 text-[13px] font-semibold text-[#111111] transition hover:border-[#111111]"
      >
        WhatsApp
      </a>
      <button
        type="button"
        onClick={share}
        className="inline-flex h-9 items-center rounded-full border border-[#E4DED1] bg-white px-3.5 text-[13px] font-semibold text-[#111111] transition hover:border-[#111111] sm:hidden"
      >
        More
      </button>
    </div>
  );
}
