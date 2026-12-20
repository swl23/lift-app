# Requirements (v1)

Status: complete, updated through record 018 (equipment and plates). Describes
what v1 must do, not how it's built. The data model (`data-model.md`) satisfies
everything here.

Related records: 002, 003, 005, 006, 007, 008, 009, 010, 011, 012, 013, 014,
017, 018.

## Concepts

- **Exercise:** a movement the user defines. A name plus a measurement type.
  There is no preloaded exercise library.
- **Measurement type:** how an exercise's sets are recorded. One of:
  - **Reps:** reps per set, with an optional weight. No weight means nothing
    added: bodyweight, or no plates on a machine counted by plates only.
  - **Time:** duration per set.
  - **Done:** each set is marked done or not done.
- **Equipment:** what a reps exercise is lifted with: barbell, plate-loaded
  machine, weight stack or cable, dumbbells, or bodyweight. It decides what the
  weight counts, the lowest target and whether plates are shown (018).
- **Program:** a user's split. An ordered list of days that repeats.
- **Active program:** the program the app opens to and tracks the next day for.
  There's at most one; there can be none (013).
- **Day:** an ordered list of slots.
- **Slot:** an exercise placed on a day, with a set count and targets for that
  program.
- **Set:** one round of an exercise, logged in a workout. It records whatever
  its exercise's measurement type calls for: reps and an optional weight, a
  duration, or done or not done. A set belongs to an exercise in a workout, and
  to a slot when it came from the day's plan.
- **Track:** the progression state a slot points to (see 006).
- **Workout:** one session of logging. It's either open (in progress) or
  submitted (logged). There are three kinds:
  - **Program workout:** a day of the active program.
  - **Off-program day:** a day from any of the user's programs, run without
    affecting that program.
  - **Freeform:** no day and no plan. The user adds exercises and sets as they
    go.

  Program workouts and off-program days are planned workouts: they start from a
  day's slots.

- **Log:** what the user actually did. Logged sets record actual values,
  whatever the target was.

## Exercises

1. The user creates an exercise by giving it a name and choosing a measurement
   type. A reps exercise also needs its equipment, with no default (018):
   - **Barbell:** the bar's weight, pre-filled with 45 lb. Weights include the
     bar.
   - **Plate-loaded machine:** whether to count the sled, and its weight if so;
     and whether plates go on one side or both.
   - **Weight stack or cable, dumbbells, bodyweight:** nothing more. A dumbbell
     weight is one dumbbell. A bodyweight weight is what's added.

   Targets can't go below the lowest weight the equipment allows: the bar, the
   counted sled, or above 0 for stacks and dumbbells. Bodyweight and plates-only
   machines allow no weight at all. Logged sets can go lower, so the log records
   what was actually done. A typed weight opens a decimal keypad, not the full
   keyboard.

2. The measurement type applies everywhere the exercise is used.
3. The measurement type and equipment can't be changed once the exercise has any
   logged sets. To measure a movement another way, the user creates a new
   exercise. The bar's weight, and whether and how much the sled counts, can
   always change (32).

## Building a program

4. The user creates a program with a name and an ordered list of days.
5. The user adds exercises to a day as slots, in order.
6. Every slot has a set count of at least 1, whatever its measurement type.
7. Each slot sets its targets in its exercise's unit. Different programs can set
   different targets for the same exercise.
   - Reps: a rep range, a fixed rep target, or an open target (AMRAP), plus a
     starting weight, or no weight if the exercise's equipment allows it (1).
   - Time: a target duration per set, or open-ended (go until failure).
   - Done: no target beyond the set count.
8. Each slot gets its own track by default. The user can make slots in the same
   program share one track (see 006). A new track is pre-filled from the first
   of these that exists (014):
   - The track most recently moved by a submitted workout: its rule, targets,
     rep range and increment.
   - The exercise's heaviest set in its most recent submitted workout (longest,
     for time). A reps track starts on single progression, targeting that set's
     reps.
   - The most recently created track that's never been moved.
   - Nothing: empty values, except that a barbell starts at the bar and a
     counted sled at the sled.

   The increment defaults to 5 lb, and the user can change everything before
   saving the program.

9. Each track has a progression rule. v1 has three:
   - **Single progression:** reps exercises with a fixed rep target and no
     range. Hitting the target on all sets adds the track's weight increment
     next time; the rep target stays the same.
   - **Double progression:** reps exercises with a rep range only. Every set
     uses the same weight and rep target, starting at the bottom of the range.
     Hitting the target on all sets adds 1 rep per set next time. Hitting the
     top of the range on all sets adds the track's weight increment next time
     and drops back to the bottom of the range.
   - **None:** the target changes only when the user edits it. Used for AMRAP,
     all timed exercises, and all done exercises in v1.

   Each single or double track has its own weight increment, set when the user
   adds the exercise to a program. It defaults to 5 lb.

