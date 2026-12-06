"use client";

import { useEffect } from "react";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";

/**
 * Applies the saved appearance to the document root.
 * The inline script in the root layout sets the same value before paint so
 * there is no dark-to-light flash on first load.
 */
export function ThemeController() {
  const [prefs, , hydrated] = useKoalaPreferences();

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const resolved =
        prefs.appearance === "system" ? (media.matches ? "light" : "dark") : prefs.appearance;
      root.dataset.theme = resolved;
      root.style.colorScheme = resolved;
    };

    apply();
    if (prefs.appearance !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [prefs.appearance, hydrated]);

  return null;
}
