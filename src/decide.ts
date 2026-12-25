/** The rules of spec 001 (FR2, FR3, FR5) on plain data. Pure. */

import type { Config } from "./config.js";

/** The room must cool by this much after an overheat closing before a new opening. */
export const OVERHEAT_MARGIN = 1;

export interface SunTimers {
  /** Since when the sun is there, or null. */
  thereSince: number | null;
  /** Since when the sun is gone (or unknown), or null. */
  goneSince: number | null;
}

/** Between the two thresholds neither timer runs: the current state holds. */
export function nextSunTimers(
  timers: SunTimers,
  percent: number | null,
  now: number,
  config: Pick<Config, "openPercent" | "closePercent">,
): SunTimers {
  const there = percent !== null && percent >= config.openPercent;
  const gone = percent === null || percent < config.closePercent;
  return {
    thereSince: there ? (timers.thereSince ?? now) : null,
    goneSince: gone ? (timers.goneSince ?? now) : null,
  };
}

export interface Situation {
  now: number;
  timers: SunTimers;
  sunPercent: number | null;
  outdoor: number | null;
  indoor: number | null;
  /** Null when Sowel has no home coordinates. */
  daylight: boolean | null;
  inWindow: boolean;
  absent: boolean;
  gestureToday: boolean;
  cyclesToday: number;
  overheated: boolean;
}

export type Blocker =
  | "night"
  | "window"
  | "present"
  | "gesture"
  | "cycles"
  | "outdoor-unknown"
  | "outdoor-warm"
  | "indoor-warm";

export function sunIsThere(s: Situation, config: Config): boolean {
  return s.timers.thereSince !== null && s.now - s.timers.thereSince >= config.openDelay;
}

/** What prevents an opening although the sun is there, or null. */
export function openBlocker(s: Situation, config: Config): Blocker | null {
  if (s.daylight === false) return "night";
  if (!s.inWindow) return "window";
  if (!s.absent) return "present";
  if (s.gestureToday) return "gesture";
  if (s.cyclesToday >= config.maxCycles) return "cycles";
  if (s.outdoor === null) return "outdoor-unknown";
  if (s.outdoor >= config.outdoorMax) return "outdoor-warm";
  if (s.indoor !== null) {
    const limit = s.overheated ? config.indoorMax - OVERHEAT_MARGIN : config.indoorMax;
    if (s.indoor >= limit) return "indoor-warm";
  }
  return null;
}

export type CloseReason = "night" | "window" | "overheat" | "no-sun" | "no-measure";

/** Why the shutters the recipe opened must close now, or null. */
export function closeReason(s: Situation, config: Config): CloseReason | null {
  if (s.daylight === false) return "night";
  const gone = s.timers.goneSince !== null && s.now - s.timers.goneSince >= config.closeDelay;
  const sunReason: CloseReason = s.sunPercent === null ? "no-measure" : "no-sun";
  // Somebody is home: only the night closes, or its best substitute.
  if (!s.absent) return s.daylight === null && gone ? sunReason : null;
  if (!s.inWindow) return "window";
  if (s.indoor !== null && s.indoor >= config.indoorMax) return "overheat";
  return gone ? sunReason : null;
}
