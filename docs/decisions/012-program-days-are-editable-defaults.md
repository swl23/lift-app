# 12. Program days are editable defaults

Date: 2026-11-21\

## Context

The app tracks progress, but it should also feel flexible to use. Mid-workout, I
might find someone on the machine I need, or decide an exercise doesn't belong
in my program anymore. Until now a program workout logged only the day's slots,
going off-plan meant a freeform workout, and req 18 blocked every program edit
while a workout was open.

## Decision

- A program day is a default list of exercises. Mid-workout, the user can change
  that list for today only, or for the program from then on (req 28, 29).
- **Remove from today** deletes the exercise's sets in this workout. They aren't
  history until the workout is submitted, so deleting them is intended. **Delete
  from program day** also deletes the slot.
- **Add for today** logs like freeform: no targets, and it never moves a track.
  **Add to program day** creates a normal slot, so it moves its track once the
  workout is submitted.
- Only a workout run from the active program can change the program. An
  off-program-day workout is a standalone copy of its day, outside the program's
  continuity, so it can only change today's list.
- If no logged sets remain, the workout is deleted (req 13). Changes to today's
  list made before the first set aren't saved until that set.

## Alternatives considered

- **Keep program edits blocked mid-workout:** simplest, but changing the plan
  means leaving the workout.
- **Skip only, no plan edits:** covers "just today" but not "from now on," and a
  skipped exercise still counts as unfinished.
- **Start the workout on its first change, not its first set:** saves changes
  made before any set, but then removing every logged exercise would leave an
  empty workout instead of no workout.

## Consequences

- `workout_exercises.removed_at` marks a planned exercise removed from today, so
  Resume and Finish skip it after the user leaves the app. A removed exercise
  has no sets, and history views skip it.
- A program workout can now have exercises with no slot (added for today), not
  only after a slot is deleted.
- Req 18 and 010 get an exception. "Adding an exercise to a program workout"
  moves out of `docs/later.md`.
