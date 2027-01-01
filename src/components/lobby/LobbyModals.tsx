"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { useDialogFocus } from "../useDialogFocus";
import { playTactileCue } from "@/lib/soundEffects";
import type { PublicUser } from "@/server/authStore";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";
import { ArrowTileIcon, PlusTileIcon } from "../ScrabbleIcons";
import { TimeControlPicker } from "./TimeControlPicker";
import type { GameSetupState } from "./useGameSetup";
import {
  CHALLENGE_RULE_OPTIONS,
  DICTIONARY_OPTIONS,
  searchPlayers,
  type ChallengeRule,
  type DictionaryChoice,
} from "./lobbyApi";

export type SeekAudience = "anyone" | "direct";

function ModalShell({
  label,
  onClose,
  maxWidth = "sm:max-w-[520px]",
  children,
}: {
  label: string;
  onClose: () => void;
  maxWidth?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, { onEscape: onClose });
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-[22px] border border-line bg-surface p-5 text-ink shadow-float sm:rounded-[20px] sm:p-7 ${maxWidth}`}
      >
        {children}
      </div>
    </div>
  );
}

function ModalHeader({
  title,
  subtitle,
  onClose,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2
          className="text-xl font-bold tracking-tight text-ink"
          style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
        >
          {title}
        </h2>
        {subtitle ? <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-wash text-ink transition hover:bg-wash-strong"
      >
        <PlusTileIcon size={15} className="rotate-45" />
      </button>
    </div>
  );
}

function OptionGrid<T extends string | number>({
  label,
  value,
  options,
  columns,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  columns: string;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <span className="block text-[11.5px] font-semibold text-muted">{label}</span>
      <div className={`mt-1.5 grid ${columns} gap-0.5 rounded-[10px] bg-rail p-1 text-[11.5px] font-bold`}>
        {options.map((option) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                playTactileCue("tick");
                onChange(option.value);
              }}
              className={`min-h-[36px] cursor-pointer rounded-[8px] px-1 py-1.5 transition ${
                active ? "bg-wash text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RatedToggle({ rated, onChange }: { rated: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={rated}
      aria-label="Rated game"
      onClick={() => {
        playTactileCue("tick");
        onChange(!rated);
      }}
      className="flex w-full items-center justify-between gap-3 rounded-[10px] bg-rail px-3.5 py-3 text-left text-[12.5px] transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
    >
      <span className="min-w-0">
        <span className="block font-semibold text-ink-3">Rated game</span>
        <span className="mt-0.5 block text-[11.5px] text-muted-2">
          {rated ? "On, your rating can move." : "Off, casual, rating stays put."}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full transition-colors ${
          rated ? "bg-emerald" : "bg-surface-4"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            rated ? "translate-x-[23px]" : "translate-x-[3px]"
          }`}
        />
      </span>
    </button>
  );
}

function VegasToggle({ vegas, onChange }: { vegas: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={vegas}
      aria-label="Vegas scoring"
      onClick={() => {
        playTactileCue("tick");
        onChange(!vegas);
      }}
      className="flex w-full items-center justify-between gap-3 rounded-[10px] bg-rail px-3.5 py-3 text-left text-[12.5px] transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
    >
      <span className="min-w-0">
        <span className="block font-semibold text-ink-3">Vegas scoring</span>
        <span className="mt-0.5 block text-[11.5px] text-muted-2">
          {vegas ? "On, Biggies counted automatically, series terms below." : "Off, standard scoring only."}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full transition-colors ${
          vegas ? "bg-gold" : "bg-surface-4"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            vegas ? "translate-x-[23px]" : "translate-x-[3px]"
          }`}
        />
      </span>
    </button>
  );
}

