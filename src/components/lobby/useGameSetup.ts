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
}

/**
 * Shared match-settings state for Play, Bots and Events.
 *
 * Local/account preferences hydrate the controls once, then any explicit
 * override (for example `/play?minutes=3`) wins.
 */
export function useGameSetup(overrides?: GameSetupOverrides) {
  const [prefs, , prefsLoaded] = useKoalaPreferences();
  const overridesRef = useRef(overrides);
  const hydratedRef = useRef(false);

  const [dictionary, setDictionary] = useState<DictionaryChoice>(prefs.defaultDictionary);
  const [minutes, setMinutes] = useState<number>(overrides?.minutes ?? prefs.defaultMinutes);
  const [incrementSec, setIncrementSec] = useState<number>(overrides?.incrementSec ?? 0);
  const [maxOvertimeMin, setMaxOvertimeMin] = useState<number>(overrides?.maxOvertimeMin ?? 5);
  const [challengeRule, setChallengeRule] = useState<ChallengeRule>(prefs.defaultChallengeRule);
  const [rated, setRated] = useState<boolean>(prefs.defaultRated);

  useEffect(() => {
    if (!prefsLoaded || hydratedRef.current) return;
    hydratedRef.current = true;
    setDictionary(overridesRef.current?.dictionary ?? prefs.defaultDictionary);
    setMinutes(overridesRef.current?.minutes ?? prefs.defaultMinutes);
    setIncrementSec(overridesRef.current?.incrementSec ?? 0);
    setMaxOvertimeMin(overridesRef.current?.maxOvertimeMin ?? 5);
    setChallengeRule(overridesRef.current?.challengeRule ?? prefs.defaultChallengeRule);
    setRated(overridesRef.current?.rated ?? prefs.defaultRated);
  }, [prefs, prefsLoaded]);

  const setup: GameSetup = {
    dictionary,
    minutes,
    incrementSec,
    maxOvertimeMin,
    challengeRule,
    rated,
  };

  return {
    ...setup,
    setDictionary,
    setMinutes,
    setIncrementSec,
    setMaxOvertimeMin,
    setChallengeRule,
    setRated,
  };
}

export type GameSetupState = ReturnType<typeof useGameSetup>;
