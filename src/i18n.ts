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
    description: "The shutters to open to the sun. Use one instance per façade",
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
    name: "Power on a sunny winter day (W)",
    description:
      "What it measures at midday on a clear winter day. The thresholds are a share of it",
    type: "number",
    required: true,
    constraints: { min: 1, max: 1_000_000 },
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
    description: "The shutters do not open at or above this temperature",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.outdoorMax,
    constraints: { min: -20, max: 40 },
    group: "temperature",
  },
  {
    id: "indoorSensor",
    name: "Indoor temperature",
    description: "Optional: closes the shutters when it is warm enough inside",
    type: "equipment",
    required: false,
    constraints: { equipmentType: TEMPERATURE_TYPES, crossZone: true },
    group: "temperature",
  },
  {
    id: "indoorMax",
    name: "Indoor maximum (°C)",
    description: "The shutters close when the inside reaches this temperature",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.indoorMax,
    constraints: { min: 10, max: 35 },
    group: "temperature",
  },
  {
    id: "absence",
    name: "Nobody home",
    description: "How the recipe knows the home is empty",
    type: "select",
    required: true,
    defaultValue: DEFAULTS.absence,
    options: [
      { value: "mode", label: "When this recipe is enabled (by a mode)" },
      { value: "motion", label: "After a time without motion in the zone" },
    ],
    group: "absence",
  },
  {
    id: "absenceDelay",
    name: "Time without motion",
    description: "The home is considered empty after this time",
    type: "duration",
    required: false,
    defaultValue: DEFAULTS.absenceDelay,
    hiddenWhen: { slot: "absence", equals: "mode" },
    group: "absence",
  },
  {
    id: "openPercent",
    name: "Opening threshold (%)",
    description: "The sun is there from this share of the sunny-day power",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.openPercent,
    constraints: { min: 1, max: 100 },
    group: "advanced",
  },
  {
    id: "closePercent",
    name: "Closing threshold (%)",
    description: "The sun has gone below this share of the sunny-day power",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.closePercent,
    constraints: { min: 0, max: 99 },
    group: "advanced",
  },
  {
    id: "openDelay",
    name: "Delay before opening",
    description: "How long the sun must stay there",
    type: "duration",
    required: false,
    defaultValue: DEFAULTS.openDelay,
    group: "advanced",
  },
  {
    id: "closeDelay",
    name: "Delay before closing",
    description: "How long the sun must stay gone. A passing cloud does nothing",
    type: "duration",
    required: false,
    defaultValue: DEFAULTS.closeDelay,
    group: "advanced",
  },
  {
    id: "windowStart",
    name: "Sun on this façade from",
    description: "Optional, for a façade in the sun only part of the day",
    type: "time",
    required: false,
    group: "advanced",
  },
  {
    id: "windowEnd",
    name: "Sun on this façade until",
    description: "The shutters close at this time",
    type: "time",
    required: false,
    group: "advanced",
  },
  {
    id: "openPosition",
    name: "Open position (%)",
    description: "100 opens fully. Less needs shutters with a position order",
    type: "number",
    required: false,
    defaultValue: DEFAULTS.openPosition,
    constraints: { min: 20, max: 100 },
    group: "advanced",
  },
  {
    id: "maxCycles",
    name: "Openings a day",
    description: "The most openings in one day",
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
      description: "Les volets à ouvrir au soleil. Créez une instance par façade",
    },
    solarMeter: {
      name: "Mesure du soleil",
      description: "Le compteur de production solaire, ou un panneau",
    },
    sunnyPower: {
      name: "Puissance un jour de soleil en hiver (W)",
      description:
        "Ce qu'il mesure à midi par ciel clair en hiver. Les seuils sont une part de cette valeur",
    },
    outdoorSensor: {
      name: "Température extérieure",
      description: "Une station météo ou un capteur extérieur",
    },
    outdoorMax: {
      name: "Maximum extérieur (°C)",
      description: "Les volets ne s'ouvrent pas à partir de cette température",
    },
    indoorSensor: {
      name: "Température intérieure",
      description: "Facultatif : ferme les volets quand il fait assez chaud dedans",
    },
    indoorMax: {
      name: "Maximum intérieur (°C)",
      description: "Les volets se ferment quand l'intérieur atteint cette température",
    },
    absence: {
      name: "Maison vide",
      description: "Comment la recette sait que la maison est vide",
      options: {
        mode: "Quand cette recette est activée (par un mode)",
        motion: "Après un temps sans mouvement dans la zone",
      },
    },
    absenceDelay: {
      name: "Temps sans mouvement",
      description: "La maison est considérée comme vide après ce temps",
    },
    openPercent: {
      name: "Seuil d'ouverture (%)",
      description: "Le soleil est là à partir de cette part de la puissance d'un jour de soleil",
    },
    closePercent: {
      name: "Seuil de fermeture (%)",
      description: "Le soleil est parti sous cette part de la puissance d'un jour de soleil",
    },
    openDelay: {
      name: "Délai avant d'ouvrir",
      description: "Durée pendant laquelle le soleil doit rester là",
    },
    closeDelay: {
      name: "Délai avant de fermer",
      description:
        "Durée pendant laquelle le soleil doit rester absent. Un nuage de passage ne fait rien",
    },
    windowStart: {
      name: "Soleil sur cette façade à partir de",
      description: "Facultatif, pour une façade au soleil une partie de la journée",
    },
    windowEnd: {
      name: "Soleil sur cette façade jusqu'à",
      description: "Les volets se ferment à cette heure",
    },
    openPosition: {
      name: "Position d'ouverture (%)",
      description: "100 ouvre en grand. Moins demande des volets avec un ordre de position",
    },
    maxCycles: {
      name: "Ouvertures par jour",
      description: "Nombre maximum d'ouvertures dans une journée",
    },
  },
};
