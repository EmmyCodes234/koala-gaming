"use client";

import { useEffect, useRef, useState } from "react";
import { playTactileCue } from "@/lib/soundEffects";

const QUICK_PICKS = [3, 5, 10, 20, 25] as const;

export function TimeControlPicker({
  minutes,
  maxOvertimeMin,
  incrementSec = 0,
  onChangeMinutes,
  onChangeMaxOvertimeMin,
  onChangeIncrementSec,
  showOvertime = false,
  showIncrement = false,
}: {
  minutes: number;
  maxOvertimeMin: number;
  incrementSec?: number;
  onChangeMinutes: (m: number) => void;
  onChangeMaxOvertimeMin: (m: number) => void;
  onChangeIncrementSec?: (s: number) => void;
  showOvertime?: boolean;
  showIncrement?: boolean;
}) {
  const [customInput, setCustomInput] = useState("");
  const [customFocused, setCustomFocused] = useState(false);
  const [overtimeInput, setOvertimeInput] = useState("");
  const [overtimeFocused, setOvertimeFocused] = useState(false);
  const customRef = useRef<HTMLInputElement>(null);
  const overtimeRef = useRef<HTMLInputElement>(null);

  const isQuick = QUICK_PICKS.includes(minutes as (typeof QUICK_PICKS)[number]);

  // Keep custom input text in sync when minutes change externally
  useEffect(() => {
    if (!customFocused) {
      setCustomInput(isQuick ? "" : String(minutes));
    }
  }, [minutes, isQuick, customFocused]);

  useEffect(() => {
    if (!overtimeFocused) {
      setOvertimeInput(String(maxOvertimeMin));
    }
  }, [maxOvertimeMin, overtimeFocused]);

  function commitCustom(raw: string) {
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n) && n >= 1 && n <= 180) {
      onChangeMinutes(n);
    }
  }

  function commitOvertime(raw: string) {
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n) && n >= 1 && n <= 30) {
      onChangeMaxOvertimeMin(n);
    }
  }

  return (
    <div className="space-y-2.5">
      {/* Quick picks */}
      <div>
        <span className="block text-[11.5px] font-semibold text-[#9E998E]">Time control</span>
        <div className="mt-1.5 inline-flex flex-wrap items-center gap-0.5 rounded-[10px] bg-[#21201D] p-1">
          {QUICK_PICKS.map((m) => {
            const active = minutes === m && !customFocused;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setCustomInput("");
                  onChangeMinutes(m);
                  customRef.current?.blur();
                }}
                className={`min-h-[36px] min-w-[40px] cursor-pointer rounded-[8px] px-3 text-[11.5px] font-bold transition ${
                  active
                    ? "bg-white/[0.06] text-white"
                    : "text-[#9E998E] hover:text-white"
                }`}
              >
                {m}m
              </button>
            );
          })}

          {/* Custom numeric input */}
          <div className="relative flex items-center">
            <input
              ref={customRef}
              type="number"
              min={1}
              max={180}
              value={customInput}
              placeholder="Custom"
              onFocus={() => {
                setCustomFocused(true);
                if (!isQuick) setCustomInput(String(minutes));
              }}
              onBlur={() => {
                setCustomFocused(false);
                commitCustom(customInput);
              }}
              onChange={(e) => {
                setCustomInput(e.target.value);
                const n = parseInt(e.target.value, 10);
                if (!Number.isNaN(n) && n >= 1 && n <= 180) {
                  onChangeMinutes(n);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  commitCustom(customInput);
                  customRef.current?.blur();
                }
              }}
              className={`h-[34px] w-[72px] cursor-pointer rounded-[8px] border bg-[#21201D] px-2 text-center text-xs font-bold text-white placeholder:text-[#6E6A61] focus:outline-none ${
                !isQuick && !customFocused
                  ? "border-[#F5B800]/50 text-white"
                  : customFocused
                    ? "border-[#F5B800] text-white"
                    : "border-transparent text-[#8C877D]"
              }`}
              style={{ MozAppearance: "textfield" } as React.CSSProperties}
            />
            <span className="pointer-events-none absolute right-2 text-[10px] font-bold text-[#6E6A61]">
              {customFocused || (!isQuick && customInput !== "") ? "" : "m"}
            </span>
          </div>
        </div>
        <p className="mt-1 text-[10.5px] text-[#8C877D]">1–180 minutes per side</p>
      </div>

      {/* Per-move increment (optional) */}
      {showIncrement && onChangeIncrementSec && (
        <div>
          <span className="block text-[11.5px] font-semibold text-[#9E998E]">Increment per turn</span>
          <div className="mt-1.5 inline-flex flex-wrap items-center gap-0.5 rounded-[10px] bg-[#21201D] p-1">
            {[0, 3, 5, 10, 15].map((s) => {
              const active = incrementSec === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    playTactileCue("tick");
                    onChangeIncrementSec(s);
                  }}
                  className={`min-h-[36px] min-w-[40px] cursor-pointer rounded-[8px] px-3 text-[11.5px] font-bold transition ${
                    active
                      ? "bg-white/[0.06] text-white"
                      : "text-[#9E998E] hover:text-white"
                  }`}
                >
                  +{s}s
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[10.5px] text-[#8C877D]">
            Seconds added after each completed turn
          </p>
        </div>
      )}

      {/* Max overtime (optional) */}
      {showOvertime && (
        <div>
          <span className="block text-[11.5px] font-semibold text-[#9E998E]">Overtime cap</span>
          <div className="mt-1.5 inline-flex flex-wrap items-center gap-0.5 rounded-[10px] bg-[#21201D] p-1">
            {[3, 5, 10].map((m) => {
              const active = maxOvertimeMin === m && !overtimeFocused;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    playTactileCue("tick");
                    setOvertimeInput("");
                    onChangeMaxOvertimeMin(m);
                    overtimeRef.current?.blur();
                  }}
                  className={`min-h-[36px] min-w-[40px] cursor-pointer rounded-[8px] px-3 text-[11.5px] font-bold transition ${
                    active
                      ? "bg-white/[0.06] text-white"
                      : "text-[#9E998E] hover:text-white"
                  }`}
                >
                  {m}m
                </button>
              );
            })}
            <div className="relative flex items-center">
              <input
                ref={overtimeRef}
                type="number"
                min={1}
                max={30}
                value={overtimeInput}
                placeholder="Custom"
                onFocus={() => {
                  setOvertimeFocused(true);
                  const isStandard = [3, 5, 10].includes(maxOvertimeMin);
                  if (!isStandard) setOvertimeInput(String(maxOvertimeMin));
                }}
                onBlur={() => {
                  setOvertimeFocused(false);
                  commitOvertime(overtimeInput);
                }}
                onChange={(e) => {
                  setOvertimeInput(e.target.value);
                  const n = parseInt(e.target.value, 10);
                  if (!Number.isNaN(n) && n >= 1 && n <= 30) {
                    onChangeMaxOvertimeMin(n);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitOvertime(overtimeInput);
                    overtimeRef.current?.blur();
                  }
                }}
                className={`h-[34px] w-[72px] cursor-pointer rounded-[8px] border bg-[#21201D] px-2 text-center text-xs font-bold text-white placeholder:text-[#6E6A61] focus:outline-none ${
                  overtimeFocused ? "border-[#F5B800]" : "border-transparent text-[#8C877D]"
                }`}
                style={{ MozAppearance: "textfield" } as React.CSSProperties}
              />
              <span className="pointer-events-none absolute right-2 text-[10px] font-bold text-[#6E6A61]">
                {overtimeFocused ? "" : "m"}
              </span>
            </div>
          </div>
          <p className="mt-1 text-[10.5px] text-[#8C877D]">
            1–30 minutes · −10 pts per overtime minute
          </p>
        </div>
      )}
    </div>
  );
}
