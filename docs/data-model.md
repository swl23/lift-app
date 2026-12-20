# Data model (v1)

Status: complete, updated through record 018. Describes the tables that store
everything in `requirements.md`. The exact definitions are in `schema.sql`, and
`schema-tests.sql` checks them against the use cases below. The interactive
diagram is the "Lift App Data Model" artifact.

Related records: 005, 006, 008, 009, 010, 011, 012, 013, 014, 017, 018.

## The big idea

- **The plan** is what you intend to do: `programs`, `days`, `slots`.
- **The log** is what you actually did: `workouts`, `workout_exercises`, `sets`.
- **Shared** tables sit between them: `exercises` (the movement) and `tracks`
  (its progression in one program).
- **Settings:** `plates`, the plates at the user's gym (018).

The log only points at the plan through links that can be empty. A freeform
workout, a skipped set or a deleted slot never bends the plan, and deleting part
of a plan never deletes logged sets (010).

## Conventions

- Every id is a random UUID.
- Every table has a `user_id`. Every link between two user-owned rows also
  carries `user_id`, so the database refuses a link to another user's row (011).
- Weights are lb, stored as exact decimals (`numeric(6, 2)`), so 42.5 stays
  42.5. An empty weight means nothing added: bodyweight, or no plates on a
  machine counted by plates only (018).
- Fixed lists (kind, status, rule, measurement type) are text with a check,
  which is easier to extend than a Postgres enum.
- Times are `timestamptz`.
- Empty links are SQL `null`.

## Tables

### exercises

A movement you define once and use in any program or freeform workout.

| Column             | Notes                                              |
| ------------------ | -------------------------------------------------- |
| `id`, `user_id`    |                                                    |
| `name`             | Unique per user, ignoring case and spaces          |
| `measurement_type` | `reps`, `time` or `done`. Locked by a set          |
| `equipment`        | Required for reps, empty otherwise (below)         |
| `base_weight_lb`   | The bar or a counted sled. Empty = not counted     |
| `plate_sides`      | Plate machines only: 1 or 2. A barbell is always 2 |
| `created_at`       |                                                    |

`equipment` is one of `barbell`, `plate_machine`, `stack` (weight stack or
cable), `dumbbells` or `bodyweight` (018). A barbell must have a
`base_weight_lb`; a plate machine may. The others have neither. The lowest
weight a target can take is worked out from these columns, not stored.

### plates

The plates at the user's gym, one row per size (018, req 30). Used for every
barbell and plate machine exercise.

| Column      | Notes                        |
| ----------- | ---------------------------- |
| `user_id`   |                              |
| `weight_lb` | Above 0. Unique for the user |

A plate is just a size, so the user and the weight together are the key; there
is no `id`. Which plates to load for a weight is worked out by the app and never
stored: sets and targets keep totals.

### programs

| Column          | Notes                                             |
| --------------- | ------------------------------------------------- |
| `id`, `user_id` |                                                   |
| `name`          |                                                   |
| `is_active`     | At most one active program per user               |
| `next_day_id`   | One of this program's days. Empty = the first day |
| `created_at`    |                                                   |

### days

| Column          | Notes                                 |
| --------------- | ------------------------------------- |
| `id`, `user_id` |                                       |
| `program_id`    |                                       |
| `name`          | e.g. "Upper 1"                        |
| `position`      | Rotation order, unique in the program |

### tracks

The current target for one progression, and the rule that moves it (006).

| Column               | Notes                                                     |
| -------------------- | --------------------------------------------------------- |
| `id`, `user_id`      |                                                           |
| `program_id`         | A track belongs to one program                            |
| `exercise_id`        |                                                           |
| `measurement_type`   | Copy of the exercise's type, kept in sync by the database |
| `rule`               | `single`, `double` or `none`                              |
| `rep_min`, `rep_max` | Required for `double`. Empty for `single`                 |
| `target_reps`        | Required for `single`, `double`. Empty = AMRAP            |
| `weight_lb`          | Reps tracks only. Empty = nothing added                   |
| `target_seconds`     | Timed tracks only. Empty = open-ended                     |
| `increment_lb`       | Single and double progression step, default 5             |
| `created_at`         |                                                           |
| `moved_at`           | Last moved by a submitted workout. Empty = never (014)    |

