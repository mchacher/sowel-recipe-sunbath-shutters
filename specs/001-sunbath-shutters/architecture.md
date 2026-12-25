# Architecture 001: Sunbath shutters

## Decisions

| Decision                                                  | Reason                                                                              |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Read bindings every 30 s instead of following data events | A silent meter sends no event; polling sees its age, and has no missed-edge case    |
| Percentages of a typed sunny-day power                    | The same thresholds fit any installation, and a light sensor later                  |
| Ownership of shutters, persisted                          | Closing only what was opened needs memory across restarts                           |
| A gesture blocks openings, not closings                   | Suspending everything would leave the other shutters open at night in an empty home |
| Decision in a pure module                                 | Every rule is tested without a context or a timer                                   |
| `stop(reason)` decides what is forgotten                  | Exists since core v1.101.0                                                          |
| Slots declare `unit` and `advanced`                       | Exists since core v1.107.0 (core spec 254), hence `sowelVersion`                    |
| One bundled `dist/index.js`                               | The core reloads only the entry file of an updated recipe (core issue #1073)        |

## Modules

| File                 | Role                                                             |
| -------------------- | ---------------------------------------------------------------- |
| `src/config.ts`      | Reads and checks the parameters                                  |
| `src/readings.ts`    | Bindings to values: power, temperatures, position, order to send |
| `src/decide.ts`      | Pure rules: sun timers, what blocks an opening, why to close     |
| `src/runner.ts`      | Tick, ownership, orders and checks, gestures, state, log         |
| `src/i18n.ts`        | Slots and the French pack                                        |
| `src/index.ts`       | `createRecipe()`                                                 |
| `src/sowel-types.ts` | The part of the recipe API used, mirrored by hand                |

## Core APIs used

`equipmentManager.getById`, `getDataBindingsWithValues` (`value`, `lastUpdated`, `stale`), `getOrderBindingsWithDetails`; `zoneAggregator.getByZoneId` (`motion`, `motionSensors`); `helpers.getSunlight` (`isDaylight`); `eventBus.onType` on `equipment.order.executed` (`source`) and `zone.data.changed` (`motion`); `dispatchOrder`; `state`; `log`.

## Persisted state

| Key          | Content                                                   |
| ------------ | --------------------------------------------------------- |
| `opened`     | Ids of the shutters opened and not closed                 |
| `closing`    | Ids whose closing is not confirmed                        |
| `cycles`     | `{ day, count }`                                          |
| `gestureDay` | Local day of a person's last gesture                      |
| `yielded`    | `{ day, ids }`, shutters taken over by another automation |
| `lastMotion` | Time of the last motion seen (`motion`)                   |
| `overheated` | Closed on a warm room, not yet 1 °C below                 |
