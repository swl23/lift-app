# 14. New tracks pre-fill from what you lifted

Date: 2026-11-28\

## Context

Req 8 pre-filled a new track from the exercise's most recently moved track, else
its most recent logged set. That leaves three cases open: a track that was never
moved, a last set that was a back-off or warm-up set, and a set that has no rule
to copy.

## Decision

A new track is pre-filled from the first of these that exists:

1. The track most recently moved by a submitted workout: its rule, targets, rep
   range and increment.
2. The exercise's logged sets: the heaviest set in its most recent submitted
   workout, ties going to more reps (the longest set for a time exercise). A
   reps track starts on single progression with that set's reps as the target.
3. The most recently created track that was never moved, copied as in 1.
4. Nothing: empty values.

Tracks get `moved_at` and `created_at` so the app can tell these apart.

## Alternatives considered

- **Any track before logged sets:** keeps req 8's original wording, but a
  program built and never run would beat months of logged sets.
- **Literally the last set:** matches the original wording, but back-off and
  drop sets would pre-fill a weight below the working weight.
- **No rule picked from a set:** more deliberate, but adds a step every time.

## Consequences

- Submitting a workout fills `moved_at` on every track it moves.
- Pre-filling never sets a weight below the exercise's lowest weight.

## Amendment: lowest weight from equipment (2026-12-20)

The lowest weight is now worked out from the exercise's equipment (018). With
nothing to copy, a barbell track starts at the bar and a counted sled at the
sled. Stacks, dumbbells and plates-only machines start empty, so the user types
a starting weight.
