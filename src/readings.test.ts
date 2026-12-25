import { describe, expect, it } from "vitest";
import {
  freshNumber,
  indoorBinding,
  orderFor,
  orderTarget,
  outdoorBinding,
  readPosition,
} from "./readings.js";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const at = (lastUpdated: string | null, value: unknown = 5, stale = false) => ({
  alias: "x",
  value,
  lastUpdated,
  stale,
});

describe("freshNumber", () => {
  it("reads a recent value, whatever the timestamp separator", () => {
    expect(freshNumber(at("2026-12-24 11:55:00Z"), NOW, 600_000)).toBe(5);
    expect(freshNumber(at("2026-12-24T11:55:00Z"), NOW, 600_000)).toBe(5);
  });

  it("is unknown when old, stale, undated, missing or not a number", () => {
    expect(freshNumber(at("2026-12-24 11:49:00Z"), NOW, 600_000)).toBeNull();
    expect(freshNumber(at("2026-12-24 11:59:00Z", 5, true), NOW, 600_000)).toBeNull();
    expect(freshNumber(at(null), NOW, 600_000)).toBeNull();
    expect(freshNumber(undefined, NOW, 600_000)).toBeNull();
    expect(freshNumber(at("2026-12-24 11:59:00Z", null), NOW, 600_000)).toBeNull();
  });
});

describe("temperatures", () => {
  const indoor = { alias: "temperature_2", category: "temperature" };
  const outdoor = { alias: "temperature", category: "temperature_outdoor" };

  it("tells the two temperatures of a weather station apart", () => {
    expect(outdoorBinding([indoor, outdoor], "weather")).toBe(outdoor);
    expect(indoorBinding([outdoor, indoor])).toBe(indoor);
  });

  it("takes a plain temperature as outdoor on a sensor only", () => {
    expect(outdoorBinding([indoor], "sensor")).toBe(indoor);
    expect(outdoorBinding([indoor], "thermostat")).toBeUndefined();
  });
});

describe("orderFor", () => {
  it("opens and closes fully with the move order, and partly with the position", () => {
    const orders = [
      { alias: "state", category: "shutter_move", enumValues: ["OPEN", "CLOSE", "STOP"] },
      { alias: "pos", category: "set_shutter_position" },
    ];
    expect(orderFor(orders, 100)).toEqual({ alias: "state", value: "OPEN" });
    expect(orderFor(orders, 0)).toEqual({ alias: "state", value: "CLOSE" });
    expect(orderFor(orders, 60)).toEqual({ alias: "pos", value: 60 });
  });

  it("keeps the position when the move order does not declare its words", () => {
    const orders = [
      { alias: "state", category: "shutter_move" },
      { alias: "pos", category: "set_shutter_position" },
    ];
    expect(orderFor(orders, 100)).toEqual({ alias: "pos", value: 100 });
    expect(orderFor([{ alias: "position" }], 0)).toEqual({ alias: "position", value: 0 });
  });

  it("falls back to the move order, in the case it declares", () => {
    const orders = [{ alias: "state", category: "shutter_move", enumValues: ["open", "close"] }];
    expect(orderFor(orders, 100)).toEqual({ alias: "state", value: "open" });
    expect(orderFor(orders, 0)).toEqual({ alias: "state", value: "close" });
  });

  it("is null without an order", () => {
    expect(orderFor([], 100)).toBeNull();
  });
});

it("reads no position as unknown", () => {
  expect(readPosition([])).toBeNull();
  expect(readPosition([{ alias: "position", value: 7 }])).toBe(7);
});

it("reads where an executed order goes, flipped by the core when inverted", () => {
  expect(["OPEN", "close", "STOP", 40, undefined].map((v) => orderTarget(v))).toEqual([
    100,
    0,
    null,
    40,
    null,
  ]);
  expect(["CLOSE", "OPEN", "STOP", 0].map((v) => orderTarget(v, true))).toEqual([
    100,
    0,
    null,
    100,
  ]);
});
