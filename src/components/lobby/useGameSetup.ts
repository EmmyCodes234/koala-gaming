"use client";

import { useEffect, useRef, useState } from "react";
import { useKoalaPreferences } from "@/lib/useKoalaPreferences";
import type { ChallengeRule, DictionaryChoice, GameSetup } from "./lobbyApi";

export interface GameSetupOverrides {
  dictionary?: DictionaryChoice;
  minutes?: number;
  incrementSec?: number;
  maxOvertimeMin?: number;
  challengeRule?: ChallengeRule;
  rated?: boolean;
  vegasScoring?: boolean;
}

/**
 * Shared match-settings state for Play, Bots and Events.
 *
 * Local/account preferences hydrate the controls once, then any explicit
 * override (for example `/play?minutes=3`) wins.
 */
function resolveSetup(
  overrides: GameSetupOverrides | undefined,
  prefs: ReturnType<typeof useKoalaPreferences>[0],
) {
  return {
    dictionary: overrides?.dictionary ?? prefs.defaultDictionary,
    minutes: overrides?.minutes ?? prefs.defaultMinutes,
    incrementSec: overrides?.incrementSec ?? 0,
    maxOvertimeMin: overrides?.maxOvertimeMin ?? 5,
    challengeRule: overrides?.challengeRule ?? prefs.defaultChallengeRule,
    rated: overrides?.rated ?? prefs.defaultRated,
  };
}

export function useGameSetup(overrides?: GameSetupOverrides) {
  const [prefs, , prefsLoaded] = useKoalaPreferences();
  const overridesRef = useRef(overrides);
  const hydratedRef = useRef(false);
  const initial = resolveSetup(overrides, prefs);

  const [dictionary, setDictionary] = useState<DictionaryChoice>(initial.dictionary);
  const [minutes, setMinutes] = useState<number>(initial.minutes);
  const [incrementSec, setIncrementSec] = useState<number>(initial.incrementSec);
  const [maxOvertimeMin, setMaxOvertimeMin] = useState<number>(initial.maxOvertimeMin);
  const [challengeRule, setChallengeRule] = useState<ChallengeRule>(initial.challengeRule);
  const [rated, setRated] = useState<boolean>(initial.rated);
  const [vegasScoring, setVegasScoring] = useState<boolean>(overrides?.vegasScoring ?? false);
  const [vegasBestOf, setVegasBestOf] = useState<number>(7);
  const [vegasStakeNaira, setVegasStakeNaira] = useState<string>("50000");
  const [vegasBiggieNaira, setVegasBiggieNaira] = useState<string>("5000");

  useEffect(() => {
    if (!prefsLoaded || hydratedRef.current) return;
    hydratedRef.current = true;
    const next = resolveSetup(overridesRef.current, prefs);
    setDictionary(next.dictionary);
    setMinutes(next.minutes);
    setIncrementSec(next.incrementSec);
    setMaxOvertimeMin(next.maxOvertimeMin);
    setChallengeRule(next.challengeRule);
    setRated(next.rated);
  }, [prefs, prefsLoaded]);

  const setup: GameSetup = {
    dictionary,
    minutes,
    incrementSec,
    maxOvertimeMin,
    challengeRule,
    rated,
    vegasScoring,
    vegasTerms: vegasScoring
      ? {
          bestOf: vegasBestOf,
          gamesRequiredToWin: (vegasBestOf + 1) / 2,
          stakeKobo: Math.round((Number(vegasStakeNaira) || 0) * 100),
          biggieValueKobo: Math.round((Number(vegasBiggieNaira) || 0) * 100),
        }
      : null,
  };

  return {
    ...setup,
    setDictionary,
    setMinutes,
    setIncrementSec,
    setMaxOvertimeMin,
    setChallengeRule,
    setRated,
    vegasBestOf,
    setVegasBestOf,
    vegasStakeNaira,
    setVegasStakeNaira,
    vegasBiggieNaira,
    setVegasBiggieNaira,
    setVegasScoring,
  };
}

export type GameSetupState = ReturnType<typeof useGameSetup>;
