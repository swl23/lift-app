# 13. The active program is optional

Date: 2026-11-28\

## Context

Req 11 said exactly one program is always active. That can't hold when the
active program is deleted, or when the last program is. Something has to happen
to the app's starting point in both cases.

## Decision

- Zero or one program is active. Deleting the active program leaves none active,
  and the app asks the user to pick the next one.
- With no programs left, the app opens to an empty state that offers to create a
  program or start a freeform workout.
- Deleting a program counts as editing it, so while a workout is open, req 18
  applies. Req 18 now covers the active program and the program the open
  workout's day comes from. Other programs and exercises can be edited freely
  mid-workout.

## Alternatives considered

- **Pick the most recently run program automatically:** saves a tap, but the app
  could open to a program the user didn't expect.
- **Block deleting the last program:** keeps "exactly one" true, but forces the
  user to create a throwaway program first.
- **Block every program edit while a workout is open:** simpler guard, but stops
  harmless edits, like planning next month's program between sets.

## Consequences

- Every screen that reads the active program must handle having none. The schema
  already allows it (`is_active` has a partial unique index), and
  `submitWorkout` already takes `program: null`.
- The req 18 guard needs the open workout's program, found through its day.
