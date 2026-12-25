/**
 * Sowel recipe `sunbath-shutters` (« Bain de soleil »): opens the shutters of
 * an empty home while the winter sun shines (spec 001).
 */

import { parseConfig, validateParams } from "./config.js";
import { FR, SLOTS } from "./i18n.js";
import { RECIPE_ID, startRunner } from "./runner.js";
import type { RecipeDefinition } from "./sowel-types.js";

export function createRecipe(): RecipeDefinition {
  return {
    id: RECIPE_ID,
    name: "Sunbath shutters",
    description:
      "While nobody is home in winter, opens the shutters when the sun is really there and closes them when it has gone, to let free heat in",
    slots: SLOTS,
    i18n: { fr: FR },
    validate: validateParams,
    createInstance: (params, ctx) => startRunner(ctx, parseConfig(params)),
  };
}
