# Later

This doc is a running lists of features that might come in a future version.
Inclusion here doesn't represent a concrete commitment to add a feature.

## Offline sync

Log sets at the gym with no signal and sync them when back online. Feel
confident I'll add this functionality eventually, just planning to evaluate
after using the app for a while.

## Tags on exercises

User-defined labels such as "upper", "cardio", "compound", or "isolation" that
can be used to filter the exercise list, group progress, or view analytics (e.g.
look at a chart grouped by tag instead of by exercise name). Need to decide
whether these would be free-form tags chosen by the user or picked from a fixed
set.

## Automatic progression for timed exercises

Exercises that are measured by a time count rather than by a chosen number of
reps/sets currently don't have any progression mechanism. I don't personally do
any exercises like this so it's not a pressing feature but it does get at the
core flexibility the app aspires toward, so worth considering.

## Progress charts

Charts of each a user's progress over time. Will be challenging to figure out
how to manage this kind of reporting across data types. Should aspire to develop
a basic version of this function at the very least (i.e. pie chart showing how
much of a user's program is "upper" exercises versus "lower" exercises).

## TypeScript

Convert the app from plain JavaScript to TypeScript as a learning opportunity
and to potentially catch bugs earlier. No set date.

Weighed at the end of Phase 2 (2026-11-29) and kept plain JavaScript (001 still
holds): Phase 3 already adds React and a build step. Points for later:

- The payoff grows with the database. Row shapes come from the schema, the host
  may generate types from it (Supabase does), and Postgres numeric values arrive
  as strings that must become numbers.
- Row shapes already differ slightly between modules (`workoutExercises` in
  `confirmScreen`, `workout` and `workoutChanges`), the kind of mismatch types
  catch.
- Converting costs more as the code grows. Node 24 runs `.ts` files directly,
  but type checking needs the `typescript` dependency.
- A middle step: JSDoc `@typedef` comments with `// @ts-check`, checked by VS
  Code with no new dependency.

## Hiding exercises

An exercise with logged sets can't be deleted, so its history keeps its name.
Over time the exercise list could fill with movements no longer used. A "hide"
option would keep the history but drop the exercise from pickers. It would also
free its name for reuse.

## Rest timer

A timer between sets. Left out of v1 on purpose: the workout screen stays about
the set in front of you, with nothing counting down or asking for attention.

## Last-workout hints

Show what you did last time beside today's target (e.g. "last time: 185 × 8").
Left out of v1 for the same reason: the workout screen shows only today.

## Plates per gym

v1 keeps one plates list per user (018). Someone who trains at two gyms with
different plates would need a list per gym, and a way to say which gym they're
at today. Kilogram plates (20 kg is about 44.1 lb) would come with it.
