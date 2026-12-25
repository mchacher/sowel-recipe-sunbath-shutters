import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecipe } from "./index.js";
import type { RecipeInstanceHandle } from "./sowel-types.js";
import { FakeHome, params } from "./testing/ctx.testing.js";

const recipe = createRecipe();
let home: FakeHome;
let handle: RecipeInstanceHandle;

function start(extra: Record<string, unknown> = {}): void {
  recipe.validate(params(extra), home.ctx());
  handle = recipe.createInstance(params(extra), home.ctx());
}

/** Starts and lets the sun open the shutters. */
async function startOpened(extra: Record<string, unknown> = {}): Promise<void> {
  start(extra);
  home.sun(800);
  await home.pass(15);
  expect(home.position("s1")).toBe(100);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 24, 10, 0));
  home = new FakeHome();
});

afterEach(() => {
  handle?.stop();
  vi.useRealTimers();
});

describe("opening", () => {
  it("waits for the delay, then opens every closed shutter once", async () => {
    start();
    home.sun(400);
    await home.pass(9);
    expect(home.orders).toHaveLength(0);
    await home.pass(5);
    expect(home.ordersTo("s1")).toEqual([100]);
    expect(home.ordersTo("s2")).toEqual([100]);
    await home.pass(60);
    expect(home.orders).toHaveLength(2);
    expect(home.logged("Ouverture")).toBe(1);
  });

  it("starts the delay again after a dip", async () => {
    start();
    home.sun(800);
    await home.pass(8);
    home.sun(300);
    await home.pass(1);
    home.sun(800);
    await home.pass(9);
    expect(home.orders).toHaveLength(0);
    await home.pass(4);
    expect(home.orders).toHaveLength(2);
  });

  it("does nothing when it is mild outside, and says so once", async () => {
    home.outdoor(10);
    start();
    home.sun(900);
    await home.pass(60);
    expect(home.orders).toHaveLength(0);
    expect(home.logged("10,0 °C dehors")).toBe(1);
  });

  it("does nothing with an unknown outdoor temperature", async () => {
    home.equipments.get("meteo")!.data[1].stale = true;
    start();
    home.sun(900);
    await home.pass(30);
    expect(home.orders).toHaveLength(0);
  });

  it("works without an indoor sensor", async () => {
    home.indoor(30);
    await startOpened({ indoorSensor: undefined });
  });

  it("opens to the chosen position", async () => {
    start({ openPosition: 60 });
    home.sun(800);
    await home.pass(15);
    expect(home.ordersTo("s1")).toEqual([60]);
  });

  it("leaves alone a shutter that was already open, day and night", async () => {
    home.shutter("s2", 100);
    await startOpened();
    home.daylight = false;
    await home.pass(5);
    expect(home.ordersTo("s1")).toEqual([100, 0]);
    expect(home.ordersTo("s2")).toEqual([]);
  });

  it("counts no opening when every shutter is open", async () => {
    home.shutter("s1", 100).shutter("s2", 50);
    start();
    home.sun(800);
    await home.pass(60);
    expect(home.orders).toHaveLength(0);
    expect(home.state.get("cycles")).toBeUndefined();
    expect(home.logged("aucun volet n'est à ouvrir")).toBe(1);
  });

  it("opens no more than twice a day, and again the next day", async () => {
    start();
    for (let i = 0; i < 3; i++) {
      home.sun(800);
      await home.pass(15);
      home.sun(0);
      await home.pass(35);
    }
    expect(home.ordersTo("s1")).toEqual([100, 0, 100, 0]);
    vi.setSystemTime(new Date(2026, 11, 25, 10, 0));
    home.sun(800);
    await home.pass(15);
    expect(home.ordersTo("s1")).toHaveLength(5);
  });
});

