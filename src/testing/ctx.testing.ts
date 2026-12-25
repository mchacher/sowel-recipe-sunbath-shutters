/** A fake home: two shutters that move, a solar meter, a weather station, motion, sunlight. */

import { vi } from "vitest";
import type {
  DataBindingLike,
  DispatchResult,
  OrderBindingLike,
  OrderExecutedEvent,
  OrderSource,
  RecipeContext,
  ZoneDataEvent,
} from "../sowel-types.js";

const MINUTE = 60_000;

interface FakeEquipment {
  name: string;
  type: string;
  data: DataBindingLike[];
  orders: OrderBindingLike[];
  invertDirection?: boolean;
}

const SHUTTER_ORDERS: OrderBindingLike[] = [
  { alias: "position", category: "set_shutter_position" },
  { alias: "state", category: "shutter_move", enumValues: ["OPEN", "CLOSE", "STOP"] },
];

export class FakeHome {
  readonly equipments = new Map<string, FakeEquipment>();
  readonly orders: { id: string; alias: string; value: unknown; at: number }[] = [];
  readonly logs: { message: string; level: string }[] = [];
  readonly state = new Map<string, unknown>();
  readonly handlers = new Set<(e: OrderExecutedEvent) => void>();
  readonly zoneHandlers = new Set<(e: ZoneDataEvent) => void>();
  daylight: boolean | null = true;
  motion = false;
  motionSensors = 1;
  /** Measures stop being refreshed when false. */
  meterAlive = true;
  /** How a dispatch answers; "ignored" accepts the order and moves nothing. */
  answer: (id: string) => "ok" | "fail" | "throw" | "hang" | "ignored" = () => "ok";

  constructor() {
    this.shutter("s1").shutter("s2");
    this.equipments.set("pv", {
      name: "Solaire",
      type: "energy_production_meter",
      data: [
        { alias: "energy", category: "energy", value: 5 },
        { alias: "power", category: "power", value: 0 },
      ],
      orders: [],
    });
    this.equipments.set("meteo", {
      name: "Station",
      type: "weather",
      data: [
        { alias: "temperature_2", category: "temperature", value: 18 },
        { alias: "temperature", category: "temperature_outdoor", value: 5 },
      ],
      orders: [],
    });
    this.touch();
  }

  shutter(id: string, position: number | null = 0, orders = SHUTTER_ORDERS): this {
    this.equipments.set(id, {
      name: id,
      type: "shutter",
      data:
        position === null
          ? []
          : [{ alias: "position", category: "shutter_position", value: position }],
      orders,
    });
    return this;
  }

  set(id: string, category: string, value: unknown): void {
    const binding = this.equipments.get(id)?.data.find((d) => d.category === category);
    if (binding) binding.value = value;
  }

  position(id: string): unknown {
    return this.equipments.get(id)?.data[0]?.value;
  }

  sun(watts: number): void {
    this.set("pv", "power", watts);
  }

  outdoor(value: number): void {
    this.set("meteo", "temperature_outdoor", value);
  }

  indoor(value: number): void {
    this.set("meteo", "temperature", value);
  }

  /** The devices report again: every value is fresh. */
  touch(): void {
    // The core's timestamps carry a space, not a T.
    const at = new Date().toISOString().replace("T", " ");
    for (const [id, equipment] of this.equipments) {
      if (id === "pv" && !this.meterAlive) continue;
      for (const binding of equipment.data) binding.lastUpdated = at;
    }
  }

  emit(id: string, source?: OrderSource, value?: unknown): void {
    for (const handler of [...this.handlers]) {
      handler({ type: "equipment.order.executed", equipmentId: id, source, value });
    }
  }

  /** A motion pulse shorter than a tick. */
  pulse(): void {
    for (const handler of [...this.zoneHandlers]) {
      handler({ type: "zone.data.changed", zoneId: "zone", aggregatedData: { motion: true } });
    }
  }

  /** The positions a shutter was sent to: OPEN reads 100 and CLOSE reads 0. */
  ordersTo(id: string): unknown[] {
    const position = (v: unknown) => (v === "OPEN" ? 100 : v === "CLOSE" ? 0 : v);
    return this.orders.filter((o) => o.id === id).map((o) => position(o.value));
  }

  logged(text: string, level?: string): number {
    return this.logs.filter((l) => l.message.includes(text) && (!level || l.level === level))
      .length;
  }

  ctx(): RecipeContext {
    return {
      equipmentManager: {
        getById: (id) => {
          const e = this.equipments.get(id);
          return e
            ? { id, name: e.name, type: e.type, zoneId: "zone", invertDirection: e.invertDirection }
            : null;
        },
        getOrderBindingsWithDetails: (id) => this.equipments.get(id)?.orders ?? [],
        getDataBindingsWithValues: (id) => this.equipments.get(id)?.data ?? [],
      },
      zoneManager: { getById: () => ({ name: "Séjour" }) },
      zoneAggregator: {
        getByZoneId: () => ({ motion: this.motion, motionSensors: this.motionSensors }),
      },
      eventBus: {
        onType: (type: string, handler: unknown) => {
          const set = (
            type === "zone.data.changed" ? this.zoneHandlers : this.handlers
          ) as Set<unknown>;
          set.add(handler);
          return () => void set.delete(handler);
        },
      },
      helpers: { getSunlight: () => ({ isDaylight: this.daylight }) },
      state: {
        get: (k) => this.state.get(k) ?? null,
        set: (k, v) => void this.state.set(k, structuredClone(v)),
        delete: (k) => void this.state.delete(k),
      },
      log: (message, level = "info") => void this.logs.push({ message, level }),
      dispatchOrder: (id, alias, value): Promise<DispatchResult> => {
        this.orders.push({ id, alias, value, at: Date.now() });
        const answer = this.answer(id);
        if (answer === "throw") return Promise.reject(new Error("integration unavailable"));
        if (answer === "hang") return new Promise(() => {});
        if (answer === "fail") return Promise.resolve({ success: false, error: "offline" });
        if (answer === "ok") {
          const target = typeof value === "number" ? value : value === "OPEN" ? 100 : 0;
          // Core spec 154: the order is flipped, the reported position is not.
          const inverted = this.equipments.get(id)?.invertDirection;
          this.set(id, "shutter_position", inverted ? 100 - target : target);
        }
        this.emit(id, { kind: "recipe", recipeId: "sunbath-shutters" }, value);
        return Promise.resolve({ success: true });
      },
    };
  }

  /** Lets minutes go by, the devices reporting every minute. */
  async pass(minutes: number): Promise<void> {
    for (let i = 0; i < minutes; i++) {
      this.touch();
      await vi.advanceTimersByTimeAsync(MINUTE);
    }
  }
}

/** 100 % of sun is 1000 W: 400 W opens, below 150 W closes. */
export function params(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    zone: "zone",
    shutters: ["s1", "s2"],
    solarMeter: "pv",
    sunnyPower: 1000,
    outdoorSensor: "meteo",
    indoorSensor: "meteo",
    absence: "mode",
    ...extra,
  };
}
