# 17. Changing an exercise's measurement type

Date: 2026-12-06

## Context

Req 3 locks an exercise's type once it has logged sets. The schema locked it
once the exercise had any workout row, so removing an exercise from today (req
28, which keeps the row with its sets deleted) locked it, and blocked deleting
it, without it ever being done. Separately, a type change on an exercise in a
program was planned to clear the track targets that don't fit (data-model.md),
but the store refused it instead.

## Decision

- **Logged means has a set.** Workout rows follow their exercise's type (on
  update cascade); sets don't, so one set blocks the change.
- **Tracks follow and lose what doesn't fit** the new type, in the same
  transaction. Set-less workout rows lose any confirmed next target.
- **Deleting an exercise deletes its set-less workout rows first.** One with
  logged sets or tracks is still refused.

## Alternatives considered

- **Delete removed rows instead of keeping them:** no schema change, but Resume
  and Finish rely on removed_at to skip them (012).
- **Refuse a type change while the exercise is on a program:** simpler, but
  fixing a mis-typed exercise means taking it off every program first.
