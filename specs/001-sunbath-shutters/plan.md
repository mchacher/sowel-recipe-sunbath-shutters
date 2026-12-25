# Plan 001: Sunbath shutters

## Steps

- [x] Repository tooled like the other recipes
- [x] `config.ts`, `readings.ts`, `decide.ts` with their tests
- [x] `runner.ts` against a fake context and fake timers
- [x] Slots, French pack, manifest, README
- [x] `npm run validate`, independent review
- [ ] Release v0.1.0, installed through a personal source, checked on real shutters

## Test plan

| Module     | Scenario                                                     | Expected                             |
| ---------- | ------------------------------------------------------------ | ------------------------------------ |
| `config`   | Missing, wrong or contradictory parameters                   | Refused, message names the parameter |
| `readings` | Fresh, stale, old and missing values; outdoor against indoor | Value or unknown                     |
| `readings` | Position order, move order only, enum case                   | The right alias and value            |
| `decide`   | Each blocker alone, each closing reason alone                | That reason                          |
| `runner`   | Sun for less, then more than the delay; a dip                | One opening, at the right time       |
| `runner`   | Cloud shorter and longer than the delay                      | Nothing, then a closing              |
| `runner`   | Night, window end, warm room, silent meter                   | A closing                            |
| `runner`   | One shutter already open                                     | Never ordered                        |
| `runner`   | Order by a person, a button, a mode, another recipe, a retry | FR6                                  |
| `runner`   | Move at the wall                                             | FR6                                  |
| `runner`   | Third sunny spell of the day; the next day                   | No opening; an opening               |
| `runner`   | Absence by motion, return, night                             | FR5                                  |
| `runner`   | Failure, throw, no answer, position not reached              | Sent again, error at the fifth try   |
| `runner`   | Restart while open; disable while open                       | Closes later; forgets                |
| `runner`   | Stop during an order                                         | Nothing after the stop               |