describe("closing", () => {
  it("ignores a passing cloud, closes when the sun has gone", async () => {
    await startOpened();
    home.sun(100);
    await home.pass(25);
    home.sun(200);
    await home.pass(5);
    home.sun(100);
    await home.pass(29);
    expect(home.position("s1")).toBe(100);
    await home.pass(3);
    expect(home.position("s1")).toBe(0);
    expect(home.position("s2")).toBe(0);
    expect(home.logged("le soleil est parti")).toBe(1);
  });

  it("closes at night at once", async () => {
    await startOpened();
    home.daylight = false;
    await home.pass(1);
    expect(home.position("s1")).toBe(0);
  });

  it("closes at the end of the window and does not open before it", async () => {
    start({ windowStart: "11:00", windowEnd: "12:00" });
    home.sun(800);
    await home.pass(58);
    expect(home.orders).toHaveLength(0);
    await home.pass(5);
    expect(home.position("s1")).toBe(100);
    await home.pass(60);
    expect(home.position("s1")).toBe(0);
  });

  it("closes on a warm room and opens again only 1 °C below", async () => {
    await startOpened();
    home.indoor(24);
    await home.pass(5);
    expect(home.position("s1")).toBe(0);
    home.indoor(23.5);
    await home.pass(20);
    expect(home.position("s1")).toBe(0);
    home.indoor(22.9);
    await home.pass(2);
    expect(home.position("s1")).toBe(100);
  });

  it("closes when the solar measure stops", async () => {
    await startOpened();
    home.meterAlive = false;
    await home.pass(45);
    expect(home.position("s1")).toBe(100);
    await home.pass(10);
    expect(home.position("s1")).toBe(0);
    expect(home.logged("ne répond plus")).toBe(1);
  });
});

describe("gestures", () => {
  it.each([
    [{ kind: "manual" }],
    [{ kind: "button" }],
    [{ kind: "shared_access" }],
    [{ kind: "external", channel: "mqtt" }],
    [undefined],
  ])("a person's order (%j) stops openings until tomorrow", async (source) => {
    await startOpened();
    home.set("s1", "shutter_position", 40);
    home.emit("s1", source);
    home.sun(0);
    await home.pass(35);
    // The touched shutter is left alone, the other one still closes.
    expect(home.ordersTo("s1")).toEqual([100]);
    expect(home.ordersTo("s2")).toEqual([100, 0]);
    home.sun(800);
    await home.pass(30);
    expect(home.ordersTo("s2")).toHaveLength(2);
    vi.setSystemTime(new Date(2026, 11, 25, 10, 0));
    await home.pass(15);
    expect(home.ordersTo("s2")).toHaveLength(3);
  });

  it("opens with OPEN and closes with CLOSE, like the app's buttons", async () => {
    await startOpened({ shutters: ["s1"] });
    home.daylight = false;
    await home.pass(2);
    expect(home.orders.map((o) => [o.alias, o.value])).toEqual([
      ["state", "OPEN"],
      ["state", "CLOSE"],
    ]);
  });

  it.each(["OPEN", 100])("still closes at night what a person opened again (%s)", async (value) => {
    await startOpened();
    for (const id of ["s1", "s2"]) home.emit(id, { kind: "manual" }, value);
    expect(home.state.get("opened")).toEqual(["s1", "s2"]);
    expect(home.state.has("gestureDay")).toBe(false);
    home.daylight = false;
    await home.pass(2);
    expect(home.ordersTo("s1")).toEqual([100, 0]);
    expect(home.ordersTo("s2")).toEqual([100, 0]);
  });

  it.each(["CLOSE", "STOP", 40])("a person's %s is a gesture", async (value) => {
    await startOpened();
    home.emit("s1", { kind: "manual" }, value);
    expect(home.state.get("opened")).toEqual(["s2"]);
    expect(home.state.has("gestureDay")).toBe(true);
  });

  it("a person opening a shutter that is closing keeps it", async () => {
    await startOpened();
    home.answer = () => "ignored";
    home.daylight = false;
    await home.pass(1);
    home.emit("s1", { kind: "manual" }, "OPEN");
    expect(home.state.get("closing")).toEqual(["s2"]);
  });

  it("a mode or another recipe only takes its shutter", async () => {
    await startOpened();
    home.set("s1", "shutter_position", 0);
    home.emit("s1", { kind: "mode" });
    expect(home.state.get("gestureDay")).toBeUndefined();
    expect(home.state.get("opened")).toEqual(["s2"]);
    home.emit("s2", { kind: "recipe", recipeId: "freecooling" });
    expect(home.state.get("opened")).toEqual([]);
  });

  it("does not open again what another automation has just closed", async () => {
    await startOpened({ shutters: ["s1"] });
    home.set("s1", "shutter_position", 0);
    home.emit("s1", { kind: "mode" });
    await home.pass(120);
    expect(home.ordersTo("s1")).toEqual([100]);
    vi.setSystemTime(new Date(2026, 11, 25, 10, 0));
    await home.pass(15);
    expect(home.ordersTo("s1")).toEqual([100, 100]);
  });

  it("does not fight a move at the wall just after its own closing", async () => {
    await startOpened();
    home.daylight = false;
    await home.pass(1);
    expect(home.position("s1")).toBe(0);
    home.set("s1", "shutter_position", 100);
    await home.pass(30);
    expect(home.ordersTo("s1")).toEqual([100, 0]);
  });

  it("a delivery retry by the core is not a gesture", async () => {
    await startOpened();
    home.emit("s1", { kind: "external", channel: "delivery-retry" });
    expect(home.state.get("opened")).toEqual(["s1", "s2"]);
  });

  it("a move at the wall is a gesture", async () => {
    await startOpened();
    home.set("s1", "shutter_position", 30);
    await home.pass(2);
    expect(home.logged("à la main")).toBe(1);
    home.daylight = false;
    await home.pass(3);
    expect(home.ordersTo("s1")).toEqual([100]);
    expect(home.ordersTo("s2")).toEqual([100, 0]);
  });
});

