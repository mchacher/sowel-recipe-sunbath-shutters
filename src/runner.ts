/** The running instance: tick, ownership of the shutters, orders, gestures, log (spec 001). */

import type { Config } from "./config.js";
import {
  closeReason,
  nextSunTimers,
  openBlocker,
  OVERHEAT_MARGIN,
  sunIsThere,
  type Blocker,
  type CloseReason,
  type Situation,
  type SunTimers,
} from "./decide.js";
import {
  freshNumber,
  indoorBinding,
  orderFor,
  orderTarget,
  outdoorBinding,
  POSITION_TOLERANCE,
  powerBinding,
  readPosition,
  SUN_MAX_AGE,
  TEMPERATURE_MAX_AGE,
} from "./readings.js";
import type {
  DispatchResult,
  OrderExecutedEvent,
  RecipeContext,
  RecipeInstanceHandle,
  RecipeStopReason,
  ZoneDataEvent,
} from "./sowel-types.js";

export const RECIPE_ID = "sunbath-shutters";
export const TICK = 30_000;
const DISPATCH_TIMEOUT = 20_000;
const CHECK_AFTER = 120_000;
const RETRY_AFTER_FAILURE = 60_000;
const SLOW_RETRY = 900_000;
const FAST_TRIES = 5;
const HOURLY_RETRY = 3_600_000;
const MAX_TRIES = 12;
/** A position leaving its settled value by more than this was moved by someone. */
const WALL_MOVE = 15;
/** After any order, a changing position is that order's travel. */
const TRAVEL = 180_000;
/** The core's own redelivery of an order (order-confirmation-tracker). */
const DELIVERY_RETRY = "delivery-retry";

interface Job {
  target: number;
  tries: number;
  /** An order went through: from there the position can be trusted. */
  sent: boolean;
  nextAt: number;
}

const CLOSE_TEXT: Record<CloseReason, string> = {
  night: "la nuit tombe",
  window: "fin de la plage de soleil",
  overheat: "il fait assez chaud dedans",
  "no-sun": "le soleil est parti",
  "no-measure": "la mesure du soleil ne répond plus",
};

function newJob(target: number): Job {
  return { target, tries: 0, sent: false, nextAt: 0 };
}