The type copy lets the database check each column against the type: a timed
track must have empty reps and weight, so an empty `weight_lb` always means
nothing added.

### slots

An exercise placed on a day.

| Column          | Notes                                                  |
| --------------- | ------------------------------------------------------ |
| `id`, `user_id` |                                                        |
| `program_id`    | Copy of the day's program, so the track can be checked |
| `day_id`        |                                                        |
| `track_id`      | Must be in the same program                            |
| `exercise_id`   | Copy of the track's exercise, checked by the database  |
| `position`      | Order within the day, unique in the day                |
| `set_count`     | At least 1                                             |

### workouts

| Column          | Notes                                                    |
| --------------- | -------------------------------------------------------- |
| `id`, `user_id` |                                                          |
| `kind`          | `program`, `off_program_day` or `freeform` (008)         |
| `status`        | `open` or `submitted`. At most one open workout per user |
| `day_id`        | Empty for freeform, or after the day is deleted (010)    |
| `started_at`    | Time of the first logged set                             |
| `submitted_at`  | Filled exactly when submitted                            |

There's no `program_id`. The day already says which program it came from, and
after the day is deleted, history by program isn't kept (010).

### workout_exercises

One exercise inside one workout.

| Column             | Notes                                                 |
| ------------------ | ----------------------------------------------------- |
| `id`, `user_id`    |                                                       |
| `workout_id`       |                                                       |
| `exercise_id`      | Always filled. History is read by exercise (010)      |
| `measurement_type` | Copy of the exercise's type. Follows it until a set   |
| `slot_id`          | Empty for freeform, added for today, or slot deleted  |
| `position`         | Order within the workout, unique in the workout       |
| `next_reps`        | Confirmed next reps, 1–200. Empty for AMRAP (009)     |
| `next_weight_lb`   | Confirmed next weight, above 0. Empty = nothing added |
| `confirmed_at`     | Set when the summary is submitted (009). Else empty   |
| `removed_at`       | Removed from today (req 28). Empty = still on         |

When `slot_id` is filled, `exercise_id` must match the slot's exercise.

A planned exercise removed from today keeps its row with `removed_at` filled, so
Resume and Finish skip it after the user leaves the app. It has no sets and no
confirmed target, and history views skip it. An exercise added for today and
then removed is simply deleted (012).

### sets

One logged set: its target at the time, and what you actually did.

| Column                                              | Notes                                               |
| --------------------------------------------------- | --------------------------------------------------- |
| `id`, `user_id`                                     |                                                     |
| `workout_exercise_id`                               |                                                     |
| `measurement_type`                                  | Copy of the type, to check the columns below        |
| `set_number`                                        | Unique within the workout exercise                  |
| `target_reps`, `target_weight_lb`, `target_seconds` | Copied when logged. Empty in freeform and for AMRAP |
| `reps`, `weight_lb`                                 | Reps sets. Empty weight = nothing added             |
| `seconds`                                           | Timed sets                                          |
| `done`                                              | Done sets                                           |
| `logged_at`                                         |                                                     |

Each type has exactly its own columns filled: a reps set has `reps` and no
`seconds` or `done`, and so on.

## Who enforces what

### The database refuses

- Any link to another user's row.
- A slot whose track is in a different program, or whose exercise differs from
  its track's.
- A logged exercise that differs from its slot's exercise.
- A next day from another program.
- A second active program, or a second open workout.
- Duplicate exercise names, duplicate positions, duplicate set numbers.
- Changing an exercise's measurement type once it has a logged set (req 3, 017).
  Before that, its tracks and workout exercises follow the change.
