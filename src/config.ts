/** The instance parameters, read and checked (spec 001, FR1). */

import {
  hasPositionOrder,
  indoorBinding,
  orderFor,
  outdoorBinding,
  powerBinding,
} from "./readings.js";
import type { Equipment, RecipeContext } from "./sowel-types.js";

export const DEFAULTS = {
  outdoorMax: 10,
  indoorMax: 24,
  absence: "mode",
  /** Hours. */
  absenceDelay: 12,
  openPercent: 40,
  closePercent: 15,
  /** Minutes. */
  openDelay: 10,
  /** Minutes. */
  closeDelay: 30,
  openPosition: 100,
  maxCycles: 2,
} as const;

export interface Config {
  zoneId: string;
  shutterIds: string[];
  solarMeterId: string;
  sunnyPower: number;
  outdoorSensorId: string;
  outdoorMax: number;
  indoorSensorId: string | null;
  indoorMax: number;
  absence: "mode" | "motion";
  absenceDelay: number;
  openPercent: number;
  closePercent: number;
  openDelay: number;
  closeDelay: number;
  /** Minutes since local midnight. */
  window: { start: number; end: number } | null;
  openPosition: number;
  maxCycles: number;
}

type Params = Record<string, unknown>;

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function text(params: Params, id: string, label: string): string {
  if (isEmpty(params[id])) throw new Error(`${label} is required`);
  return String(params[id]);
}

function numeric(
  params: Params,
  id: string,
  label: string,
  min: number,
  max: number,
  fallback?: number,
): number {
  if (isEmpty(params[id])) {
    if (fallback === undefined) throw new Error(`${label} is required`);
    return fallback;
  }
  const n = Number(params[id]);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${label} must be between ${min} and ${max}`);
  }
  return n;
}

const UNITS = { s: 1000, m: 60_000, h: 3_600_000 };

/** A number in the slot's own unit. Before v0.1.2 the slots held "30s", "10m" or "1h". */
function duration(
  params: Params,
  id: string,
  label: string,
  unit: keyof typeof UNITS,
  max: number,
  fallback: number,
): number {
  const written = /^(\d+)\s*([smh])$/.exec(String(params[id] ?? ""));
  if (written) return Number(written[1]) * UNITS[written[2] as keyof typeof UNITS];
  return numeric(params, id, label, 0, max, fallback) * UNITS[unit];
}

function time(params: Params, id: string, label: string): number | null {
  if (isEmpty(params[id])) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(String(params[id]));
  const minutes = match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
    throw new Error(`${label} is not a time (HH:MM)`);
  }
  return minutes;
}

export function parseConfig(params: Params): Config {
  const rawShutters = params.shutters;
  const shutterIds = (Array.isArray(rawShutters) ? rawShutters : [rawShutters])
    .filter((v) => !isEmpty(v))
    .map(String);
  if (shutterIds.length === 0) throw new Error("At least one shutter is required");

  const absence = isEmpty(params.absence) ? DEFAULTS.absence : String(params.absence);
  if (absence !== "mode" && absence !== "motion") {
    throw new Error(`Unknown absence condition "${absence}"`);
  }

  const openPercent = numeric(params, "openPercent", "Opening threshold", 1, 100, 40);
  const closePercent = numeric(params, "closePercent", "Closing threshold", 0, 99, 15);
  if (closePercent >= openPercent) {
    throw new Error("The closing threshold must be below the opening threshold");
  }

  const start = time(params, "windowStart", "Sun window start");
  const end = time(params, "windowEnd", "Sun window end");
  if ((start === null) !== (end === null)) {
    throw new Error("The sun window needs both a start and an end");
  }
  if (start !== null && end !== null && end <= start) {
    throw new Error("The sun window must end after it starts");
  }

  return {
    zoneId: text(params, "zone", "A zone"),
    shutterIds: [...new Set(shutterIds)],
    solarMeterId: text(params, "solarMeter", "A solar meter"),
    sunnyPower: numeric(params, "sunnyPower", "Sunny-day power", 1, 1_000_000),
    outdoorSensorId: text(params, "outdoorSensor", "An outdoor temperature"),
    outdoorMax: numeric(params, "outdoorMax", "Outdoor maximum", -20, 40, DEFAULTS.outdoorMax),
    indoorSensorId: isEmpty(params.indoorSensor) ? null : String(params.indoorSensor),
    indoorMax: numeric(params, "indoorMax", "Indoor maximum", 10, 35, DEFAULTS.indoorMax),
    absence,
    absenceDelay: duration(
      params,
      "absenceDelay",
      "Time without motion",
      "h",
      720,
      DEFAULTS.absenceDelay,
    ),
    openPercent,
    closePercent,
    openDelay: duration(params, "openDelay", "Delay before opening", "m", 240, DEFAULTS.openDelay),
    closeDelay: duration(
      params,
      "closeDelay",
      "Delay before closing",
      "m",
      240,
      DEFAULTS.closeDelay,
    ),
    window: start !== null && end !== null ? { start, end } : null,
    openPosition: numeric(params, "openPosition", "Open position", 20, 100, 100),
    maxCycles: numeric(params, "maxCycles", "Openings a day", 1, 10, DEFAULTS.maxCycles),
  };
}

function existing(ctx: RecipeContext, id: string, label: string): Equipment {
  const equipment = ctx.equipmentManager.getById(id);
  if (!equipment) throw new Error(`${label} ${id} not found`);
  return equipment;
}

export function validateParams(params: Params, ctx: RecipeContext): void {
  const config = parseConfig(params);
  const { equipmentManager } = ctx;

  // The core validates at every start. An equipment deleted meanwhile must not
  // keep the instance from closing the shutters it had opened.
  if (["opened", "closing"].some((key) => (ctx.state.get(key) as unknown[] | null)?.length)) return;

  for (const id of config.shutterIds) {
    const shutter = existing(ctx, id, "Shutter");
    if (shutter.type !== "shutter") throw new Error(`"${shutter.name}" is not a shutter`);
    const orders = equipmentManager.getOrderBindingsWithDetails(id);
    if (!orderFor(orders, 100)) throw new Error(`"${shutter.name}" has no order to move it`);
    if (config.openPosition < 100 && !hasPositionOrder(orders)) {
      throw new Error(`"${shutter.name}" has no position order: it can only open fully`);
    }
  }

  const meter = existing(ctx, config.solarMeterId, "Solar meter");
  if (!powerBinding(equipmentManager.getDataBindingsWithValues(meter.id))) {
    throw new Error(`"${meter.name}" does not measure a power`);
  }
  const outdoor = existing(ctx, config.outdoorSensorId, "Outdoor temperature");
  if (!outdoorBinding(equipmentManager.getDataBindingsWithValues(outdoor.id), outdoor.type)) {
    throw new Error(`"${outdoor.name}" does not measure an outdoor temperature`);
  }
  if (config.indoorSensorId) {
    const indoor = existing(ctx, config.indoorSensorId, "Indoor temperature");
    if (!indoorBinding(equipmentManager.getDataBindingsWithValues(indoor.id))) {
      throw new Error(`"${indoor.name}" does not measure an indoor temperature`);
    }
  }
}