function dayOf(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function timeOf(now: number): string {
  const d = new Date(now);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Why nothing opens, for the line under the recipe's name. */
const WAITING: Record<Blocker, string> = {
  night: "en attente du soleil",
  window: "en attente du soleil",
  present: "en pause, il y a quelqu'un",
  gesture: "en pause jusqu'à demain",
  cycles: "fini pour aujourd'hui",
  "outdoor-unknown": "température extérieure inconnue",
  "outdoor-warm": "trop doux dehors",
  "indoor-warm": "assez chaud dedans",
};

/** A log line stays readable up to this many names. */
const NAMES_IN_LOG = 3;

function degrees(value: number | null): string {
  return value === null ? "?" : `${value.toFixed(1).replace(".", ",")} °C`;
}

function idList(value: unknown, known: readonly string[]): string[] {
  return Array.isArray(value) ? value.map(String).filter((id) => known.includes(id)) : [];
}

export function startRunner(ctx: RecipeContext, config: Config): RecipeInstanceHandle {
  const { equipmentManager, state } = ctx;
  let stopped = false;
  let busy = false;
  let timers: SunTimers = { thereSince: null, goneSince: null };

  const opened = new Set(idList(state.get("opened"), config.shutterIds));
  const closing = new Set(idList(state.get("closing"), config.shutterIds));
  const jobs = new Map<string, Job>();
  /** Shutters seen at their open position: from there, a move is a gesture. */
  const settled = new Set<string>();
  const lastOrderAt = new Map<string, number>();
  const said = new Set<string>();
  let saidDay = "";

  for (const id of closing) jobs.set(id, newJob(0));
  if (config.absence === "motion" && typeof state.get("lastMotion") !== "number") {
    state.set("lastMotion", Date.now());
  }

  function save(): void {
    state.set("opened", [...opened]);
    state.set("closing", [...closing]);
  }

  /** One line per key and per day. */
  function sayOnce(key: string, message: string, level: "info" | "warn" = "info"): void {
    if (said.has(key)) return;
    said.add(key);
    ctx.log(message, level);
  }

  /** The name, with the room when another shutter of the instance has the same. */
  function nameOf(id: string): string {
    const equipment = equipmentManager.getById(id);
    if (!equipment) return id;
    const shared = config.shutterIds.some(
      (other) => other !== id && equipmentManager.getById(other)?.name === equipment.name,
    );
    const room = shared ? ctx.zoneManager.getById(equipment.zoneId)?.name : undefined;
    return room ? `${equipment.name} ${room}` : equipment.name;
  }

  function listOf(ids: Iterable<string>): string {
    const all = [...ids];
    return all.length > NAMES_IN_LOG ? `${all.length} volets` : all.map(nameOf).join(", ");
  }

  /** The line under the recipe's name in Sowel. Written only when it changes. */
  function publishSummary(s: Situation): void {
    let summary: string;
    if (closing.size > 0) summary = "fermeture en cours";
    else if (opened.size > 0) {
      const at = state.get("openedAt");
      summary = typeof at === "number" ? `ouverts depuis ${timeOf(at)}` : "ouverts";
    } else {
      const blocker = openBlocker(s, config);
      // Those two hold for the day; the others matter only once the sun is there.
      const allDay = blocker === "gesture" || blocker === "cycles";
      if (blocker && (allDay || sunIsThere(s, config))) summary = WAITING[blocker];
      else summary = sunIsThere(s, config) ? "aucun volet à ouvrir" : "en attente du soleil";
    }
    if (state.get("summary") !== summary) state.set("summary", summary);
  }

  function positionOf(id: string): number | null {
    return readPosition(
      equipmentManager.getDataBindingsWithValues(id),
      equipmentManager.getById(id)?.invertDirection === true,
    );
  }

  function cyclesOn(day: string): number {
    const stored = state.get("cycles") as { day?: string; count?: number } | null | undefined;
    return stored?.day === day ? Number(stored.count) || 0 : 0;
  }

  function isAbsent(now: number): boolean {
    if (config.absence === "mode") return true;
    const zone = ctx.zoneAggregator.getByZoneId(config.zoneId);
    if (!zone || zone.motionSensors === 0) {
      sayOnce("no-sensor", "Aucun détecteur de mouvement dans la zone : absence inconnue", "warn");
      return false;
    }
    if (zone.motion) {
      state.set("lastMotion", now);
      return false;
    }
    return now - Number(state.get("lastMotion")) >= config.absenceDelay;
  }

  function read(now: number): Situation {
    const day = dayOf(now);
    const power = freshNumber(
      powerBinding(equipmentManager.getDataBindingsWithValues(config.solarMeterId)),
      now,
      SUN_MAX_AGE,
    );
    const sunPercent = power === null ? null : (Math.abs(power) / config.sunnyPower) * 100;
    timers = nextSunTimers(timers, sunPercent, now, config);

    const outdoorType = equipmentManager.getById(config.outdoorSensorId)?.type ?? "";
    const outdoor = freshNumber(
      outdoorBinding(
        equipmentManager.getDataBindingsWithValues(config.outdoorSensorId),
        outdoorType,
      ),
      now,
      TEMPERATURE_MAX_AGE,
    );
    let indoor: number | null = null;
    if (config.indoorSensorId) {
      indoor = freshNumber(
        indoorBinding(equipmentManager.getDataBindingsWithValues(config.indoorSensorId)),
        now,
        TEMPERATURE_MAX_AGE,
      );
      if (indoor === null) {
        sayOnce(
          "no-indoor",
          "Température intérieure inconnue : la limite n'est pas suivie",
          "warn",
        );
      }
    }
    let overheated = state.get("overheated") === true;
    if (overheated && indoor !== null && indoor < config.indoorMax - OVERHEAT_MARGIN) {
      overheated = false;
      state.set("overheated", false);
    }

    const local = new Date(now);
    const minutes = local.getHours() * 60 + local.getMinutes();
    return {
      now,
      timers,
      sunPercent,
      outdoor,
      indoor,
      daylight: ctx.helpers.getSunlight().isDaylight,
      inWindow:
        config.window === null || (minutes >= config.window.start && minutes < config.window.end),
      absent: isAbsent(now),
      gestureToday: state.get("gestureDay") === day,
      cyclesToday: cyclesOn(day),
      overheated,
    };
  }

  /** Shutters another automation took over today: left to it until tomorrow. */
  function yieldedOn(day: string): string[] {
    const stored = state.get("yielded") as { day?: string; ids?: string[] } | null | undefined;
    return stored?.day === day ? (stored.ids ?? []) : [];
  }

  function release(id: string): void {
    opened.delete(id);
    closing.delete(id);
    jobs.delete(id);
    settled.delete(id);
    save();
  }

  function onGesture(id: string, how: string): void {
    const day = dayOf(Date.now());
    if (state.get("gestureDay") !== day) {
      state.set("gestureDay", day);
      ctx.log(`${nameOf(id)} ${how} : plus d'ouverture jusqu'à demain`);
    }
    release(id);
  }

  function onOrder(event: OrderExecutedEvent): void {
    const id = event.equipmentId;
    if (stopped || !config.shutterIds.includes(id)) return;
    lastOrderAt.set(id, Date.now());
    const source = event.source;
    if (source?.kind === "recipe" && source.recipeId === RECIPE_ID) return;
    if (source?.kind === "external" && source.channel === DELIVERY_RETRY) return;
    // Opening again what the recipe opened agrees with it: it still closes it at night.
    const target = orderTarget(event.value, equipmentManager.getById(id)?.invertDirection);
    if (opened.has(id) && target !== null) {
      if (Math.abs(target - config.openPosition) <= POSITION_TOLERANCE) return;
    }
    if (source?.kind === "recipe" || source?.kind === "mode") {
      if (opened.has(id) || closing.has(id)) {
        ctx.log(`${nameOf(id)} repris par une autre automatisation : laissé jusqu'à demain`);
        const day = dayOf(Date.now());
        state.set("yielded", { day, ids: [...yieldedOn(day), id] });
        release(id);
      }
      return;
    }
    onGesture(id, "commandé par quelqu'un");
  }

  /** A short pulse between two ticks counts too. */
  function onZone(event: ZoneDataEvent): void {
    if (stopped || event.zoneId !== config.zoneId || !event.aggregatedData.motion) return;
    const now = Date.now();
    if (now - Number(state.get("lastMotion")) >= TICK) state.set("lastMotion", now);
  }

  function watchWall(now: number): void {
    for (const id of [...opened]) {
      if (jobs.has(id)) continue;
      const position = positionOf(id);
      if (position === null) continue;
      const gap = Math.abs(position - config.openPosition);
      if (gap <= POSITION_TOLERANCE) settled.add(id);
      else if (
        gap > WALL_MOVE &&
        settled.has(id) &&
        now - (lastOrderAt.get(id) ?? -Infinity) > TRAVEL
      ) {
        onGesture(id, "déplacé à la main");
      }
    }
  }

  function open(s: Situation): void {
    const yielded = yieldedOn(dayOf(s.now));
    const targets = config.shutterIds.filter((id) => {
      if (!equipmentManager.getById(id) || closing.has(id) || yielded.includes(id)) return false;
      const position = positionOf(id);
      return position === null || position <= POSITION_TOLERANCE;
    });
    if (targets.length === 0) {
      sayOnce("none-closed", "Le soleil est là, mais aucun volet n'est à ouvrir");
      return;
    }
    for (const id of targets) {
      opened.add(id);
      settled.delete(id);
      jobs.set(id, newJob(config.openPosition));
    }
    state.set("cycles", { day: dayOf(s.now), count: s.cyclesToday + 1 });
    state.set("openedAt", s.now);
    save();
    ctx.log(
      `Ouverture : soleil à ${Math.round(s.sunPercent ?? 0)} %, ${degrees(s.outdoor)} dehors` +
        (s.indoor === null ? "" : `, ${degrees(s.indoor)} dedans`) +
        ` (${listOf(targets)})`,
    );
  }

  function close(reason: CloseReason): void {
    const names = listOf(opened);
    for (const id of opened) {
      closing.add(id);
      jobs.set(id, newJob(0));
    }
    opened.clear();
    settled.clear();
    if (reason === "overheat") state.set("overheated", true);
    save();
    ctx.log(`Fermeture : ${CLOSE_TEXT[reason]} (${names})`);
  }

  function blockerText(blocker: Blocker, s: Situation): string | null {
    switch (blocker) {
      case "present":
        return "il y a eu du mouvement récemment";
      case "gesture":
        return "un volet a été commandé aujourd'hui";
      case "cycles":
        return `déjà ${s.cyclesToday} ouverture(s) aujourd'hui`;
      case "outdoor-unknown":
        return "température extérieure inconnue";
      case "outdoor-warm":
        return `${degrees(s.outdoor)} dehors`;
      case "indoor-warm":
        return `${degrees(s.indoor)} dedans`;
      default:
        return null; // Night and window: nothing worth a line.
    }
  }

  async function send(id: string, target: number): Promise<DispatchResult> {
    const order = orderFor(equipmentManager.getOrderBindingsWithDetails(id), target);
    if (!order) return { success: false, error: "aucun ordre pour le déplacer" };
    lastOrderAt.set(id, Date.now());
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        ctx.dispatchOrder(id, order.alias, order.value),
        new Promise<DispatchResult>((resolve) => {
          timeout = setTimeout(
            () => resolve({ success: false, error: "pas de réponse" }),
            DISPATCH_TIMEOUT,
          );
        }),
      ]);
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    } finally {
      clearTimeout(timeout);
    }
  }

  function finish(id: string, job: Job): void {
    jobs.delete(id);
    if (job.target === 0) {
      closing.delete(id);
      save();
    }
  }

  /** A closing under way; one shutter that refuses to close does not hold the others. */
  function closingNow(): boolean {
    return [...closing].some((id) => (jobs.get(id)?.tries ?? 0) < FAST_TRIES);
  }

  async function drive(): Promise<void> {
    for (const [id, job] of [...jobs]) {
      if (stopped) return;
      // A gesture may have dropped or replaced the job during an earlier order.
      if (jobs.get(id) !== job) continue;
      if (!equipmentManager.getById(id)) {
        release(id);
        continue;
      }
      const position = positionOf(id);
      // Read at every tick, so that a later move by hand is not taken for a failure.
      if (job.sent && position !== null && Math.abs(position - job.target) <= POSITION_TOLERANCE) {
        finish(id, job);
        continue;
      }
      if (Date.now() < job.nextAt) continue;
      // An opening is given up; a closing never is.
      if (job.tries >= MAX_TRIES && job.target !== 0) {
        finish(id, job);
        continue;
      }
      job.tries++;
      const result = await send(id, job.target);
      if (stopped) return;
      if (jobs.get(id) !== job) continue;
      if (result.success) job.sent = true;
      if (result.success && position === null) {
        finish(id, job); // No position to check.
        continue;
      }
      let wait = result.success ? CHECK_AFTER : RETRY_AFTER_FAILURE;
      if (job.tries >= MAX_TRIES) wait = HOURLY_RETRY;
      else if (job.tries >= FAST_TRIES) wait = SLOW_RETRY;
      job.nextAt = Date.now() + wait;
      if (job.tries === FAST_TRIES) {
        const verb = job.target === 0 ? "fermé" : "ouvert";
        const cause = result.success ? `position ${position ?? "?"} %` : result.error;
        ctx.log(
          `${nameOf(id)} n'est toujours pas ${verb} après ${FAST_TRIES} essais (${cause})`,
          job.target === 0 ? "error" : "warn",
        );
      }
    }
  }

  async function tick(): Promise<void> {
    if (stopped || busy) return;
    busy = true;
    try {
      const now = Date.now();
      const day = dayOf(now);
      if (day !== saidDay) {
        saidDay = day;
        said.clear();
      }
      watchWall(now);
      const s = read(now);
      if (opened.size > 0) {
        const reason = closeReason(s, config);
        if (reason) close(reason);
      } else if (!closingNow() && sunIsThere(s, config)) {
        const blocker = openBlocker(s, config);
        if (blocker === null) open(s);
        else {
          const why = blockerText(blocker, s);
          if (why) sayOnce(blocker, `Le soleil est là, volets laissés fermés : ${why}`);
        }
      }
      publishSummary(s);
      await drive();
    } catch (err) {
      if (!stopped) {
        const message = err instanceof Error ? err.message : String(err);
        sayOnce(`error:${message}`, `Évaluation impossible : ${message}`, "warn");
      }
    } finally {
      busy = false;
    }
  }

  const unsubscribe = [
    ctx.eventBus.onType("equipment.order.executed", onOrder),
    ...(config.absence === "motion" ? [ctx.eventBus.onType("zone.data.changed", onZone)] : []),
  ];
  const interval = setInterval(() => void tick(), TICK);
  ctx.log(
    opened.size + closing.size > 0
      ? `Recette démarrée, ${opened.size + closing.size} volet(s) à refermer`
      : "Recette démarrée",
  );
  void tick();

  return {
    stop(reason?: RecipeStopReason) {
      if (stopped) return;
      stopped = true;
      clearInterval(interval);
      for (const off of unsubscribe) off();
      if (reason !== "disable" && reason !== "delete") return;
      if (opened.size > 0) {
        ctx.log(`Recette arrêtée, volets laissés ouverts (${listOf(opened)})`);
      }
      for (const key of [
        "opened",
        "closing",
        "gestureDay",
        "yielded",
        "lastMotion",
        "overheated",
        "openedAt",
        "summary",
      ]) {
        state.delete(key);
      }
    },
  };
}
