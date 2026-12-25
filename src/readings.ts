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

/** The order bringing a shutter to a position, or null when it has none. */
export function orderFor(
  orders: readonly OrderBindingLike[],
  position: number,
): ShutterOrder | null {
  const byPosition = positionOrder(orders);
  if (byPosition) return { alias: byPosition.alias, value: position };
  const move = orders.find((o) => o.category === "shutter_move");
  if (!move) return null;
  const word = position > 0 ? "OPEN" : "CLOSE";
  return {
    alias: move.alias,
    value: move.enumValues?.find((v) => v.toUpperCase() === word) ?? word,
  };
}
