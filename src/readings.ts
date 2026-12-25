/** From an equipment's bindings to the values and orders the recipe needs (spec 001, FR4, FR7). Pure. */

import type { DataBindingLike, OrderBindingLike } from "./sowel-types.js";

const MINUTE = 60_000;
export const SUN_MAX_AGE = 20 * MINUTE;
export const TEMPERATURE_MAX_AGE = 120 * MINUTE;
/** A real shutter may settle at 5 to 8 % when closed. */
export const POSITION_TOLERANCE = 10;

function parseTime(value: string | null | undefined): number {
  return value ? Date.parse(value.replace(" ", "T")) : NaN;
}

/** The value of a binding, or null when it is missing, stale or too old. */
export function freshNumber(
  binding: DataBindingLike | undefined,
  now: number,
  maxAge: number,
): number | null {
  if (!binding || binding.stale) return null;
  if (typeof binding.value !== "number" || !Number.isFinite(binding.value)) return null;
  const at = parseTime(binding.lastUpdated);
  if (Number.isNaN(at) || now - at > maxAge) return null;
  return binding.value;
}

export function powerBinding(data: readonly DataBindingLike[]): DataBindingLike | undefined {
  return data.find((d) => d.category === "power");
}

/** A weather station carries both temperatures: the category tells them apart. */
export function outdoorBinding(
  data: readonly DataBindingLike[],
  equipmentType: string,
): DataBindingLike | undefined {
  return (
    data.find((d) => d.category === "temperature_outdoor") ??
    (equipmentType === "sensor" ? data.find((d) => d.category === "temperature") : undefined)
  );
}

export function indoorBinding(data: readonly DataBindingLike[]): DataBindingLike | undefined {
  return data.find((d) => d.category === "temperature");
}

/** The reported position, 0 closed to 100 open, or null when the shutter reports none. */
export function readPosition(data: readonly DataBindingLike[], inverted = false): number | null {
  const binding =
    data.find((d) => d.category === "shutter_position") ?? data.find((d) => d.alias === "position");
  if (typeof binding?.value !== "number") return null;
  return inverted ? 100 - binding.value : binding.value;
}

export interface ShutterOrder {
  alias: string;
  value: number | string;
}

export function hasPositionOrder(orders: readonly OrderBindingLike[]): boolean {
  return positionOrder(orders) !== undefined;
}

function positionOrder(orders: readonly OrderBindingLike[]): OrderBindingLike | undefined {
  return (
    orders.find((o) => o.category === "set_shutter_position") ??
    orders.find((o) => o.alias === "position")
  );
}

/**
 * The order bringing a shutter to a position, or null when it has none.
 *
 * Fully open and fully closed go through OPEN and CLOSE, as the app's own
 * buttons do. "Position 100" is not the same thing on every module: a Schneider
 * S520567 goes up, then comes back down by itself while it reports 100 (seen on
 * the first installation, with a light sensor in the room).
 */
export function orderFor(
  orders: readonly OrderBindingLike[],
  position: number,
): ShutterOrder | null {
  const byPosition = positionOrder(orders);
  const move = orders.find((o) => o.category === "shutter_move");
  const word = position > 0 ? "OPEN" : "CLOSE";
  const declared = move?.enumValues?.find((v) => v.toUpperCase() === word);
  const partial = position > 0 && position < 100;
  if (byPosition && (partial || !declared)) return { alias: byPosition.alias, value: position };
  return move ? { alias: move.alias, value: declared ?? word } : null;
}

/** Where an executed order sends a shutter, 0 to 100, or null when it does not say (STOP). */
export function orderTarget(value: unknown, inverted = false): number | null {
  const word = typeof value === "string" ? value.toUpperCase() : value;
  const sent = word === "OPEN" ? 100 : word === "CLOSE" ? 0 : word;
  if (typeof sent !== "number") return null;
  return inverted ? 100 - sent : sent;
}
