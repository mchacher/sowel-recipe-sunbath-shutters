import { describe, expect, it } from "vitest";
import { DEFAULTS, parseConfig } from "./config.js";
import { FR } from "./i18n.js";
import { createRecipe } from "./index.js";
import { FakeHome, params } from "./testing/ctx.testing.js";

const recipe = createRecipe();
const check = (extra: Record<string, unknown>, home = new FakeHome()) => {
  return () => recipe.validate(params(extra), home.ctx());
};

describe("validation", () => {
  it("accepts the minimal form and fills the defaults", () => {
    expect(check({ indoorSensor: undefined, absence: undefined })).not.toThrow();
    const config = parseConfig(params());
    expect(config).toMatchObject({
      outdoorMax: 10,
      indoorMax: 24,
      absenceDelay: 12 * 3_600_000,
      openPercent: 40,
      closePercent: 15,
      openDelay: 600_000,
      closeDelay: 1_800_000,
      openPosition: 100,
      maxCycles: 2,
      window: null,
    });
  });

  it.each([
    [{ zone: "" }, "zone is required"],
    [{ shutters: [] }, "At least one shutter"],
    [{ shutters: ["nope"] }, "not found"],
    [{ shutters: ["pv"] }, "not a shutter"],
    [{ solarMeter: undefined }, "solar meter is required"],
    [{ solarMeter: "s1" }, "does not measure a power"],
    [{ sunnyPower: "" }, "Sunny-day power is required"],
    [{ sunnyPower: 0 }, "Sunny-day power must be"],
    [{ outdoorSensor: "pv" }, "outdoor temperature"],
    [{ indoorSensor: "pv" }, "indoor temperature"],
    [{ openPercent: 20, closePercent: 20 }, "must be below"],
    [{ windowStart: "10:00" }, "both a start and an end"],
    [{ windowStart: "14:00", windowEnd: "10:00" }, "end after it starts"],
    [{ openPosition: 10 }, "Open position must be"],
    [{ openDelay: "soon" }, "Delay before opening must be"],
    [{ absence: "guess" }, "Unknown absence"],
  ])("refuses %j", (extra, message) => {
    expect(check(extra)).toThrow(message);
  });

  it("reads a delay in its unit, and the durations written before v0.1.2", () => {
    const delays = (openDelay: unknown, closeDelay: unknown, absenceDelay: unknown) => {
      const c = parseConfig(params({ openDelay, closeDelay, absenceDelay }));
      return [c.openDelay, c.closeDelay, c.absenceDelay].map((ms) => ms / 60_000);
    };
    expect(delays("5", 45, "2")).toEqual([5, 45, 120]);
    expect(delays("10m", "1h", "12h")).toEqual([10, 60, 720]);
    expect(delays("0", "", undefined)).toEqual([0, 30, 720]);
    expect(check({ openDelay: "500" })).toThrow("between 0 and 240");
  });

  it("refuses a partial opening without a position order", () => {
    const move = [{ alias: "state", category: "shutter_move" }];
    const home = new FakeHome().shutter("s3", null, move);
    expect(check({ shutters: ["s3"], openPosition: 50 }, home)).toThrow("only open fully");
    expect(check({ shutters: ["s3"] }, home)).not.toThrow();
    expect(check({ shutters: ["s4"] }, home.shutter("s4", 0, []))).toThrow("no order");
  });
});

it("translates every slot, group and option", () => {
  for (const slot of recipe.slots) {
    expect(FR.slots?.[slot.id], slot.id).toBeDefined();
    if (slot.group) expect(FR.groups?.[slot.group], slot.group).toBeDefined();
    for (const option of slot.options ?? []) {
      expect(FR.slots?.[slot.id].options?.[option.value]).toBeDefined();
    }
    if (slot.id in DEFAULTS) {
      expect(slot.defaultValue).toBe(DEFAULTS[slot.id as keyof typeof DEFAULTS]);
    }
  }
});
