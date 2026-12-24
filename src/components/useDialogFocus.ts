"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Minimal modal behaviour for role="dialog" containers: move focus into the
 * dialog on open, keep Tab cycling inside it, close on Escape, and restore
 * focus to the previously focused element on close/unmount.
 */
export function useDialogFocus<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: { enabled?: boolean; onEscape?: () => void } = {},
): void {
  const { enabled = true, onEscape } = options;

  useEffect(() => {
    if (!enabled) return;
    const container = ref.current;
    if (!container) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (!container.hasAttribute("tabindex")) container.tabIndex = -1;

    const focusables = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) =>
          (!el.hasAttribute("disabled") && el.offsetParent !== null) ||
          el === document.activeElement,
      );

    const first = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (first ?? container).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onEscape?.();
        return;
      }
      if (e.key !== "Tab") return;
      const els = focusables();
      if (els.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const firstEl = els[0];
      const lastEl = els[els.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === firstEl || document.activeElement === container) {
          e.preventDefault();
          lastEl.focus();
        }
      } else if (document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [enabled, onEscape, ref]);
}