## Programs

10. A user can have several programs saved, and can edit or delete any of them,
    including their days and slots. Deleting never removes logged sets: past
    workouts keep their exercises and sets, but lose their link to the deleted
    program, day or slot (010).
11. At most one program is the user's active program. The app opens to it. The
    user can change which program is active at any time. Deleting the active
    program leaves none active: the main screen asks the user to pick one, and
    freeform and off-program workouts still work. If no programs are left, it
    offers to create one or start a freeform workout (013).
12. Each program remembers which of its days is next. Switching away and back
    picks up where it left off.

## Workouts

13. A workout starts when the user logs its first set. Opening a day and logging
    nothing leaves no record.
14. The app suggests the active program's next day. The user can run a different
    day of the active program instead. Next day then becomes the day after the
    one they ran.
15. The user ends a workout with "Finish workout." For every kind of workout,
    the app first shows a summary screen. The user submits from there ("Submit
    workout") or goes back to the workout. If any planned sets are unlogged, the
    summary says so at the top ("N exercises unfinished") and tags each
    unfinished exercise. An exercise is unfinished when it has fewer sets logged
    than planned, including none. Unlogged sets count as skipped, and missed
    reps and missed sets still count. In a program workout the summary also
    shows next time's targets (23).
16. Submitting a workout from the active program moves that program's next day
    forward.
17. There's no pause or save button. Logged sets are already saved (22), so
    leaving the app in any way leaves the workout open. The next time the user
    opens the app, it offers, for any kind of workout and however long it's
    been:
    - **Resume:** pick up at the first unfinished exercise (15). A freeform
      workout has no plan, so it picks up at the last exercise with a logged
      set.
    - **Finish:** open the summary, as in 15.
    - **Discard:** after the user confirms ("Delete this workout and its N
      sets?"), delete the workout and all its logs. The next day doesn't change,
      so the same day is suggested again.
18. If a workout is open and the user picks a different day, changes the active
    program, starts an off-program workout, or edits the active program or the
    program the open workout's day comes from, the app first asks the user to
    finish or discard the open workout. Other programs and exercises can be
    edited freely. The exception is adding or deleting an exercise on the day
    being run, from the workout screen (28, 29).

## Off-program logging

19. From the main screen, the user can start an off-program workout of either
    kind:
    - **Off-program day:** any day of any of their programs, logged against that
      day's slots and targets.
    - **Freeform:** a blank workout. The user picks an exercise and logs each
      set as actually performed, with no targets or planned sets, and adds sets
      and exercises freely. The user can also create a new exercise (as in 1)
      mid-workout.
20. Off-program workouts never change any program's next day and never move a
    track.
21. Off-program workouts follow the same rules as any other workout: they start
    with the first logged set, can be left open and resumed (17), and end with
    Finish or Discard. Finishing a freeform workout shows the summary, as in 15,
    without the unfinished message, since nothing is planned.

## Logging and progression

22. The user logs a set by tapping it (`docs/style.md` shows how it looks):
    - **Reps:** the first tap logs the set as planned, at the target reps and
      weight. Each further tap takes off one rep, and a tap at 0 reps clears the
      set. AMRAP: each tap adds one rep, starting from 0.
    - **Time:** with a target, the first tap logs the target time and a second
      tap opens a time entry for the actual time. With no target (until
      failure), the first tap opens the time entry.
    - **Done:** the first tap marks the set done, the second not done, the third
      clears it.
    - **Long press:** opens an editor for that set alone, with weight and reps
      (or time), each with − and + buttons (steps as in 24) and typed entry (a
      decimal keypad for weight), plus Clear set. A weight changed here applies
      to that set only.

    Each change is saved right away and shows a small saved mark. If a save
    fails, the app shows an error and lets the user retry (002). Values typed in
    the editor but not saved are lost if the page reloads.

23. In a program workout, the summary (15) lists every planned exercise,
    unfinished ones included, with next time's target. If every set of a reps
    exercise hit its target, the suggestion follows the track's rule. Otherwise,
    including when the exercise is unfinished, it's the same target again. A
    short message says which ("Nice, you did all your sets. Confirm progression
    for next time." or "You didn't complete all your sets. Try this again next
    time."). A changed value shows as the new value with its change ("9 reps
    (+1)", "180 lb (+5)", "10 reps (reset)") and is briefly highlighted; an
    unchanged target says "Stay." Timed and done exercises are listed without a
    target in v1. A set hits its target when its reps and weight are at least
    the target; an empty target (AMRAP or bodyweight) accepts any value.
24. Tapping a reps exercise on the summary opens a weight row and a reps row,
    each with − and + buttons. The user can change either value before
    submitting (see 009):
    - Tapping either value lets the user type one, on a number keypad (decimal
      for weight). The buttons change reps by 1, and weight by one step from
      whatever it is now. On barbells and plate machines a step is the smallest
      jump that can be loaded: the lightest plate (30), doubled when plates go
      on both sides. Everything else steps by 2.5 lb.
    - Weight can't go below the lowest weight its equipment allows (1). Where no
      weight is allowed, the row shows "Bodyweight" or "No plates," + adds
      weight, and − from one step or less returns to no weight. On stacks and
      dumbbells, − stops above 0. There's no upper limit.
    - Reps go from 1 to 200, regardless of the rep range.
    - AMRAP lifts show only the weight row.
    - The set count isn't on this screen. It's changed in the program editor.
25. Submitting the summary saves every listed target with the workout and writes
    it to its track in the same step. Changes made on the summary are kept only
    by submitting: going back to the workout or leaving the app drops them.
    Discarding a workout never changes a track.
26. There's no separate confirm step to skip or come back to. Targets are
    confirmed only by submitting the summary, so Resume always returns to the
    workout itself (17).
27. Only workouts run from the active program move tracks.

## Changing a workout's exercises

A program day is a default list of exercises. The user can change it mid-workout
for today only, or for the program from then on (012).

28. The user can swipe an exercise away and choose:
    - **Remove from today:** delete its sets in this workout, and any confirmed
      target. It no longer counts as unfinished, and Resume skips it. Offered in
      every workout.
    - **Delete from program day:** remove it from today as above, and delete its
      slot from the day (and its track, if no other slot uses it). Offered only
      for a planned exercise in a workout run from the active program. Past
      workouts keep their sets (010).

    Each asks the user to confirm. There's no undo. Removing exercises until no
    logged sets remain deletes the workout, as if it never started (13), so the
    same day is suggested again.

29. The user can add an exercise, picking one or creating one (as in 19), and
    choose:
    - **Add for today:** logged as in freeform, with no targets or planned sets.
      It's never unfinished, has no target on the summary, and never moves a
      track. Offered in program and off-program-day workouts.
    - **Add to program day:** add it to the day as a slot, using the program
      editor's form, pre-filled as in 8. From then on it's a planned exercise
      like any other. Offered only in a workout run from the active program.

    It goes right after the exercise with the most recently logged set, or at
    the end if nothing is logged yet. A new slot takes the matching place in the
    day.

Changes to today's list made before the first logged set stay on screen only and
are lost if the page reloads, like unconfirmed values (22). Changes to the
program day are saved right away.

## Equipment and plates

30. The user keeps one list of the plates at their gym, picked from common sizes
    (55, 45, 35, 25, 15, 10, 5, 2.5 and 1.25 lb). It applies to every barbell
    and plate machine exercise, and always has at least one plate. A new user
    starts with 45, 35, 25, 10, 5 and 2.5 lb. It opens from a row at the top of
    the exercise list, not from an exercise's editor.
31. For barbell and plate machine exercises, the open card shows the plates for
    the next set's weight, for one side, heaviest first ("45 + 10 a side"). It
    takes off the bar or counted sled first. It shows "Just the bar," "Empty
    sled" or "No plates" when there's nothing to load. When the weight can't be
    made exactly, it says so and shows the closest weight below that can. Below
    the bar or sled, it shows no plates. The set editor (22) updates its plates
    as the weight changes.
32. Changing the bar's weight, or whether and how much the sled counts, shifts
    every logged set, target and confirmed target of that exercise by the
    difference, so its history stays continuous. A result at or below 0 becomes
    no weight. The app says how many sets will change before saving.

## Checked against the example split

Every lift in `current-program.md` fits these requirements:

- Rep-range lifts: reps, with weight, double progression.
- Seated calf raise: reps, AMRAP, rule none, with a track shared across both
  lower days.
- Dips: reps, AMRAP, bodyweight, rule none.
- Hack squat, Incline leg press, Smith machine hip thrust: plate machines,
  counted by plates only. The other machines are weight stacks.
- Lateral raise machine: reps, double progression, with a track shared across
  both upper days.

The example split has no timed or done exercises yet.

## Later

Ideas for future versions live in `docs/later.md`.
