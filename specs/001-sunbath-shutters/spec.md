# Spec 001: Sunbath shutters, free solar heat in an empty home

- **Status**: In progress (AC14, real shutters, pending)
- **Date**: 2026-12-25
- **French name**: Bain de soleil
- **Related**: core spec 008 (shutter equipments), spec 154 (inverted shutters), spec 141 (order follow-up), `freecooling` (closes shutters before sunrise)

## Context

In winter, a window in the sun heats a room, and a closed shutter stops that heat. When nobody is home the shutters often stay closed all day, so a sunny day is wasted; left open, they lose heat at night and on grey days.

A solar installation already measures the sun on the spot: it sees the clouds and the hills that a sunrise time ignores. No existing recipe uses it to move shutters.

Data from the first installation (20 days of December, about 2.6 kW at best):

- Sunny and grey days are far apart: 2.2 to 2.6 kW against less than 1 kW most of the time.
- On two comparable sunny days, from 11:00 to 15:00, one room went from 20.2 to 23.4 °C with its shutter open and from 18.3 to 18.5 °C with it closed. The heat pump ran a little on the first day, so this is an order of magnitude.
- Over 7 days, one threshold at 800 W gives about thirty openings. Two thresholds with delays give one opening a day, on 4 days.

- Over two months the heat pump used about 17 kWh on a day averaging 6 to 8 °C, 11 kWh at 8 to 10 °C, 6 kWh at 10 to 12 °C. Every day of full sun since late November was between 2 and 7.5 °C when the sun arrived. Hence 10 °C by default for `outdoorMax` (15 °C in v0.1.0).

## Goals

1. Open the chosen shutters when the sun is really there, close them when it has gone.
2. Work on any home: any size of installation, any façade, any climate, without a date or a region.
3. Act only in winter conditions (outdoor temperature) and never overheat the home.
4. Act only when nobody is home.
5. Never fight a person, never leave open at night a shutter the recipe opened.

## Non-goals

- **Summer**: closing shutters against the sun is the opposite logic, for another recipe.
- **A light sensor as the source**: the thresholds are percentages so it can come later; version 1 reads a power.
- **Learning the sunny-day power from the history**: typed by the user in version 1.
- **An absence state in the core**: a Sowel mode does it, by enabling and disabling the instance.
- **A Dashboard tile.**

## Functional requirements

### FR1: Parameters

| Slot              | Type                                    | Default | Meaning                                                             |
| ----------------- | --------------------------------------- | ------- | ------------------------------------------------------------------- |
| `zone`            | zone                                    |         | Zone of the shutters; its motion sensors tell an absence (FR5)      |
| `shutters`        | shutters, list                          |         | In the zone or below it                                             |
| `solarMeter`      | production meter or solar panel         |         | Measures the sun, by its `power` data                               |
| `sunnyPower`      | number, W                               |         | Its power at midday on a clear winter day; 100 % for the thresholds |
| `outdoorSensor`   | weather station, sensor or thermostat   |         | Its `temperature_outdoor` data (`temperature` accepted on a sensor) |
| `outdoorMax`      | number, °C                              | 10      | No opening at or above it: this is what "winter" means              |
| `indoorSensor`    | sensor, thermostat or weather, optional |         | Its `temperature` data                                              |
| `indoorMax`       | number, °C                              | 24      | No opening at or above it, and closing when reached                 |
| `absence`         | select                                  | `mode`  | `mode`: whenever the instance is enabled; `motion`: no motion (FR5) |
| `absenceDelay`    | number, h                               | 12      | Time without motion, for `motion`                                   |
| `openPercent`     | number, %                               | 40      | Sun there at or above it                                            |
| `closePercent`    | number, %                               | 15      | Sun gone below it                                                   |
| `openDelay`       | number, min                             | 10      | How long the sun must stay there                                    |
| `closeDelay`      | number, min                             | 30      | How long the sun must stay gone                                     |
| `windowStart/End` | time, optional                          |         | When this façade can get the sun                                    |
| `openPosition`    | number, %                               | 100     | 20 to 100                                                           |
| `maxCycles`       | number                                  | 2       | Openings a day, at most                                             |

The three delays are numbers in the unit of their label, because Sowel 1.106 shows a grouped `duration` slot as raw text (`10m`). The durations stored before v0.1.2 (`10m`, `1h`) are still read.

An instance is refused, with a clear message in English, when a required slot is missing, an equipment does not exist or has no usable data or order, `closePercent` is not below `openPercent`, only one end of the window is set, the window does not end after it starts, or `openPosition` is below 100 on a shutter without a position order.

### FR2: Opening

The recipe evaluates every 30 seconds. It opens when the sun has stayed at or above `openPercent` for `openDelay` **and** nothing blocks:

- it is daytime, as Sowel's sunlight times say, and inside the window when there is one;
- the home is empty (FR5), and nobody has moved a shutter today (FR6);
- the outdoor temperature is known and below `outdoorMax`;
- the indoor temperature is below `indoorMax`, or not measured;
- fewer than `maxCycles` openings today.

Only the listed shutters that are **closed** (position 10 % or less, or no position reported) are opened, and these are the ones the recipe owns until it closes them. A shutter already open belongs to whoever opened it. When none is closed, nothing happens and no opening is counted.

### FR3: Closing

The recipe closes the shutters it owns, and only those, when one of these is true:

- **night**: Sowel's sunlight times say it is night;
- **end of the window**;
- **too warm**: the indoor temperature reaches `indoorMax`. No new opening until it is 1 °C below;
- **sun gone**: below `closePercent` for `closeDelay`. An unknown measure counts as no sun.

### FR4: Unknown and old readings

A power is unknown when it is missing, marked stale by the core, or older than 20 minutes. A temperature is unknown under the same rules with 2 hours. An unknown outdoor temperature prevents opening. An unknown indoor temperature does not block and is logged once.

### FR5: Absence

- `mode`: the recipe works whenever its instance is enabled. A Sowel mode enables and disables it.
- `motion`: the home is empty when the zone and its sub-zones have seen no motion for `absenceDelay`. A motion shorter than an evaluation counts too. The count starts when the instance is first enabled and survives a restart. A zone without a motion sensor is never empty, and the log says so once.

When somebody comes back while the shutters are open, the recipe opens nothing more and ignores clouds, the window and the indoor temperature: it only closes, at night, what it opened. Without sunlight times, the sun being gone closes too, since night would never be known.

### FR6: A person's gesture

A person's order on one of the shutters (app, button, shared access, external call) or a move at the wall of a shutter the recipe opened (the position leaves its settled value by more than 15 points with no recent order) has two effects: that shutter no longer belongs to the recipe, and the recipe opens nothing more until midnight. The other shutters it opened still close as in FR3.

An order that asks for the open position of a shutter the recipe opened is not a gesture: it agrees with the recipe, which still closes it.

An order from a mode or another recipe only takes that shutter away from the recipe, until the next day. The core's delivery retries are not a gesture.

### FR7: Orders

- Fully open and fully closed use the move order (`shutter_move`, OPEN / CLOSE) when it declares those words. A partial opening, or a shutter without them, uses the position order (`set_shutter_position`, or alias `position`). On Schneider S520567 modules, "position 100" raises the shutter, which then comes down by itself while the module reports 100 (measured on 2026-12-25 with a light sensor).
- `dispatchOrder` fails by result or by throwing; both count as a failure, and no answer within 20 seconds too.
- The reported position is read at every evaluation, within 10 points of the target. When it is not reached after 2 minutes the order is sent again: 5 tries, then every 15 minutes, then every hour from the twelfth. An opening stops at 12 tries. **A closing is never given up**, and does not hold the other shutters once past its fifth try. A shutter that did not close is logged as an error at the fifth try. A shutter that did not open stays owned, so it is still closed later.
- The core flips the orders of an inverted shutter but not its reported position (core spec 154): the recipe reads that position the other way round.
- A close is always sent at least once, whatever the position reads.

### FR8: Restart and disable

- **Restart, package update, unchanged equipments**: the owned shutters, the closings under way, the count of the day and the gesture of the day are kept. If a sensor was deleted meanwhile, the instance still starts when it has shutters to close.
- **Disable, delete, shutters or sensors changed**: the shutters stay as they are and the recipe forgets them. Disabling and enabling again clears the gesture of the day; the count of the day is kept.

### FR9: Log

One line per opening and per closing, with the reason. Up to three shutters are named, with their room when two share a name; beyond that they are counted. When the sun is there but something blocks, one line per reason and per day. Never one line per evaluation.

### FR10: Status line

`state.summary` holds a short French phrase that Sowel shows under the recipe's name: open since when, closing under way, waiting for the sun, or what prevents an opening. It is written only when it changes and cleared when the instance is disabled.

## Acceptance criteria

- [x] AC1: Opens after `openDelay` of sun, not before, and a dip in between restarts the delay
- [x] AC2: Closes after `closeDelay` without sun; a shorter cloud does nothing
- [x] AC3: Does not open at or above `outdoorMax`, nor with an unknown outdoor temperature
- [x] AC4: Closes at `indoorMax`, and opens again only 1 °C below
- [x] AC5: Closes at night and at the end of the window
- [x] AC6: Closes when the solar measure stops
- [x] AC7: Leaves alone a shutter that was already open
- [x] AC8: A person's order or a wall move stops openings until midnight; the other shutters still close
- [x] AC9: No more than `maxCycles` openings a day
- [x] AC10: `motion`: opens only after `absenceDelay`; after a return, closes only at night
- [x] AC11: An unanswered or failed order is sent again; a shutter that does not close is an error in the log
- [x] AC12: After a restart the recipe still closes what it had opened
- [x] AC13: Bad parameters are refused with a clear message
- [x] AC15: The status line says what the recipe does or waits for
- [x] AC16: The form reads well on a phone (390 px) and on a computer
- [ ] AC14: Checked on real shutters (first installation)

## Edge cases

- **Leaving with the shutters open**: they are not closed, so the recipe does not take them, and does not close them at night. The mode that starts the absence can close them.
- **Snow on the panels**: little power, shutters closed.
- **No home coordinates**: no sunlight times; the sun gone closes instead of the night.
- **A shutter reporting 5 to 8 % when closed**: seen on real shutters, hence the 10 points.
- **Security**: an open ground-floor shutter shows a way in. The user chooses the shutters; the README says so.

## Docs delta

| Page                                       | Change                                                      |
| ------------------------------------------ | ----------------------------------------------------------- |
| `README.md` (this repo)                    | What it does, parameters, use with an absence mode, façades |
| `mchacher/sowel` registry and recipe pages | With the registry entry, a later pull request               |
