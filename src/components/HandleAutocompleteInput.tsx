"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { PlayerAvatar } from "./PlayerAvatar";
import { CountryFlag } from "./CountryFlag";

/**
 * Handle input with live player suggestions (searchRegistered).
 * Selecting a suggestion fills `@handle`; free text still works for
 * walk-in guest names where the parent supports them.
 */
export function HandleAutocompleteInput({
  value,
  onChange,
  placeholder,
  disabled,
  className = "",
  wrapperClassName = "",
  ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const q = value.trim().replace(/^@/, "");
  const results = useQuery(api.users.searchRegistered, q.length >= 2 ? { q, limit: 8 } : "skip");
  // Never suggest QA smoke-test accounts to directors.
  const items = (results ?? []).filter((u) => !/^qa(smoke|test)/i.test(u.handle));

  useEffect(() => {
    setActiveIndex(0);
  }, [q]);

  useEffect(() => {
    if (items.length === 0) setOpen(false);
  }, [items.length]);

  const select = (handle: string) => {
    onChange(`@${handle}`);
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div className={`relative min-w-0 ${wrapperClassName}`}>
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (items.length > 0) setOpen(true);
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!open || items.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => (i + 1) % items.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) => (i - 1 + items.length) % items.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            const pick = items[activeIndex];
            if (pick) select(pick.handle);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={className}
      />
      {open && items.length > 0 && (
        <div className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-[12px] border border-line-strong bg-surface p-1 shadow-xl">
          {items.map((u, i) => (
            <button
              key={u.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                select(u.handle);
              }}
              onMouseEnter={() => setActiveIndex(i)}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left transition ${
                i === activeIndex ? "bg-surface-3" : ""
              }`}
            >
              <PlayerAvatar src={u.avatarUrl} name={u.fullName || u.handle} size={26} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-bold text-ink">@{u.handle}</span>
                <span className="block truncate text-[11.5px] text-muted">{u.fullName}</span>
              </span>
              {u.countryCode && <CountryFlag code={u.countryCode} className="h-3 w-4 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
