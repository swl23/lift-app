# Status

Last updated: 2026-11-28

A short snapshot of where the project stands, so a new chat can pick up without
rereading the whole repo. Claude updates this file as part of any commit that
changes status.

## Phase

Phase 2: Core logic (plain JS functions with tests). Started 2026-11-15.

Phase 1 is done: requirements (`docs/requirements.md`) and data model
(`docs/data-model.md`, `docs/schema.sql`) agree, and `docs/schema-tests.sql`
passes 52 use-case checks on PostgreSQL 16 (48 at Phase 1, plus 4 for
mid-workout changes added 2026-11-21).

Decided at kickoff:

- Tests: Node's built-in `node:test`, no dependencies (`npm test`). Revisit
  Vitest when React arrives in Phase 3.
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
   and removing exercises mid-workout (req 28, 29)
7. Checkpoint: review records and requirements, TypeScript question, README

## Next step

Step 6c: settle and test the rest of step 6: start-with-day, leaving no program
active when the active one is deleted (013), and picking a new slot's track (req
8). Check which are already covered by earlier modules first (`workout.js`
already throws on a null `day_id` at start).

Step 6b done 2026-11-28: `src/core/guards.js` (block actions while a workout is
open, logged slot on the day, lowest weight on create; records 010, 012, 013,
req 1, 18, 19) passes 55 tests; 274 in all. Typed weights use a decimal keypad
(req 1, 24), and `exerciseErrors` still rejects NaN.

Step 6a done 2026-11-28: `src/core/workoutChanges.js` (mid-workout add and
remove, record 012, req 28–29) passes 61 tests; 219 in all.

Step 5 done 2026-11-18: `src/core/workout.js` passes 146 tests. Submit uses
`exercisesToConfirm` directly, so the confirm rule lives only in
`confirmScreen.js`.

## Where things are

- `docs/requirements.md`: what v1 must do (29 numbered requirements).
- `docs/data-model.md`: the nine tables, which rules the database enforces and
  which the app must (the app list becomes Phase 2 tests).
- `docs/schema.sql`, `docs/schema-tests.sql`: exact Postgres schema and its
  use-case tests. Needs PostgreSQL 15+. Local install: Homebrew `postgresql@16`,
  keg-only, so binaries are in `/opt/homebrew/opt/postgresql@16/bin`.
- `docs/decisions/`: records 001–013. Latest: 013, the active program is
  optional (deleting it leaves none active; req 11 and 18 updated). 012, program
  days are editable defaults (add and remove exercises mid-workout); 010 amended
  to match. 006 amended 2026-11-17 to add single progression; 009 amended
  2026-11-17 to add typed values and lowest weight.
- `docs/later.md`: deferred features (offline sync, tags, timed progression,
  progress charts, TypeScript, hiding exercises).
- `examples/current-program.md`: my 4-day split, used as example data only.
- The "Lift App Data Model" artifact is the interactive ERD.

## Open items

- None blocking.