describe("absence by motion", () => {
  const byMotion = { absence: "motion", absenceDelay: "1h" };

  it("opens only after the delay without motion", async () => {
    start(byMotion);
    home.sun(800);
    await home.pass(30);
    home.motion = true;
    await home.pass(1);
    home.motion = false;
    await home.pass(58);
    expect(home.orders).toHaveLength(0);
    await home.pass(5);
    expect(home.position("s1")).toBe(100);
  });

  it("sees a motion shorter than a tick", async () => {
    start(byMotion);
    home.sun(800);
    await home.pass(50);
    home.pulse();
    await home.pass(55);
    expect(home.orders).toHaveLength(0);
    await home.pass(8);
    expect(home.position("s1")).toBe(100);
  });

  it("closes only at night once somebody is back", async () => {
    start(byMotion);
    home.sun(800);
    await home.pass(65);
    expect(home.position("s1")).toBe(100);
    home.motion = true;
    home.sun(0);
    home.indoor(26);
    await home.pass(60);
    expect(home.position("s1")).toBe(100);
    home.daylight = false;
    await home.pass(2);
    expect(home.position("s1")).toBe(0);
  });

  it("falls back to the sun gone when the night is unknown", async () => {
    home.daylight = null;
    start(byMotion);
    home.sun(800);
    await home.pass(65);
    home.motion = true;
    home.sun(0);
    await home.pass(35);
    expect(home.position("s1")).toBe(0);
  });

  it("never opens in a zone without a sensor", async () => {
    home.motionSensors = 0;
    start(byMotion);
    home.sun(800);
    await home.pass(120);
    expect(home.orders).toHaveLength(0);
    expect(home.logged("Aucun détecteur", "warn")).toBe(1);
  });
});

describe("orders", () => {
  it.each(["fail", "throw", "ignored"] as const)("sends again after %s", async (answer) => {
    await startOpened();
    home.answer = (id) => (id === "s1" ? answer : "ok");
    home.daylight = false;
    await home.pass(1);
    expect(home.position("s2")).toBe(0);
    expect(home.position("s1")).toBe(100);
    home.answer = () => "ok";
    await home.pass(4);
    expect(home.position("s1")).toBe(0);
    expect(home.state.get("closing")).toEqual([]);
  });

  it("does not freeze on an order without an answer", async () => {
    await startOpened();
    home.answer = (id) => (id === "s1" ? "hang" : "ok");
    home.daylight = false;
    await home.pass(2);
    expect(home.position("s2")).toBe(0);
  });

  it("reports a shutter that does not close, once, and never gives up", async () => {
    await startOpened();
    home.answer = (id) => (id === "s1" ? "ignored" : "ok");
    home.daylight = false;
    await home.pass(300);
    expect(home.logged("n'est toujours pas fermé", "error")).toBe(1);
    const tries = home.ordersTo("s1").length;
    expect(tries).toBeGreaterThan(12);
    expect(tries).toBeLessThan(18);
    home.answer = () => "ok";
    await home.pass(61);
    expect(home.position("s1")).toBe(0);
  });

  it("opens the others while one shutter refuses to close", async () => {
    await startOpened();
    home.answer = (id) => (id === "s1" ? "ignored" : "ok");
    home.sun(0);
    await home.pass(50);
    home.sun(800);
    await home.pass(15);
    expect(home.ordersTo("s2")).toEqual([100, 0, 100]);
    expect(home.ordersTo("s1").at(-1)).toBe(0);
  });

  it("follows a shutter mounted the other way round", async () => {
    home.shutter("s1", 100);
    home.equipments.get("s1")!.invertDirection = true;
    start({ shutters: ["s1"] });
    home.sun(800);
    await home.pass(30);
    expect(home.position("s1")).toBe(0);
    home.daylight = false;
    await home.pass(10);
    expect(home.ordersTo("s1")).toEqual([100, 0]);
  });

  it("still closes a shutter that never confirmed its opening", async () => {
    home.answer = (id) => (id === "s1" ? "ignored" : "ok");
    start();
    home.sun(800);
    await home.pass(30);
    home.daylight = false;
    await home.pass(1);
    expect(home.ordersTo("s1").at(-1)).toBe(0);
  });

  it("drives a shutter without a position, by its move order", async () => {
    home.shutter("s3", null, [{ alias: "state", category: "shutter_move" }]);
    start({ shutters: ["s3"] });
    home.sun(800);
    await home.pass(20);
    home.daylight = false;
    await home.pass(20);
    expect(home.ordersTo("s3")).toEqual([100, 0]);
    expect(home.orders.map((o) => o.value)).toEqual(["OPEN", "CLOSE"]);
  });
});