export function SeekModal({
  open,
  initialAudience = "anyone",
  initialTargetHandle,
  setup,
  busy,
  user,
  error,
  onClose,
  onCreate,
  onCreateInviteLink,
}: {
  open: boolean;
  initialAudience?: SeekAudience;
  initialTargetHandle?: string;
  setup: GameSetupState;
  busy: boolean;
  user: PublicUser | null;
  error: string | null;
  onClose: () => void;
  onCreate: (targetHandle?: string) => void;
  onCreateInviteLink?: () => void;
}) {
  const [audience, setAudience] = useState<SeekAudience>(initialAudience);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicUser[]>([]);
  const [selected, setSelected] = useState<PublicUser | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAudience(initialAudience);
    const cleanTarget = (initialTargetHandle ?? "").trim().replace(/^@/, "");
    setQuery(cleanTarget);
    setResults([]);
    setSelected(null);
    setSearchError(null);
    if (cleanTarget.length >= 2 && initialAudience === "direct") {
      void searchPlayers(cleanTarget).then((res) => {
        if (res.ok && res.players.length > 0) {
          const exact =
            res.players.find((p) => p.handle.toLowerCase() === cleanTarget.toLowerCase()) ??
            res.players[0];
          setSelected(exact);
        }
      });
    }
  }, [open, initialAudience, initialTargetHandle]);

  useEffect(() => {
    if (!open || audience !== "direct") return;
    const term = query.trim().replace(/^@/, "");
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const res = await searchPlayers(term);
      if (cancelled) return;
      setSearching(false);
      if (!res.ok) {
        setResults([]);
        setSearchError(res.error);
        return;
      }
      setSearchError(null);
      setResults(res.players);
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, audience, query]);

  if (!open) return null;

  const isDirect = audience === "direct";

  const handleSubmit = () => {
    if (isDirect) {
      if (!selected) {
        setSearchError("Search for a handle and pick a player first.");
        return;
      }
      onCreate(selected.handle);
      return;
    }
    onCreate();
  };

  return (
    <ModalShell label="Create a seek" onClose={onClose} maxWidth="sm:max-w-[520px]">
      <ModalHeader
        title={isDirect ? "Challenge a player" : "Open a table"}
        subtitle={
          isDirect
            ? "Find a player by handle and send them a private seek."
            : "Publish your settings and let anyone online take the other seat."
        }
        onClose={onClose}
      />

      {error ? (
        <div className="mt-3 rounded-[10px] border border-crimson/35 bg-crimson/15 px-3 py-2 text-[11px] font-semibold text-crimson-ink">
          {error}
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-[10px] bg-rail p-1 text-xs font-bold">
        {[
          { id: "anyone" as const, label: "Anyone online" },
          { id: "direct" as const, label: "Specific player" },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={audience === option.id}
            onClick={() => {
              playTactileCue("tick");
              setAudience(option.id);
              setSearchError(null);
            }}
            className={`min-h-[36px] cursor-pointer rounded-[8px] px-2 py-1.5 transition ${
              audience === option.id
                ? "bg-wash text-ink"
                : "text-muted-2 hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {isDirect ? (
        <div className="mt-3">
          {selected ? (
            <div className="flex items-center justify-between gap-2 rounded-[12px] border border-line-strong bg-wash-soft px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <PlayerAvatar src={selected.avatarUrl} name={selected.fullName} size={34} />
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <span className="break-words">{selected.fullName}</span>
                    <CountryFlag code={selected.countryCode} size={12} />
                  </div>
                  <div className="break-words text-[11px] font-semibold text-gold-ink">
                    @{selected.handle}
                    {selected.online ? " · Online" : ""}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setQuery("");
                  setResults([]);
                }}
                className="min-h-[32px] shrink-0 cursor-pointer rounded-[8px] px-2 text-[11px] font-bold text-muted hover:text-ink"
              >
                Change
              </button>
            </div>
          ) : (
            <>
              <label htmlFor="seek-player" className="text-[11.5px] font-semibold text-muted">
                Player handle
              </label>
              <input
                id="seek-player"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchError(null);
                }}
                placeholder="@handle or name"
                autoComplete="off"
                className="mt-1.5 min-h-[42px] w-full rounded-[10px] border border-line bg-rail px-3 py-2.5 text-[13px] text-ink placeholder:text-faint focus:border-gold focus:outline-none"
              />
              <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                {searching ? (
                  <p className="px-1 py-2 text-[11px] font-semibold text-muted-2">Searching…</p>
                ) : results.length > 0 ? (
                  results.map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => {
                        playTactileCue("tile");
                        setSelected(player);
                        setSearchError(null);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-transparent px-2.5 py-2 text-left transition hover:border-line-strong hover:bg-surface-2"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <PlayerAvatar
                          src={player.avatarUrl}
                          name={player.fullName}
                          size={28}
                          statusDot={player.online ? "online" : null}
                        />
                        <span className="min-w-0">
                          <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold text-ink">
                            <span className="break-words">{player.fullName}</span>
                            <CountryFlag code={player.countryCode} size={11} />
                          </span>
                          <span className="block break-words text-[11px] font-semibold text-muted">
                            @{player.handle}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-gold-ink">
                        {player.ratings.cswRapid}
                      </span>
                    </button>
                  ))
                ) : query.trim().length >= 2 ? (
                  <p className="px-1 py-2 text-[11px] font-semibold text-muted-2">
                    No players found. Check the handle and try again.
                  </p>
                ) : (
                  <p className="px-1 py-2 text-[11px] font-semibold text-muted-2">
                    Type at least two characters to search.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      ) : null}

      <div className="mt-4 space-y-3.5">
        <OptionGrid<DictionaryChoice>
          label="Word list"
          value={setup.dictionary}
          columns="grid-cols-2"
          options={DICTIONARY_OPTIONS}
          onChange={setup.setDictionary}
        />
        <TimeControlPicker
          minutes={setup.minutes}
          incrementSec={setup.incrementSec}
          maxOvertimeMin={setup.maxOvertimeMin}
          onChangeMinutes={setup.setMinutes}
          onChangeIncrementSec={setup.setIncrementSec}
          onChangeMaxOvertimeMin={setup.setMaxOvertimeMin}
          showIncrement
          showOvertime
        />
        <OptionGrid<ChallengeRule>
          label="Challenge rule"
          value={setup.challengeRule}
          columns="grid-cols-3"
          options={CHALLENGE_RULE_OPTIONS}
          onChange={setup.setChallengeRule}
        />
        <RatedToggle rated={setup.rated} onChange={setup.setRated} />
        <VegasToggle vegas={setup.vegasScoring ?? false} onChange={setup.setVegasScoring} />
        {setup.vegasScoring ? (
          <div className="space-y-3 border-t border-line pt-3">
            <OptionGrid<number>
              label="Series, best of games"
              value={setup.vegasBestOf}
              columns="grid-cols-4"
              options={[1, 3, 5, 7, 9, 11, 13, 15].map((n) => ({ value: n, label: String(n) }))}
              onChange={setup.setVegasBestOf}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[11.5px] font-semibold text-muted">Stake per game, each player (₦)</span>
                <input
                  inputMode="numeric"
                  value={setup.vegasStakeNaira}
                  onChange={(e) => setup.setVegasStakeNaira(e.target.value.replace(/[^0-9]/g, ""))}
                  className="mt-1.5 w-full rounded-[10px] border border-line bg-surface px-3 py-2.5 text-[13px] text-ink outline-none focus:border-gold"
                  aria-label="Vegas stake per game per player in naira"
                />
              </div>
              <div>
                <span className="block text-[11.5px] font-semibold text-muted">Per Biggie (₦)</span>
                <input
                  inputMode="numeric"
                  value={setup.vegasBiggieNaira}
                  onChange={(e) => setup.setVegasBiggieNaira(e.target.value.replace(/[^0-9]/g, ""))}
                  className="mt-1.5 w-full rounded-[10px] border border-line bg-surface px-3 py-2.5 text-[13px] text-ink outline-none focus:border-gold"
                  aria-label="Vegas value per Biggie in naira"
                />
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-2">
              Your opponent sees these exact terms when they join. Biggies tracked: J, K, Q, X, Z, both blanks, both bingos, played or held at game end.
            </p>
          </div>
        ) : null}
      </div>

      {isDirect && searchError ? (
        <p className="mt-2 text-[11px] font-semibold text-crimson-ink">{searchError}</p>
      ) : null}

      <div className="mt-5 space-y-2">
        {isDirect && onCreateInviteLink && (
          <button
            type="button"
            disabled={busy}
            onClick={onCreateInviteLink}
            className="koala-btn-amber inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-2.5 text-xs font-extrabold disabled:opacity-60"
          >
            <span>{busy ? "Creating board…" : "Create & Copy Instant Invite Link"}</span>
            <ArrowTileIcon size={14} direction="right" />
          </button>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleSubmit}
          className="koala-btn-emerald inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-60"
        >
          <span>
            {busy
              ? "Publishing…"
              : !user || user.isGuest
                ? "Sign up to challenge rated"
                : isDirect
                  ? selected
                    ? `Challenge @${selected.handle}`
                    : "Choose a player"
                  : "Publish open seek"}
          </span>
          <ArrowTileIcon size={15} direction="right" />
        </button>
      </div>
    </ModalShell>
  );
}
