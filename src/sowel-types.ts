/**
 * The slice of Sowel's recipe API this recipe uses, mirrored by hand from
 * `src/shared/types.ts` and `src/recipes/engine/recipe.ts` in mchacher/sowel.
 * Recipes never import the core. Extend when a new member is needed; never
 * widen a type to make something compile.
 */

export interface RecipeSlotDef {
  id: string;
  name: string;
  description: string;
  type: "zone" | "equipment" | "number" | "duration" | "time" | "boolean" | "text" | "select";
  required: boolean;
  list?: boolean;
  defaultValue?: unknown;
  /** `select` only (core spec 126): `label` is the English fallback. */
  options?: { value: string; label: string }[];
  /** Hidden in the form when a sibling slot's value matches (core spec 126). */
  hiddenWhen?: { slot: string; equals: string | string[] };
  constraints?: {
    equipmentType?: string | string[];
    min?: number;
    max?: number;
    crossZone?: boolean;
    includeDescendants?: boolean;
  };
  group?: string;
  /** Shown in the field, after the value (core spec 254). */
  unit?: string;
  /** Under « Advanced settings », folded (core spec 254). */
  advanced?: boolean;
}

export interface RecipeSlotI18n {
  name: string;
  description: string;
  options?: Record<string, string>;
}

export interface RecipeLangPack {
  name: string;
  description: string;
  slots?: Record<string, RecipeSlotI18n>;
  groups?: Record<string, string>;
}

/** Why the core stops an instance (core v1.101.0). */
export type RecipeStopReason = "restart" | "disable" | "delete" | "shutdown";

export interface RecipeInstanceHandle {
  stop(reason?: RecipeStopReason): void;
}

export interface RecipeDefinition {
  id: string;
  name: string;
  description: string;
  slots: RecipeSlotDef[];
  i18n?: Record<string, RecipeLangPack>;
  validate(params: Record<string, unknown>, ctx: RecipeContext): void;
  createInstance(params: Record<string, unknown>, ctx: RecipeContext): RecipeInstanceHandle;
}

export interface Equipment {
  id: string;
  name: string;
  type: string;
  zoneId: string;
  /** The core flips the orders of such a shutter, never its reported position (core spec 154). */
  invertDirection?: boolean;
}

export interface OrderBindingLike {
  alias: string;
  /** The core's `OrderCategory`. */
  category?: string;
  enumValues?: string[];
}

export interface DataBindingLike {
  alias: string;
  /** The core's `DataCategory`. */
  category?: string;
  value?: unknown;
  /** ISO 8601, possibly with a space instead of the `T`. */
  lastUpdated?: string | null;
  /** True when the core considers a streaming value too old (core spec 116). */
  stale?: boolean;
}

export interface EquipmentManager {
  getById(id: string): Equipment | null;
  getOrderBindingsWithDetails(id: string): OrderBindingLike[];
  getDataBindingsWithValues(id: string): DataBindingLike[];
}

/** The core's `OrderSource`, reduced to what tells a person from an automation. */
export interface OrderSource {
  kind: string;
  recipeId?: string;
  channel?: string;
}

export interface OrderExecutedEvent {
  type: "equipment.order.executed";
  equipmentId: string;
  /** As sent: the core has already flipped it for an inverted shutter. */
  value?: unknown;
  source?: OrderSource;
}

export interface ZoneDataEvent {
  type: "zone.data.changed";
  zoneId: string;
  aggregatedData: { motion: boolean };
}

export interface DispatchResult {
  success: boolean;
  error?: string;
}

export interface RecipeContext {
  equipmentManager: EquipmentManager;
  zoneManager: { getById(id: string): { name: string } | null };
  zoneAggregator: {
    /** Includes the sub-zones. */
    getByZoneId(zoneId: string): { motion: boolean; motionSensors: number } | null;
  };
  eventBus: {
    onType(
      type: "equipment.order.executed",
      handler: (event: OrderExecutedEvent) => void,
    ): () => void;
    onType(type: "zone.data.changed", handler: (event: ZoneDataEvent) => void): () => void;
  };
  helpers: {
    getSunlight(): { isDaylight: boolean | null };
  };
  state: {
    get(key: string): unknown;
    set(key: string, value: unknown): void;
    delete(key: string): void;
  };
  log(message: string, level?: "info" | "warn" | "error"): void;
  dispatchOrder(equipmentId: string, alias: string, value: unknown): Promise<DispatchResult>;
}
