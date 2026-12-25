# CLAUDE.md

Guidance for Claude Code (and any AI agent) working on `sowel-recipe-sunbath-shutters`. First file to read. Same method as the Sowel core: spec with gates, feature branch, tests, agent review, PR, explicit merge approval.

## What this is

A Sowel **recipe package** (« Bain de soleil »): while nobody is home in winter, it opens the chosen shutters when the solar production shows real sun, and closes them when the sun has gone, at night, or when it is warm enough inside.

## Where to find context

| You want to know...                  | Read this                                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| How a recipe package works           | `mchacher/sowel`: `docs/technical/recipe-development.md`, `.claude/skills/sowel-recipe-dev/SKILL.md`                                |
| The recipe API (types, slots, cycle) | `mchacher/sowel`: `src/shared/types.ts` (`RecipeDefinition`, `RecipeSlotDef`), `src/recipes/engine/recipe.ts`                       |
| A mature recipe to imitate           | [`sowel-recipe-smart-socket-heating`](https://github.com/mchacher/sowel-recipe-smart-socket-heating) (repo tooling, fake ctx, i18n) |
| Every feature specified here         | [docs/specs-index.md](docs/specs-index.md), one row per spec, CI-gated                                                              |

The core repo is expected as a sibling directory (`../sowel`).

## Non-negotiable rules

- **Close only what the recipe opened**, and always close it: the ownership of a shutter survives a restart.
- **Never fight a person.** A gesture on a shutter stops the openings until the next day.
- **Bindings by category, never by vendor key.** A missing concept is a core spec, never a workaround here.
- **An unknown measure is not a good one**: no sun, no opening.
- **`dispatchOrder` fails both ways**: `{ success: false }` or a throw. Read the result, catch the throw, race it against a timeout, and check the position afterwards.
- **Never throw** from a timer or an event handler. Clear every timer and subscription in `stop()`.
- **The rules are pure** (`decide.ts`). Context calls live in `runner.ts`. Every rule has a test.
- **Recipes never import the core.** The types used are mirrored in `src/sowel-types.ts`, kept in sync by hand.
- **Nothing about a real home in this repository**: no names, no addresses, no equipment ids.
- **Orders to someone's real shutters** only with their owner's agreement.

## Tech

Node 24, TypeScript strict, ESM. `npm run build` type-checks with `tsc` and bundles `src/index.ts` into a **single** `dist/index.js` (esbuild): the core cache-busts only the entry file when it reloads an updated recipe, so a multi-file `dist/` would keep running the old version of every other file until Sowel restarts (core issue mchacher/sowel#1073). Keep it one file. Vitest with fake timers. ESLint + Prettier as in the core. `console.*` is an error: log through `ctx.log`.

```bash
npm install
npm run validate        # typecheck, typecheck:tests, lint, format:check, test, build, specs index: what CI runs
npx vitest run <file>   # one test file
```

## Git workflow

- Feature branches for anything non-trivial: `feat/`, `fix/`, `refactor/`, `docs/`. Main is protected (PR required, linear history, CI green).
- Conventional commits. Scopes: `config`, `readings`, `decide`, `runner`, `manifest`, `ci`.
- **Never merge a PR without explicit user approval** ("oui", "merge", "go").
- **Never add `Co-Authored-By: Claude` lines** in commit messages or PR bodies.
- Every new `specs/NNN-name/` folder needs `spec.md`, `architecture.md`, `plan.md` **and a row in `docs/specs-index.md`**.
- A release is a PR (version bump in `package.json` **and** `manifest.json`, changelog entry), a tag on main, then the **registry hash bump in the core** (spec 089). See the `sunbath-shutters-release` skill.

## Skills

| Skill                      | When                                                         |
| -------------------------- | ------------------------------------------------------------ |
| `sunbath-shutters-feature` | Implementing a feature: spec, branch, tests, PR.             |
| `sunbath-shutters-release` | Bumping, tagging, publishing, and bumping the registry hash. |

## Answering the user

Short and ordered. One or two lines for the what, one bullet per finding or decision. French or English, whichever the user uses.
