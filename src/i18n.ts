/** The recipe form: slots, groups, and the French pack. English is the slots' own text. */

import { DEFAULTS } from "./config.js";
import type { RecipeLangPack, RecipeSlotDef } from "./sowel-types.js";

const TEMPERATURE_TYPES = ["weather", "sensor", "thermostat"];

export const SLOTS: RecipeSlotDef[] = [
  {
    id: "zone",
    name: "Zone",
    description: "The zone of the shutters. Its motion sensors can tell an absence",
    type: "zone",
    required: true,
  },
  {
    id: "shutters",
    name: "Shutters",
    description: "The shutters to open to the sun",
    type: "equipment",
    required: true,
    list: true,
    constraints: { equipmentType: "shutter", includeDescendants: true },
  },
  {
    id: "solarMeter",
    name: "Sun measure",
    description: "The solar production meter, or one panel",
    type: "equipment",
    required: true,
    constraints: { equipmentType: ["energy_production_meter", "solar_panel"], crossZone: true },
    group: "sun",
  },
  {
    id: "sunnyPower",
    name: "Watts in full sun",
    description: "What it measures at midday on a clear winter day. It sets the thresholds",
    type: "number",
    required: true,
    constraints: { min: 1 },
    group: "sun",
  },
  {
    id: "outdoorSensor",
    name: "Outdoor temperature",
    description: "A weather station or an outdoor sensor",
    type: "equipment",
    required: true,
    constraints: { equipmentType: TEMPERATURE_TYPES, crossZone: true },
    group: "temperature",
  },
  {
    id: "outdoorMax",
    name: "Outdoor maximum (°C)",
    description: "No opening at or above it",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.outdoorMax,
    constraints: { min: -20, max: 40 },
    group: "temperature",
  },
  {
    id: "indoorSensor",
    name: "Indoor temperature",
    description: "Optional, to avoid overheating",
    type: "equipment",
    required: false,
    constraints: { equipmentType: TEMPERATURE_TYPES, crossZone: true },
    group: "temperature",
  },
  {
    id: "indoorMax",
    name: "Indoor maximum (°C)",
    description: "The shutters close when it is reached",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.indoorMax,
    constraints: { min: 10, max: 35 },
    group: "temperature",
  },
  {
    id: "absence",
    name: "Nobody home",
    description: "Enable the recipe with an Absence mode, or let it watch the motion sensors",
    type: "select",
    required: true,
    defaultValue: DEFAULTS.absence,
    options: [
      { value: "mode", label: "As long as the recipe is enabled" },
      { value: "motion", label: "After a time without motion" },
    ],
    group: "absence",
  },
  {
    id: "absenceDelay",
    name: "Without motion for (h)",
    description: "The home is considered empty after this time",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.absenceDelay,
    constraints: { min: 1, max: 720 },
    hiddenWhen: { slot: "absence", equals: "mode" },
    group: "absence",
  },
  {
    id: "openPercent",
    name: "Opening threshold (%)",
    description: "Share of the full sun from which it is there",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.openPercent,
    constraints: { min: 1, max: 100 },
    group: "advanced",
  },
  {
    id: "closePercent",
    name: "Closing threshold (%)",
    description: "Share of the full sun below which it has gone",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.closePercent,
    constraints: { min: 0, max: 99 },
    group: "advanced",
  },
  {
    id: "openDelay",
    name: "Open after (min)",
    description: "Time the sun must stay there",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.openDelay,
    constraints: { min: 0, max: 240 },
    group: "advanced",
  },
  {
    id: "closeDelay",
    name: "Close after (min)",
    description: "Time without sun, so that a cloud does nothing",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.closeDelay,
    constraints: { min: 0, max: 240 },
    group: "advanced",
  },
  {
    id: "windowStart",
    name: "In the sun from",
    description: "Optional, for a façade in the sun part of the day",
    type: "time",
    required: false,
    group: "advanced",
  },
  {
    id: "windowEnd",
    name: "In the sun until",
    description: "The shutters close at this time",
    type: "time",
    required: false,
    group: "advanced",
  },
  {
    id: "openPosition",
    name: "Open position (%)",
    description: "100 opens fully",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.openPosition,
    constraints: { min: 20, max: 100 },
    group: "advanced",
  },
  {
    id: "maxCycles",
    name: "Openings a day",
    description: "At most",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.maxCycles,
    constraints: { min: 1, max: 10 },
    group: "advanced",
  },
];

export const FR: RecipeLangPack = {
  name: "Bain de soleil",
  description:
    "En hiver, quand la maison est vide, ouvre les volets dès que le soleil est vraiment là et les ferme quand il part, pour profiter de sa chaleur",
  groups: {
    sun: "Soleil",
    temperature: "Températures",
    absence: "Absence",
    advanced: "Réglages avancés",
  },
  slots: {
    zone: {
      name: "Zone",
      description: "La zone des volets. Ses détecteurs de mouvement peuvent indiquer une absence",
    },
    shutters: {
      name: "Volets",
      description: "Les volets à ouvrir au soleil",
    },
    solarMeter: {
      name: "Mesure du soleil",
      description: "Le compteur de production solaire, ou un panneau",
    },
    sunnyPower: {
      name: "Watts par grand soleil",
      description: "Ce qu'il mesure à midi par ciel clair en hiver. Les seuils en dépendent",
    },
    outdoorSensor: {
      name: "Température extérieure",
      description: "Une station météo ou un capteur extérieur",
    },
    outdoorMax: {
      name: "Maximum extérieur (°C)",
      description: "Pas d'ouverture à partir de là",
    },
    indoorSensor: {
      name: "Température intérieure",
      description: "Facultatif, pour éviter la surchauffe",
    },
    indoorMax: {
      name: "Maximum intérieur (°C)",
      description: "Les volets se ferment quand elle est atteinte",
    },
    absence: {
      name: "Maison vide",
      description:
        "Activez la recette avec un mode Absence, ou laissez-la suivre les détecteurs de mouvement",
      options: {
        mode: "Tant que la recette est activée",
        motion: "Après un temps sans mouvement",
      },
    },
    absenceDelay: {
      name: "Sans mouvement depuis (h)",
      description: "La maison est considérée comme vide après ce temps",
    },
    openPercent: {
      name: "Seuil d'ouverture (%)",
      description: "Part du grand soleil à partir de laquelle il est là",
    },
    closePercent: {
      name: "Seuil de fermeture (%)",
      description: "Part du grand soleil sous laquelle il est parti",
    },
    openDelay: {
      name: "Ouvrir après (min)",
      description: "Temps pendant lequel le soleil doit rester là",
    },
    closeDelay: {
      name: "Fermer après (min)",
      description: "Temps sans soleil, pour ignorer un nuage de passage",
    },
    windowStart: {
      name: "Au soleil à partir de",
      description: "Facultatif, si la façade n'a le soleil qu'une partie du jour",
    },
    windowEnd: {
      name: "Au soleil jusqu'à",
      description: "Les volets se ferment à cette heure",
    },
    openPosition: {
      name: "Position d'ouverture (%)",
      description: "100 ouvre en grand",
    },
    maxCycles: {
      name: "Ouvertures par jour",
      description: "Au maximum",
    },
  },
};