- Columns that don't fit the measurement type, on exercises, tracks and sets.
- A reps exercise with no equipment; a barbell with no bar weight; a plate
  machine with no side count; a bar or side count on other equipment (018).
- A plate of 0 lb or less, or the same plate twice.
- Double progression without a rep range and target.
- Single progression without a target, or with a rep range.
- A freeform workout with a day; a submitted time on an open workout.
- A confirmed target on an exercise removed from today.
- Deleting an exercise that has workout exercises or is on a program.
- Deleting a track a slot still uses.

### The app is responsible for (Phase 2 tests)

- Treating an empty `next_day_id` as the program's first day by position. That
  covers both a new program and a deleted next day (010).
- Deleting a track in the same step as its last slot (010).
- A logged slot being on the workout's day.
- Starting a `program` or `off_program_day` workout with its day filled.
- Confirming every listed target in the same step as submitting (req 25, 26).
- Blocking edits to the active program, and to the program the open workout's
  day comes from, while a workout is open (req 18), except adding or deleting an
  exercise on the day being run, and only in a `program` workout (req 28, 29).
- Deleting a removed exercise's sets, and deleting the workout when no logged
  sets remain (req 28).
- Placing an added exercise after the most recently logged one (req 29).
- Leaving no program active when the active one is deleted (req 11, 013).
- Copying confirmed targets to tracks only on submit, and only for `program`
  workouts (req 25, 27), filling `moved_at` on each track moved (014).
- Pre-filling a new track from the exercise's tracks and logged sets (req 8,
  014).
- Working out the lowest weight from the equipment, keeping targets at or above
  it, and allowing an empty target only for bodyweight and plates-only machines
  (req 1, 24, 018). Logged sets aren't limited (009).
- Locking equipment once the exercise has a logged set (req 3, 018).
- Shifting the exercise's logged sets, track weights and confirmed targets in
  one transaction when its counted bar or sled weight changes (req 32).
- Keeping at least one plate, and giving a new user the starting plates (req
  30).
- Working out which plates to load, and the − and + step, from the plates list
  (req 24, 31).

## What deleting does

| Delete   | Effect                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| Program  | Deletes its days, slots and tracks. Workouts keep their sets                                                               |
| Day      | Deletes its slots. Workouts that ran it get an empty `day_id`; a program whose next day it was gets an empty `next_day_id` |
| Slot     | Logged exercises from it get an empty `slot_id`                                                                            |
| Track    | Refused while a slot uses it                                                                                               |
| Exercise | Refused while it has logged sets or tracks. The app deletes its workout exercises with no sets first (017)                 |
| Workout  | Deletes its workout exercises and sets (Discard)                                                                           |
| Account  | Deletes everything the user owns                                                                                           |

## Write order and multi-row changes

- **New program:** insert the program with no next day, then its days, then set
  `next_day_id`. No special handling is needed.
- **Reordering days, slots or workout exercises:** do it in one transaction.
  Position uniqueness is checked at commit, so swapping two positions works.
- **Switching the active program:** clear the old one first, then set the new
  one, in one transaction. The one-active rule is checked row by row.
- **Changing an exercise's type before it has a logged set:** in the same
  transaction, clear the track targets that don't fit the new type, and any
  confirmed next target on its workout exercises (017).
- **Deleting an exercise:** delete its workout exercises that have no sets in
  the same transaction (017).

## Phase 4 notes

- Needs PostgreSQL 15 or later (011).
- `users` stands in for the auth provider's user table. Every `user_id` link to
  it deletes on cascade, which Supabase recommends for `auth.users`.
- `schema.sql` already indexes every link column and every `user_id`. Postgres
  doesn't index the referencing side of a link by itself, and row-level security
  filters every query on `user_id`.
- Row-level security policies should compare `user_id` to the signed-in user on
  every table. The composite links stop a row from pointing at another user's
  data, which policies alone don't do.
- Run `schema-tests.sql` against the real database before building on it.
