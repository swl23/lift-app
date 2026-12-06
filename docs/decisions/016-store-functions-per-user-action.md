# 16. Store functions are per user action

Date: 2026-12-05

## Context

Screens read and save data through `src/data/store.js` (015). Before Phase 4
it's a fake kept in `localStorage`; in Phase 4 its insides become database
calls. Its functions are what screens depend on, so their shape has to survive
that swap. Many user actions touch several tables at once: submitting a workout
saves the workout, every confirmed target, every track and the program's next
day.

## Decision

- **One store function per user action or screen load,** not per table. Reads
  are one per screen (`loadWorkout`, `listExercises`); writes are one per action
  (`logSet`, `saveSubmission`, `deleteSlot`).
- **Rules stay in `src/core/`.** A screen calls core to work out what should
  change, then passes that result to one store write. The store saves it; it
  doesn't decide it.
- **All or nothing.** A write either saves everything it was given or nothing.
  In Phase 4 each write becomes one database transaction.
- **The store refuses what the database will refuse** (duplicate names, an
  exercise in use, a locked measurement type), with an error code the screen can
  explain. App rules that core already checks aren't repeated.
- **Rows keep the table shapes** in `docs/data-model.md`, with times as `Date`
  objects. The fake store leaves out `user_id`; it has one user.
- **Functions land with their screens.** The list agreed on 2026-12-05 is the
  plan; each function is written, with its tests, when the screen that needs it
  is built, so its shape is checked against a real screen.

## Alternatives considered

- **One function per table** (`insertRow`, `updateRow`): smaller store and
  easier to write, but a screen would make several calls for one action, and a
  failure part way through would leave the data half-saved. Phase 4 would then
  need those screens rewritten around transactions.
- **Writing every store function now:** one review instead of several, but the
  shapes would be guesses until each screen's brief exists.

## Consequences

- Screens make one `await` per action, so loading and error states are one per
  action too.
- The store grows a function for each new action. Shared helpers inside it keep
  that from repeating code.
- Phase 4 swaps each function's insides for a database call (likely one Postgres
  function per write) without touching screens.
- Dev tools live in the store too: reset to the seeded split, empty data, the
  simulated delay (400 ms by default, 0 in tests) and a switch that makes the
  next save fail. They exist only in development.
