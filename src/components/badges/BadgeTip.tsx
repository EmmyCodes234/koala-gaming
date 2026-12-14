"use client";

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Woogles-style badge info card: hover/focus/tap a medal and a card floats
 * beside it with the medallion, the badge name, its plain-English line, and
 * when it was earned. Portaled + viewport-clamped so it never clips inside
 * scrollable rosters/lists; flips below the icon near the top of the screen.
 */
export function BadgeTip({
  title,
  description,
  footer,
  icon,
  pinOnClick = true,
  children,
}: {
  title: string;
  description: string;
  footer?: string;
  icon: ReactNode;
  pinOnClick?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const idRef = useRef(`badgetip-${Math.random().toString(36).slice(2, 9)}`);

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cardW = 268;
    const cardH = cardRef.current?.offsetHeight ?? 120;
    let left = rect.left + rect.width / 2 - cardW / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - cardW - 8));
    let top = rect.top - cardH - 10;
    if (top < 8) top = rect.bottom + 10;
    setPos({ top, left });
  }, []);

  const openTip = useCallback(() => {
    setOpen(true);
  }, []);

  const closeTip = useCallback(() => {
    setOpen(false);
    setPinned(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    const raf = requestAnimationFrame(place);
    const onScroll = () => closeTip();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTip();
    };
    window.addEventListener("resize", onScroll, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onScroll, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", onKey);
      if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    };
  }, [open, place, closeTip]);

  const scheduleOpen = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => {
      openTip();
      place();
    }, 180);
  };

  const maybeClose = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    if (!pinned) setOpen(false);
  };

  return (
    <span
      ref={triggerRef}
      tabIndex={0}
      role="button"
      aria-label={`${title} — ${description}`}
      aria-describedby={open ? idRef.current : undefined}
      className="inline-flex cursor-help items-center align-middle"
      onMouseEnter={scheduleOpen}
      onMouseLeave={maybeClose}
      onFocus={openTip}
      onBlur={() => {
        if (!pinned) setOpen(false);
      }}
      onClick={(e) => {
        if (!pinOnClick) return;
        e.preventDefault();
        e.stopPropagation();
        setPinned((p) => {
          const next = !p;
          setOpen(next ? true : false);
          return next;
        });
      }}
    >
      {children}
      {open &&
        pos &&
        createPortal(
          <div
            ref={cardRef}
            id={idRef.current}
            role="tooltip"
            className="pointer-events-none fixed z-[100] w-[268px] rounded-[12px] border border-line-strong bg-surface p-3 shadow-[0_16px_40px_rgba(20,16,4,0.28)]"
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="flex items-start gap-2.5">
              <span className="shrink-0">{icon}</span>
              <div className="min-w-0">
                <div className="text-[13.5px] leading-tight font-bold text-ink">{title}</div>
                <div className="mt-0.5 text-[12.5px] leading-snug text-ink-2">{description}</div>
                {footer && (
                  <div className="mt-1.5 text-[10px] font-bold tracking-[0.12em] text-muted uppercase">
                    {footer}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
