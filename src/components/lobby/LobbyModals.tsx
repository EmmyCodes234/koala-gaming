"use client";

import { ReactNode, useEffect, useState } from "react";
import type { KoalaBot } from "@/lib/scrabbleData";
import { playTactileCue } from "@/lib/soundEffects";
import type { PublicUser } from "@/server/authStore";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";
import { ArrowTileIcon, KoalaIcon, PlusTileIcon } from "../ScrabbleIcons";
import { TimeControlPicker } from "./TimeControlPicker";
import type { GameSetupState } from "./useGameSetup";
import {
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
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-[22px] border border-white/[0.1] bg-[#262421] p-4 text-white shadow-[0_24px_60px_rgba(0,0,0,0.55)] sm:rounded-[20px] sm:p-6 ${maxWidth}`}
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
          className="text-xl font-bold tracking-tight text-white"
          style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
        >
          {title}
        </h2>
        {subtitle ? <p className="mt-1 text-xs text-[#9E998E]">{subtitle}</p> : null}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-[#33312D] text-white"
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
      <span className="block text-xs font-semibold text-[#9E998E]">{label}</span>
      <div className={`mt-1.5 grid ${columns} gap-1 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold`}>
        {options.map((option) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                playTactileCue("tick");
                onChange(option.value);
              }}
              className={`min-h-[36px] cursor-pointer rounded-[8px] px-1 py-1.5 transition ${
                active ? "bg-[#383531] text-white" : "text-[#8C877D] hover:text-white"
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
    <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[#21201D] px-3 py-2 text-xs">
      <div>
        <div className="font-semibold text-[#C8C3B8]">Rated game</div>
        <div className="mt-0.5 text-[10.5px] text-[#8C877D]">
          {rated ? "Your rating can move." : "Casual — rating stays put."}
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          playTactileCue("tick");
          onChange(!rated);
        }}
        aria-pressed={rated}
        className={`min-h-[34px] shrink-0 cursor-pointer rounded-[8px] px-3 py-1 text-[11px] font-bold ${
          rated ? "bg-[#229968] text-white" : "bg-[#383531] text-[#9E998E]"
        }`}
      >
        {rated ? "Rated" : "Casual"}
      </button>
    </div>
  );
}

export function BotPickerModal({
  open,
  bots,
  selectedBot,
  onSelectBot,
  setup,
  busy,
  error,
  onClose,
  onStart,
}: {
  open: boolean;
  bots: readonly KoalaBot[];
  selectedBot: KoalaBot;
  onSelectBot: (bot: KoalaBot) => void;
  setup: GameSetupState;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onStart: () => void;
}) {
  if (!open) return null;

  return (
    <ModalShell label="Face a Koala" onClose={onClose}>
      <ModalHeader
        title="Pick your Koala"
        subtitle="Choose a level, then start a bot game with your saved settings."
        onClose={onClose}
      />

      {error ? (
        <div className="mt-3 rounded-[10px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3 py-2 text-[11px] font-semibold text-[#FF8A98]">
          {error}
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {bots.map((bot) => {
          const picked = selectedBot.id === bot.id;
          return (
            <button
              key={bot.id}
              type="button"
              onClick={() => {
                playTactileCue("tile");
                onSelectBot(bot);
              }}
              aria-pressed={picked}
              className={`cursor-pointer rounded-[13px] border p-3 text-left transition duration-150 ${
                picked
                  ? "border-[#F5B800] bg-[#33312D]"
                  : "border-white/[0.08] bg-[#2E2C28] hover:bg-[#383531]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={34} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                      <span className="truncate">{bot.name}</span>
                      <CountryFlag code={bot.countryCode} size={12} />
                    </div>
                    <span className="mt-0.5 inline-block rounded-[5px] bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold text-[#D8D3C8]">
                      {bot.tag}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 rounded-[7px] bg-[#F5B800] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#181715]">
                  {bot.rating}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-[#A8A39A]">{bot.blurb}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <OptionGrid<DictionaryChoice>
          label="Words"
          value={setup.dictionary}
          columns="grid-cols-2"
          options={[
            { value: "CSW24", label: "CSW24" },
            { value: "NWL23", label: "NWL23" },
          ]}
          onChange={setup.setDictionary}
        />
        <div className="sm:col-span-2">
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
        </div>
        <OptionGrid<ChallengeRule>
          label="Challenge rule"
          value={setup.challengeRule}
          columns="grid-cols-3"
          options={[
            { value: "void", label: "Void" },
            { value: "single", label: "Single" },
            { value: "double", label: "Double" },
            { value: "five", label: "5 pts" },
            { value: "ten", label: "10 pts" },
            { value: "triple", label: "Triple" },
          ]}
          onChange={setup.setChallengeRule}
        />
        <div className="flex items-end">
          <div className="w-full rounded-[10px] bg-[#21201D] px-3 py-2 text-[11px] leading-relaxed text-[#9E998E]">
            Bot games are <span className="font-bold text-[#E6E2D8]">unrated</span>. Your rating
            stays safe while you practise.
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={onStart}
        className="koala-btn-amber mt-5 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-60"
      >
        <KoalaIcon size={16} />
        <span>{busy ? "Opening board…" : `Play ${selectedBot.name}`}</span>
        <ArrowTileIcon size={15} direction="right" />
      </button>
    </ModalShell>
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
        <div className="mt-3 rounded-[10px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3 py-2 text-[11px] font-semibold text-[#FF8A98]">
          {error}
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
        {[
          { id: "anyone" as const, label: "Anyone online" },
          { id: "direct" as const, label: "Specific player" },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              playTactileCue("tick");
              setAudience(option.id);
              setSearchError(null);
            }}
            className={`min-h-[36px] cursor-pointer rounded-[8px] px-2 py-1.5 transition ${
              audience === option.id
                ? "bg-[#383531] text-white"
                : "text-[#8C877D] hover:text-white"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {isDirect ? (
        <div className="mt-3">
          {selected ? (
            <div className="flex items-center justify-between gap-2 rounded-[11px] border border-[#F5B800]/35 bg-[#F5B800]/10 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <PlayerAvatar src={selected.avatarUrl} name={selected.fullName} size={32} />
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-white">
                    <span className="truncate">{selected.fullName}</span>
                    <CountryFlag code={selected.countryCode} size={12} />
                  </div>
                  <div className="truncate text-[10.5px] font-semibold text-[#F5C642]">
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
                className="min-h-[32px] shrink-0 cursor-pointer rounded-[8px] px-2 text-[11px] font-bold text-[#9E998E] hover:text-white"
              >
                Change
              </button>
            </div>
          ) : (
            <>
              <label htmlFor="seek-player" className="text-xs font-semibold text-[#9E998E]">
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
                className="mt-1.5 min-h-[40px] w-full rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-sm text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
              />
              <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                {searching ? (
                  <p className="px-1 py-2 text-[11px] font-semibold text-[#8C877D]">Searching…</p>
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
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-transparent px-2.5 py-2 text-left transition hover:border-white/[0.1] hover:bg-[#2E2C28]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <PlayerAvatar
                          src={player.avatarUrl}
                          name={player.fullName}
                          size={28}
                          statusDot={player.online ? "online" : null}
                        />
                        <span className="min-w-0">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-white">
                            <span className="truncate">{player.fullName}</span>
                            <CountryFlag code={player.countryCode} size={11} />
                          </span>
                          <span className="block truncate text-[10.5px] font-semibold text-[#9E998E]">
                            @{player.handle}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-[#F5B800]">
                        {player.ratings.cswRapid}
                      </span>
                    </button>
                  ))
                ) : query.trim().length >= 2 ? (
                  <p className="px-1 py-2 text-[11px] font-semibold text-[#8C877D]">
                    No players found. Check the handle and try again.
                  </p>
                ) : (
                  <p className="px-1 py-2 text-[11px] font-semibold text-[#8C877D]">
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
          options={[
            { value: "CSW24", label: "CSW24" },
            { value: "NWL23", label: "NWL23" },
          ]}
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
          options={[
            { value: "void", label: "Void" },
            { value: "single", label: "Single" },
            { value: "double", label: "Double" },
            { value: "five", label: "5 pts" },
            { value: "ten", label: "10 pts" },
            { value: "triple", label: "Triple" },
          ]}
          onChange={setup.setChallengeRule}
        />
        <RatedToggle rated={setup.rated} onChange={setup.setRated} />
      </div>

      {isDirect && searchError ? (
        <p className="mt-2 text-[11px] font-semibold text-[#FF8A98]">{searchError}</p>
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