describe("lifecycle", () => {
  it.each(["restart", "shutdown", undefined] as const)("closes after a %s", async (reason) => {
    await startOpened();
    handle.stop(reason);
    start();
    home.daylight = false;
    await home.pass(2);
    expect(home.position("s1")).toBe(0);
  });

  it("still closes when a sensor was deleted before the restart", async () => {
    await startOpened();
    handle.stop("shutdown");
    home.equipments.delete("meteo");
    home.equipments.delete("pv");
    start();
    home.daylight = false;
    await home.pass(2);
    expect(home.position("s1")).toBe(0);
  });

  it("finishes a closing cut by a restart", async () => {
    await startOpened();
    home.answer = () => "fail";
    home.daylight = false;
    await home.pass(1);
    handle.stop("restart");
    home.answer = () => "ok";
    start();
    await home.pass(1);
    expect(home.position("s1")).toBe(0);
  });

  it("forgets the shutters and the gesture when disabled", async () => {
    await startOpened();
    home.emit("s1", { kind: "manual" });
    handle.stop("disable");
    expect(home.state.has("opened")).toBe(false);
    expect(home.state.has("gestureDay")).toBe(false);
    start();
    home.daylight = false;
    await home.pass(5);
    expect(home.ordersTo("s2")).toEqual([100]);
  });

  it("does nothing after a stop, even during an order", async () => {
    start();
    home.sun(800);
    home.answer = () => "hang";
    await home.pass(11);
    const sent = home.orders.length;
    handle.stop("disable");
    handle.stop("disable");
    await home.pass(30);
    expect(home.orders).toHaveLength(sent);
    expect(home.handlers.size).toBe(0);
    expect(home.state.has("opened")).toBe(false);
  });

  it("survives a context that throws", async () => {
    start();
    const pv = home.equipments.get("pv")!;
    Object.defineProperty(pv, "data", {
      get: () => {
        throw new Error("boom");
      },
    });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(home.logged("boom", "warn")).toBe(1);
  });
});

describe("what the screen shows", () => {
  it("says what the recipe is doing under its name", async () => {
    const summary = () => home.state.get("summary");
    start();
    await home.pass(1);
    expect(summary()).toBe("en attente du soleil");
    home.sun(800);
    await home.pass(13);
    expect(summary()).toMatch(/^ouverts depuis 10:1\d$/);
    home.answer = () => "ignored";
    home.sun(0);
    await home.pass(33);
    expect(summary()).toBe("fermeture en cours");
  });

  it("says why nothing opens", async () => {
    home.outdoor(12);
    start();
    home.sun(800);
    await home.pass(15);
    expect(home.state.get("summary")).toBe("trop doux dehors");
    home.outdoor(5);
    home.emit("s1", { kind: "user" } as never);
    await home.pass(1);
    expect(home.state.get("summary")).toBe("en pause jusqu'à demain");
  });

  it("writes the line only when it changes, and clears it when disabled", async () => {
    let writes = 0;
    const ctx = home.ctx();
    const set = ctx.state.set.bind(ctx.state);
    ctx.state.set = (key, value) => {
      if (key === "summary") writes++;
      set(key, value);
    };
    handle = recipe.createInstance(params(), ctx);
    await home.pass(30);
    expect(writes).toBe(1);
    handle.stop("disable");
    expect(home.state.has("summary")).toBe(false);
  });

  it("names the room of shutters with the same name, and counts a long list", async () => {
    for (const id of ["s1", "s2"]) home.equipments.get(id)!.name = "Volet";
    await startOpened();
    expect(home.logged("(Volet Séjour, Volet Séjour)")).toBe(1);
    handle.stop("disable");
    home = new FakeHome().shutter("s3").shutter("s4");
    await startOpened({ shutters: ["s1", "s2", "s3", "s4"] });
    expect(home.logged("(4 volets)")).toBe(1);
  });
});
