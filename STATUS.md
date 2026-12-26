# Status

Last updated: 2026-12-26

A short snapshot of where the project stands, so a new chat can pick up without
rereading the whole repo. Claude updates this file as part of any commit that
changes status.

## Phase

Phase 3: React screens. Kickoff, style and font done; setup in progress.

Phase 2 is done (2026-12-05): core logic in `src/core/`, 350 tests. Its kickoff
notes and step list are kept below for reference.

Phase 2: Core logic (plain JS functions with tests). Started 2026-11-15.

Phase 1 is done: requirements (`docs/requirements.md`) and data model
(`docs/data-model.md`, `docs/schema.sql`) agree, and `docs/schema-tests.sql`
passes 57 use-case checks on PostgreSQL 16 (48 at Phase 1, plus 4 for
mid-workout changes added 2026-11-21, 2 for `moved_at` added 2026-11-29 and 3
for record 017 added 2026-12-06).

Decided at kickoff:

- Tests: Node's built-in `node:test`, no dependencies (`npm test`). Revisit
  Vitest when React arrives in Phase 3. (Switched to Vitest at Phase 3 setup,
  2026-12-05: only the import line changed.)
- Node 24 (pin `engines` in package.json).
- Workflow: Claude writes each test file, opening with a short spec comment; I
  write the code until the tests pass; Claude reviews.
- Code in `src/core/`, one module per topic, tests next to it as `*.test.js`
  (colocation). Feature folders get revisited at Phase 3 kickoff.
- Function inputs use the table column names (`next_day_id`, `position`) so
  Phase 4 database rows drop in unchanged.

Order:

1. Setup (Claude): package.json, `src/core/`
2. Next-day logic (007, 010): done
3. Progression suggestion (006, 009): done
4. Confirm-screen rules (req 24–26): done
5. Workout lifecycle: start, resume, finish, discard, submit: done
6. Guards and program edits (rest of data-model.md's app list), including adding
   and removing exercises mid-workout (req 28, 29): done, plus 6d below
7. Checkpoint: review records and requirements, TypeScript question, README:
   done

## Next step

Equipment and plates, 2026-12-20: record 018 replaces the lowest weight with
equipment (barbell, plate machine, stack, dumbbells, bodyweight) and adds a
plates list, shown as plates per side on the open card. Requirements 1, 3, 7, 8,
22 and 24 updated, 30–32 added; data model, schema (a `plates` table, 67 schema
checks) and records 009 and 014 amended. Designs on the "Plate loading options"
canvas, which also settles a round of visual changes: IBM Plex Sans for
everything, set blocks that split the row, one amber corner for any set that
fell short, warmer greys, no gradients or pills.

Code for 018, 2026-12-20 (Claude wrote this round's core code at my request):
`src/core/equipment.js` (weight limits, plates per side, history shift);
`confirmScreen.js`, `tracks.js` and `guards.js` use equipment instead of the
lowest weight; the store saves equipment, refuses an equipment change once
logged and shifts history on a bar or sled change; the seed has equipment and
starting plates. Plates store functions come with the plates screen (016). 502
tests in all.

Setup PR 3: shared components (`Button`, `Stepper`, `NumberField`, `Field`,
`Screen`), each with a brief in `docs/briefs/`. Then the first screen: exercise
list and editor.

Mockup workout done 2026-12-13: the Dev menu's "Mockup workout" loads my split
plus Dead hang and Plank on Lower 1, with an open Lower 1 workout logged as in
the mockup (`mockupData` in `src/data/seed.js`). 438 tests in all.

Mockup differences settled 2026-12-13 (`docs/style.md`): this file wins on fonts
(Mona Sans for names, titles and numbers), the mockup wins on everything else.
style.md now matches the mockup, including sizes it hadn't covered, and adds a
`--scrim` variable for the sheet backdrop.

Process change 2026-12-13: screens should look basically identical to the
mockup. Each component gets a readable brief in `docs/briefs/` (tables,
checklist, the styled HTML, tests in plain words); test files just point to it.
I build the logic and copy Claude's classes; components report state with
`data-state` and `aria-expanded`; each review ends with a side-by-side mockup
comparison. CLAUDE.md and `docs/style.md` updated to match.

Setup PR 2 done 2026-12-05: record 016 (store functions per user action, rules
stay in core, all-or-nothing writes, functions land with their screens). The
fake store in `src/data/store.js` has the foundation (localStorage, 400 ms
delay, fail-next-save, reset and empty) and the exercise functions; `seed.js`
holds my split (machines' lowest weight 5 lb, dips Bodyweight, Upper 1 next). A
"Dev" menu in development builds switches the delay, fails the next save, and
resets or empties the data.

Setup PR 2 review, 2026-12-06: record 017 (changing an exercise's type). An
exercise is locked only once it has a logged set (req 3): workout rows now
follow a type change in the schema, and deleting an exercise first deletes its
set-less rows. A type change on a program clears the targets that don't fit
instead of being refused. The store also turns refused or unreadable storage
into `save_failed` or a fresh seed, and the Dev menu's fail button resets after
the failure. 432 tests in all.

Setup PR 1 done 2026-12-05: Vite, React, Vitest, React Testing Library (with
user-event), Tailwind (with the Prettier class-sorting plugin). Theme colors are
CSS variables in `src/index.css` with Tailwind's own palette removed; fonts
self-hosted in `public/fonts/`; the theme icon (`src/theme.js`, `ThemeToggle`)
works; `App.jsx` is a placeholder for checking the setup on a phone. Core tests
moved to Vitest (import line only). 385 tests in all.

Font picked 2026-12-05: Mona Sans at 112% width for headings, Inter for body,
both self-hosted (`docs/style.md`, Type). Chosen from five Google Fonts pairs on
a comparison canvas, to avoid licensing issues with commercial fonts.

Style direction done 2026-12-05: `docs/style.md` records it (monochrome, Aurora
accent used sparingly, dark first, layout C workout screen, motion rules), with
an interactive mockup on a canvas artifact. Along the way, record 009 was
amended: progression confirms move to one summary screen at Finish (req 15,
21–26 rewritten; req 22 now describes tap-to-log). Rest timer and last-workout
hints went to `docs/later.md`.

Phase 3 kickoff done 2026-12-05: record 015 sets the stack (Vite, React, Vitest,
Tailwind, `useState` navigation, async fake store with a simulated delay) and
the split of work (Claude: setup, store, tests, component briefs, styling; me:
screen components, state, handlers). CLAUDE.md updated to match.

Step 6d done 2026-12-05: `trackErrors` and `trackRow` in `src/core/tracks.js`
check and save the program editor's track fields (req 1, 7, 9, 29). A brand-new
reps track now pre-fills the exercise's lowest weight (`newTrackValues` source
4); a double track's rep target isn't limited to its range (009). 350 tests in
all.

Step 7 review done 2026-11-29: requirements 7, 9, 19 and the Set and planned
workout concepts updated to match 006, 009 and 012; records 007 and 010 got
one-line amendments; README lists tests and PostgreSQL 15+. TypeScript stays in
`docs/later.md` with no set date, now with notes from the review.

Step 6c done 2026-11-29: `src/core/tracks.js` (`newTrackValues`, pre-filling a
new track, record 014, req 8) passes 25 tests. `workout.js` gains `startScreen`
(what the main screen leads with, including no active program, 013) and fills
`moved_at` on submit (014). 307 tests in all.

Step 6b done 2026-11-28: `src/core/guards.js` (block actions while a workout is
open, logged slot on the day, lowest weight on create; records 010, 012, 013,
req 1, 18, 19) passes 55 tests; 274 in all. Typed weights use a decimal keypad
(req 1, 24), and `exerciseErrors` still rejects NaN.

Step 6a done 2026-11-28: `src/core/workoutChanges.js` (mid-workout add and
remove, record 012, req 28–29) passes 61 tests; 219 in all.

009 follow-up done 2026-12-05: `confirmScreen.js` has `summaryRows` (which
exercises the Finish summary lists, unfinished tags, which get a target) and
`changeLabels` (the "9 reps (+1)" chips) in place of `exercisesToConfirm`.
`submitWorkout` takes the summary's targets, confirms every one and moves its
track. `finishMessage` became `unfinishedNotice`. 368 tests in all.

Step 5 done 2026-11-18: `src/core/workout.js` passes 146 tests. Submit uses
`exercisesToConfirm` directly, so the confirm rule lives only in
`confirmScreen.js`.

## Where things are

- `docs/requirements.md`: what v1 must do (32 numbered requirements).
- `docs/data-model.md`: the ten tables, which rules the database enforces and
  which the app must (the app list becomes Phase 2 tests).
- `docs/schema.sql`, `docs/schema-tests.sql`: exact Postgres schema and its
  use-case tests. Needs PostgreSQL 15+. Local install: Homebrew `postgresql@16`,
  keg-only, so binaries are in `/opt/homebrew/opt/postgresql@16/bin`.
- `docs/style.md`: the visual direction for Phase 3 (colors, type, shapes,
  shared pieces, motion), plus the mockup link.
- `docs/decisions/`: records 001–018. Latest: 018, equipment replaces lowest
  weight, and the app shows plates from a per-user plates list. 017, an
  exercise's type locks only once it has a logged set; a type change clears
  unfit track targets. 016, store functions are per user action. 009 amended
  2026-12-05, confirm at Finish (one summary screen). 015, the Phase 3 stack and
  who writes what. 014, new tracks pre-fill from a moved track, then logged
  sets, then an unmoved track. 013, the active program is optional (deleting it
  leaves none active; req 11 and 18 updated). 012, program days are editable
  defaults (add and remove exercises mid-workout); 010 amended to match. 006
  amended 2026-11-17 to add single progression; 009 amended 2026-11-17 to add
  typed values and lowest weight.
- `docs/later.md`: deferred features (offline sync, tags, timed progression,
  progress charts, TypeScript, hiding exercises).
- `examples/current-program.md`: my 4-day split, used as example data only.
- The "Lift App Data Model" artifact is the interactive ERD.

## Open items

- `docs/style.md` and the Button brief still describe the old look (Mona Sans,
  Inter, Aurora gradient, pills); update both to the canvas before Button.
