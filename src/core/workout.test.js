/*
 * Workout lifecycle: start, resume, finish, discard, submit.
 * Decisions 007, 008, 009, 012, 013, 014; requirements 11, 13, 15–17, 21,
 * 25–28.
 *
 * Inputs are table rows, column names unchanged:
 *   workout  { kind, status, day_id }
 *   slots    [{ id, position, set_count }]  the workout day's slots, any order
 *            ([] for freeform)
 *   workoutExercises
 *            [{ id, slot_id, track_id, position, measurement_type,
 *               set_count, confirmed_at, next_reps, next_weight_lb,
 *               removed_at, sets }]
 *            any order. The same shape as summaryRows's input, plus
 *            slot_id and the confirmed next values (all empty until
 *            submit).
 *            slot_id, track_id and set_count are null in freeform and for
 *            an exercise added for today (req 29). removed_at is filled
 *            when a planned exercise was removed from today (req 28).
 *            sets: [{ set_number, logged_at }] (logged_at is a Date)
 *   program  { id, next_day_id }  the active program, or null if none
 *   days     [{ id, position }]   the active program's days
 *
 * startWorkout(kind, day_id) -> { kind, status: "open", day_id }
 *   The row to insert with the first logged set (req 13). Throws when a
 *   'program' or 'off_program_day' workout has no day, a 'freeform' workout
 *   has one, or the kind is unknown.
 *
 * unfinishedSlots(workout, slots, workoutExercises) -> [slot id]
 *   Slots with fewer sets logged than set_count, including slots with no
 *   sets at all, in slot position order. Skips a slot whose exercise was
 *   removed from today, exercises with no slot, and rows whose slot isn't
 *   in slots. Always [] for freeform.
 *
 * resumeSlotId(workout, slots, workoutExercises) -> slot id | null
 *   Where Resume lands in a planned workout: the first unfinished slot. null
 *   when every slot is finished, or for freeform.
 *
 * lastLoggedExerciseId(workoutExercises) -> workout exercise id | null
 *   Where Resume lands in a freeform workout: the exercise holding the most
 *   recently logged set. null if nothing is logged, including when every
 *   row has no sets.
 *
 * unfinishedNotice(unfinishedCount) -> text | null
 *   The notice at the top of the Finish summary (req 15): the screen passes
 *   how many summary rows are unfinished. 0: null (no notice).
 *   1: "1 exercise unfinished"  2+: "N exercises unfinished"
 *
 * discardMessage(workoutExercises) -> text
 *   "Delete this workout and its N sets?" ("1 set" for one).
 *
 * submitWorkout(workout, program, days, workoutExercises, targets, now)
 *   -> { workout, program_update, exercise_updates, track_updates }
 *   Where it fits: "Submit workout" on the Finish summary (req 25). One step
 *   saves the workout, confirms every target and moves the tracks.
 *   targets          [{ id, next_reps, next_weight_lb }], one per summary
 *                    row with has_target (workout exercise id), as the
 *                    summary shows them now; [] when there are none
 *                    (off-program, freeform, or no reps exercises)
 *   workout          the input workout with status "submitted" and
 *                    submitted_at = now
 *   program_update   { id, next_day_id } when next day moves (program
 *                    workouts only, via getNextDayId), otherwise null
 *   exercise_updates one { id, confirmed_at, next_reps, next_weight_lb } per
 *                    target, with confirmed_at = now, in workout position
 *                    order
 *   track_updates    one { id, target_reps, weight_lb, moved_at } per target,
 *                    to the exercise's track, with moved_at = now (014),
 *                    unchanged targets included, in workout position order
 *   Throws when the workout isn't open, or targets don't match the summary's
 *   rows with a target (one missing, an extra or unknown id, or a repeat).
 *
 * startScreen(openWorkout, programs) -> screen name
 *   Where it fits: every time the app opens, and when the main screen is
 *   shown again (after submitting, discarding, or deleting a program). It
 *   picks what the main screen leads with.
 *
 *   Inputs:
 *     openWorkout  the user's open workout, or null when none is open
 *     programs     every program the user has saved, [{ id, is_active }],
 *                  any order; [] when there are none
 *
 *   Output, the first rule that applies:
 *     "resume_prompt"   a workout is open: Resume, Finish or Discard (req 17)
 *     "active_program"  a program is active: its next day (req 11, 14)
 *     "pick_program"    programs are saved but none is active: asks the user
 *                       to pick one; freeform and off-program workouts still
 *                       work (req 11, 013)
 *     "empty"           no programs: create one or start a freeform workout
 *
 *   Throws: openWorkout isn't open (pass null instead), or more than one
 *   program is active.
 *
 * Choices:
 *   - From the first logged set, every slot has a row (see todayList in
 *     workoutChanges.js), but the plan still comes from slots, so a slot
 *     with no row counts as unfinished too.
 *   - Unfinished counts every measurement type, not only reps.
 *   - Unfinished order comes from slot position. A workout exercise's
 *     position is its order within the workout, which can differ.
 *   - Only reps exercises get a target, so a timed exercise never updates
 *     its track.
 *   - An exercise whose slot was deleted has no plan and no target.
 *   - Logging more sets than planned still counts as finished.
 *   - An unfinished exercise is still confirmed: it gets the same target
 *     again unless the user changed it, and its moved_at updates (009
 *     amendment).
 *   - Submit checks the targets match the summary instead of trusting the
 *     screen, so a lift can't silently miss its update.
 *   - Off-program-day workouts get the unfinished message, since they have a
 *     plan, but never move next day or tracks (008, req 27).
 *   - Pure functions: inputs are never changed.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  startWorkout,
  unfinishedSlots,
  resumeSlotId,
  lastLoggedExerciseId,
  unfinishedNotice,
  discardMessage,
  submitWorkout,
  startScreen,
} from "./workout.js";

// A time on the test day, 2026-11-17 UTC: at("18:05").
function at(time) {
  return new Date(`2026-11-17T${time}:00Z`);
}

// n logged sets at 18:01, 18:02, ... Tests where timing matters list their
// sets out instead.
function sets(n) {
  const result = [];
  for (let i = 1; i <= n; i++) {
    const minute = String(i).padStart(2, "0");
    result.push({ set_number: i, logged_at: at(`18:${minute}`) });
  }
  return result;
}

const now = at("19:30");

const days = [
  { id: "upper-1", position: 1 },
  { id: "lower-1", position: 2 },
];
const program = { id: "p1", next_day_id: "upper-1" };

const programWorkout = { kind: "program", status: "open", day_id: "upper-1" };
const offDayWorkout = {
  kind: "off_program_day",
  status: "open",
  day_id: "upper-1",
};
const freeformWorkout = { kind: "freeform", status: "open", day_id: null };

// Upper 1: bench, rows, curls, 3 sets each. Listed out of order, the way
// database rows can arrive.
const slots = [
  { id: "curls", position: 3, set_count: 3 },
  { id: "bench", position: 1, set_count: 3 },
  { id: "rows", position: 2, set_count: 3 },
];

// Bench, 3 of 3 sets. Nothing is confirmed before submit.
const benchDone = {
  id: "we-bench",
  slot_id: "bench",
  track_id: "track-bench",
  position: 1,
  measurement_type: "reps",
  set_count: 3,
  confirmed_at: null,
  next_reps: null,
  next_weight_lb: null,
  removed_at: null,
  sets: sets(3),
};
// Bench, 2 of 3 sets.
const benchPartial = { ...benchDone, sets: sets(2) };
// Bench, 4 of 3 sets: one extra set past the plan.
const benchExtra = { ...benchDone, sets: sets(4) };
// Rows, 3 of 3 sets.
const rowsDone = {
  id: "we-rows",
  slot_id: "rows",
  track_id: "track-rows",
  position: 2,
  measurement_type: "reps",
  set_count: 3,
  confirmed_at: null,
  next_reps: null,
  next_weight_lb: null,
  removed_at: null,
  sets: sets(3),
};

// Rows, removed from today: no sets (req 28).
const rowsRemoved = { ...rowsDone, sets: [], removed_at: at("18:30") };

// Curls, 3 of 3 sets.
const curlsDone = {
  id: "we-curls",
  slot_id: "curls",
  track_id: "track-curls",
  position: 3,
  measurement_type: "reps",
  set_count: 3,
  confirmed_at: null,
  next_reps: null,
  next_weight_lb: null,
  removed_at: null,
  sets: sets(3),
};
// Curls, 1 of 3 sets.
const curlsPartial = { ...curlsDone, sets: sets(1) };

// Freeform exercises: no slot, track or plan.
const freeformDips = {
  id: "we-dips",
  slot_id: null,
  track_id: null,
  position: 1,
  measurement_type: "reps",
  set_count: null,
  confirmed_at: null,
  next_reps: null,
  next_weight_lb: null,
  removed_at: null,
  sets: sets(2),
};
const freeformPullups = {
  id: "we-pullups",
  slot_id: null,
  track_id: null,
  position: 2,
  measurement_type: "reps",
  set_count: null,
  confirmed_at: null,
  next_reps: null,
  next_weight_lb: null,
  removed_at: null,
  sets: sets(3),
};

describe("startWorkout", () => {
  test("a program workout opens on its day", () => {
    assert.deepEqual(startWorkout("program", "upper-1"), {
      kind: "program",
      status: "open",
      day_id: "upper-1",
    });
  });

  test("an off-program day opens on its day", () => {
    assert.equal(startWorkout("off_program_day", "lower-1").day_id, "lower-1");
  });

  test("a freeform workout opens with no day", () => {
    assert.deepEqual(startWorkout("freeform", null), {
      kind: "freeform",
      status: "open",
      day_id: null,
    });
  });

  test("throws for a program workout with no day", () => {
    assert.throws(() => startWorkout("program", null));
  });

  test("throws for an off-program day with no day", () => {
    assert.throws(() => startWorkout("off_program_day", null));
  });

  test("throws for a freeform workout with a day", () => {
    assert.throws(() => startWorkout("freeform", "upper-1"));
  });

  test("throws for an unknown kind", () => {
    assert.throws(() => startWorkout("cardio", null));
  });

  test("throws for an unknown kind, even with a day", () => {
    assert.throws(() => startWorkout("cardio", "upper-1"));
  });
});

describe("unfinishedSlots", () => {
  test("counts a partly logged slot and an untouched one", () => {
    // Bench 2 of 3, rows 0 of 3 (no row yet), curls 3 of 3.
    const logs = [benchPartial, curlsDone];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), [
      "bench",
      "rows",
    ]);
  });

  test("every slot is unfinished when nothing is logged", () => {
    assert.deepEqual(unfinishedSlots(programWorkout, slots, []), [
      "bench",
      "rows",
      "curls",
    ]);
  });

  test("none when every slot has its sets", () => {
    const logs = [benchDone, rowsDone, curlsDone];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), []);
  });

  test("an extra set past the plan still counts as finished", () => {
    const logs = [benchExtra, rowsDone, curlsDone];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), []);
  });

  test("counts timed exercises too", () => {
    // Plank, 1 of 2 timed sets.
    const plankSlot = { id: "plank", position: 4, set_count: 2 };
    const plank = {
      id: "we-plank",
      slot_id: "plank",
      track_id: "track-plank",
      position: 4,
      measurement_type: "time",
      set_count: 2,
      confirmed_at: null,
      next_reps: null,
      next_weight_lb: null,
      removed_at: null,
      sets: sets(1),
    };
    const logs = [benchDone, rowsDone, curlsDone, plank];
    assert.deepEqual(
      unfinishedSlots(programWorkout, [...slots, plankSlot], logs),
      ["plank"],
    );
  });

  test("works the same for an off-program day", () => {
    const logs = [benchDone];
    assert.deepEqual(unfinishedSlots(offDayWorkout, slots, logs), [
      "rows",
      "curls",
    ]);
  });

  test("always empty for freeform", () => {
    const logs = [freeformDips];
    assert.deepEqual(unfinishedSlots(freeformWorkout, [], logs), []);
  });

  test("always empty for freeform, even if handed slots", () => {
    const logs = [freeformDips];
    assert.deepEqual(unfinishedSlots(freeformWorkout, slots, logs), []);
  });

  test("orders by slot position, not workout position", () => {
    // Use case: curls logged first, so its row is position 1 in the workout,
    // but it's still the third slot of the day.
    const logs = [{ ...curlsPartial, position: 1 }];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), [
      "bench",
      "rows",
      "curls",
    ]);
  });

  test("a slot whose row has no sets yet is unfinished", () => {
    // From the first set, every slot has a row (todayList). Rows' row has
    // no sets yet.
    const rowsUntouched = { ...rowsDone, sets: [] };
    const logs = [benchDone, rowsUntouched, curlsDone];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), ["rows"]);
  });

  test("skips an exercise removed from today", () => {
    // Use case: rows skipped today with a swipe (req 28).
    const logs = [benchDone, rowsRemoved];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), ["curls"]);
  });

  test("nothing unfinished when the rest are done or removed", () => {
    const logs = [benchDone, rowsRemoved, curlsDone];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), []);
  });

  test("skips an exercise added for today", () => {
    // Cable flyes added for today: no slot, so no plan (req 29).
    const flyes = { ...freeformDips, id: "we-flyes", position: 4 };
    const logs = [benchDone, rowsDone, curlsDone, flyes];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), []);
  });

  test("skips removed exercises on an off-program day too", () => {
    const logs = [benchDone, rowsRemoved];
    assert.deepEqual(unfinishedSlots(offDayWorkout, slots, logs), ["curls"]);
  });

  test("skips an added exercise with no sets yet", () => {
    // Cable flyes just added for today, nothing logged on them.
    const flyes = { ...freeformDips, id: "we-flyes", position: 4, sets: [] };
    const logs = [benchDone, rowsDone, curlsDone, flyes];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), []);
  });

  test("ignores a row whose slot isn't in the day's slots", () => {
    // slots is the plan. A row pointing anywhere else (say, a slot list
    // loaded before an add to the program day) isn't planned, and mustn't
    // crash the lookup.
    const stray = {
      ...benchDone,
      id: "we-stray",
      slot_id: "not-in-slots",
      position: 4,
      confirmed_at: null,
      sets: sets(1),
    };
    const logs = [benchDone, rowsDone, curlsDone, stray];
    assert.deepEqual(unfinishedSlots(programWorkout, slots, logs), []);
  });

  test("doesn't change its inputs", () => {
    const slotsCopy = structuredClone(slots);
    const logs = [benchPartial];
    const logsCopy = structuredClone(logs);
    unfinishedSlots(programWorkout, slots, logs);
    assert.deepEqual(slots, slotsCopy);
    assert.deepEqual(logs, logsCopy);
  });
});

describe("resumeSlotId", () => {
  test("lands on a partly logged exercise before an untouched one", () => {
    // Use case: 2 of 3 bench sets, then the app closed.
    const logs = [benchPartial];
    assert.equal(resumeSlotId(programWorkout, slots, logs), "bench");
  });

  test("skips finished exercises", () => {
    const logs = [benchDone, curlsPartial];
    assert.equal(resumeSlotId(programWorkout, slots, logs), "rows");
  });

  test("null when every exercise is finished", () => {
    const logs = [benchDone, rowsDone, curlsDone];
    assert.equal(resumeSlotId(programWorkout, slots, logs), null);
  });

  test("skips an exercise removed from today", () => {
    // Use case: bench done, rows swiped away, then the app closed.
    const logs = [benchDone, rowsRemoved];
    assert.equal(resumeSlotId(programWorkout, slots, logs), "curls");
  });

  test("null when the rest are done or removed", () => {
    const logs = [benchDone, rowsRemoved, curlsDone];
    assert.equal(resumeSlotId(programWorkout, slots, logs), null);
  });

  test("null for freeform", () => {
    const logs = [freeformDips];
    assert.equal(resumeSlotId(freeformWorkout, [], logs), null);
  });
});

describe("lastLoggedExerciseId", () => {
  test("the exercise with the most recent set", () => {
    // Dips first, then pull-ups, then back to dips for one more set.
    const logs = [
      {
        ...freeformDips,
        sets: [
          { set_number: 1, logged_at: at("18:01") },
          { set_number: 2, logged_at: at("18:02") },
          { set_number: 3, logged_at: at("18:21") },
        ],
      },
      {
        ...freeformPullups,
        sets: [
          { set_number: 1, logged_at: at("18:06") },
          { set_number: 2, logged_at: at("18:07") },
          { set_number: 3, logged_at: at("18:08") },
        ],
      },
    ];
    assert.equal(lastLoggedExerciseId(logs), "we-dips");
  });

  test("not simply the highest position", () => {
    // Pull-ups (position 2) first, then dips (position 1).
    const logs = [
      {
        ...freeformPullups,
        sets: [
          { set_number: 1, logged_at: at("18:01") },
          { set_number: 2, logged_at: at("18:02") },
          { set_number: 3, logged_at: at("18:03") },
        ],
      },
      {
        ...freeformDips,
        sets: [
          { set_number: 1, logged_at: at("18:11") },
          { set_number: 2, logged_at: at("18:12") },
          { set_number: 3, logged_at: at("18:13") },
        ],
      },
    ];
    assert.equal(lastLoggedExerciseId(logs), "we-dips");
  });

  test("not simply the lowest position", () => {
    // Dips (position 1) first, then pull-ups (position 2).
    const logs = [
      {
        ...freeformDips,
        sets: [
          { set_number: 1, logged_at: at("18:01") },
          { set_number: 2, logged_at: at("18:02") },
        ],
      },
      {
        ...freeformPullups,
        sets: [
          { set_number: 1, logged_at: at("18:10") },
          { set_number: 2, logged_at: at("18:11") },
        ],
      },
    ];
    assert.equal(lastLoggedExerciseId(logs), "we-pullups");
  });

  test("null when nothing is logged", () => {
    assert.equal(lastLoggedExerciseId([]), null);
  });

  test("null when every row has no sets", () => {
    // Rows can exist with no sets: added, or removed from today.
    const logs = [
      { ...freeformDips, sets: [] },
      { ...freeformPullups, sets: [] },
    ];
    assert.equal(lastLoggedExerciseId(logs), null);
  });

  test("skips rows with no sets", () => {
    // Dips logged, then pull-ups added but not started yet.
    const logs = [freeformDips, { ...freeformPullups, sets: [] }];
    assert.equal(lastLoggedExerciseId(logs), "we-dips");
  });

  test("doesn't change its inputs", () => {
    // Exercises out of position order, sets out of time order.
    const logs = [
      {
        ...freeformPullups,
        sets: [
          { set_number: 2, logged_at: at("18:12") },
          { set_number: 1, logged_at: at("18:11") },
        ],
      },
      {
        ...freeformDips,
        sets: [
          { set_number: 2, logged_at: at("18:02") },
          { set_number: 1, logged_at: at("18:01") },
        ],
      },
    ];
    const logsCopy = structuredClone(logs);
    lastLoggedExerciseId(logs);
    assert.deepEqual(logs, logsCopy);
  });
});

describe("unfinishedNotice", () => {
  test("nothing unfinished: no notice", () => {
    assert.equal(unfinishedNotice(0), null);
  });

  test("one exercise, singular", () => {
    assert.equal(unfinishedNotice(1), "1 exercise unfinished");
  });

  test("several exercises, plural", () => {
    assert.equal(unfinishedNotice(2), "2 exercises unfinished");
  });
});

describe("discardMessage", () => {
  test("counts sets across every exercise", () => {
    const logs = [benchDone, rowsDone, curlsDone];
    assert.equal(discardMessage(logs), "Delete this workout and its 9 sets?");
  });

  test("one set, singular", () => {
    const logs = [{ ...freeformDips, sets: sets(1) }];
    assert.equal(discardMessage(logs), "Delete this workout and its 1 set?");
  });
});

describe("submitWorkout", () => {
  // Out of position order on purpose.
  const allDone = [curlsDone, benchDone, rowsDone];

  // What the summary shows for Upper 1 when Submit is tapped: bench and
  // rows move up, curls stays at its current target. Also out of order.
  const benchTarget = { id: "we-bench", next_reps: 9, next_weight_lb: 135 };
  const rowsTarget = { id: "we-rows", next_reps: 8, next_weight_lb: 115 };
  const curlsTarget = { id: "we-curls", next_reps: 12, next_weight_lb: 25 };
  const allTargets = [rowsTarget, curlsTarget, benchTarget];

  function submit(workout, logs, targets) {
    return submitWorkout(workout, program, days, logs, targets, now);
  }

  test("marks the workout submitted at the given time", () => {
    const result = submit(programWorkout, allDone, allTargets);
    assert.deepEqual(result.workout, {
      kind: "program",
      status: "submitted",
      day_id: "upper-1",
      submitted_at: now,
    });
  });

  test("uses whatever time it's given", () => {
    const later = at("21:45");
    const result = submitWorkout(
      programWorkout,
      program,
      days,
      allDone,
      allTargets,
      later,
    );
    assert.equal(result.workout.submitted_at, later);
    assert.equal(result.exercise_updates[0].confirmed_at, later);
    assert.equal(result.track_updates[0].moved_at, later);
  });

  test("a program workout moves next day", () => {
    const result = submit(programWorkout, allDone, allTargets);
    assert.deepEqual(result.program_update, {
      id: "p1",
      next_day_id: "lower-1",
    });
  });

  test("confirms every target on its exercise, in position order", () => {
    const result = submit(programWorkout, allDone, allTargets);
    assert.deepEqual(result.exercise_updates, [
      {
        id: "we-bench",
        confirmed_at: now,
        next_reps: 9,
        next_weight_lb: 135,
      },
      {
        id: "we-rows",
        confirmed_at: now,
        next_reps: 8,
        next_weight_lb: 115,
      },
      {
        id: "we-curls",
        confirmed_at: now,
        next_reps: 12,
        next_weight_lb: 25,
      },
    ]);
  });

  test("moves every track, unchanged ones included, in position order", () => {
    const result = submit(programWorkout, allDone, allTargets);
    assert.deepEqual(result.track_updates, [
      {
        id: "track-bench",
        target_reps: 9,
        weight_lb: 135,
        moved_at: now,
      },
      {
        id: "track-rows",
        target_reps: 8,
        weight_lb: 115,
        moved_at: now,
      },
      {
        id: "track-curls",
        target_reps: 12,
        weight_lb: 25,
        moved_at: now,
      },
    ]);
  });

  test("copies AMRAP and Bodyweight targets as empty values", () => {
    // Dips, 3 of 3 sets, AMRAP at Bodyweight.
    const amrapDips = {
      id: "we-dips",
      slot_id: "dips",
      track_id: "track-dips",
      position: 4,
      measurement_type: "reps",
      set_count: 3,
      confirmed_at: null,
      next_reps: null,
      next_weight_lb: null,
      removed_at: null,
      sets: sets(3),
    };
    const dipsTarget = { id: "we-dips", next_reps: null, next_weight_lb: null };
    const result = submit(programWorkout, [amrapDips], [dipsTarget]);
    assert.deepEqual(result.track_updates, [
      {
        id: "track-dips",
        target_reps: null,
        weight_lb: null,
        moved_at: now,
      },
    ]);
  });

  test("an unfinished exercise is still confirmed", () => {
    // Bench 2 of 3: the summary offered the same target again (req 23).
    const logs = [benchPartial, rowsDone];
    const sameBench = { id: "we-bench", next_reps: 8, next_weight_lb: 135 };
    const result = submit(programWorkout, logs, [sameBench, rowsTarget]);
    assert.deepEqual(
      result.track_updates.map((update) => [update.id, update.target_reps]),
      [
        ["track-bench", 8],
        ["track-rows", 8],
      ],
    );
  });

  test("an untouched planned exercise is confirmed too", () => {
    // Rows never logged: listed as unfinished, still gets a target.
    const rowsUntouched = { ...rowsDone, sets: [] };
    const logs = [benchDone, rowsUntouched];
    const result = submit(programWorkout, logs, [benchTarget, rowsTarget]);
    assert.deepEqual(
      result.exercise_updates.map((update) => update.id),
      ["we-bench", "we-rows"],
    );
  });

  test("an off-program day moves nothing", () => {
    const result = submit(offDayWorkout, [benchDone], []);
    assert.equal(result.workout.status, "submitted");
    assert.equal(result.program_update, null);
    assert.deepEqual(result.exercise_updates, []);
    assert.deepEqual(result.track_updates, []);
  });

  test("a freeform workout moves nothing", () => {
    const result = submit(freeformWorkout, [freeformDips], []);
    assert.equal(result.program_update, null);
    assert.deepEqual(result.exercise_updates, []);
    assert.deepEqual(result.track_updates, []);
  });

  test("a freeform workout works with no active program", () => {
    const logs = [freeformDips];
    const result = submitWorkout(freeformWorkout, null, [], logs, [], now);
    assert.equal(result.workout.submitted_at, now);
    assert.equal(result.program_update, null);
  });

  test("throws when a listed exercise has no target", () => {
    // Rows is on the summary, but its target wasn't passed.
    assert.throws(() =>
      submit(programWorkout, allDone, [benchTarget, curlsTarget]),
    );
  });

  test("throws for a target that isn't on the summary", () => {
    const stray = { id: "we-flyes", next_reps: 10, next_weight_lb: 20 };
    assert.throws(() =>
      submit(programWorkout, allDone, [...allTargets, stray]),
    );
  });

  test("throws for the same exercise twice", () => {
    assert.throws(() =>
      submit(programWorkout, allDone, [benchTarget, benchTarget, rowsTarget]),
    );
  });

  test("throws for targets on an off-program day", () => {
    assert.throws(() => submit(offDayWorkout, [benchDone], [benchTarget]));
  });

  test("an exercise whose slot was deleted gets no target", () => {
    // Use case: mid-workout, the user removes rows from the program after
    // logging it. The row keeps its sets but loses its slot, so it has no
    // plan and no target, and leaves tracks alone.
    const rowsSlotDeleted = {
      ...rowsDone,
      slot_id: null,
      track_id: null,
      set_count: null,
    };
    const logs = [benchDone, rowsSlotDeleted];
    const result = submit(programWorkout, logs, [benchTarget]);
    assert.equal(result.workout.status, "submitted");
    assert.deepEqual(
      result.track_updates.map((update) => update.id),
      ["track-bench"],
    );
  });

  test("a timed exercise gets no target", () => {
    // Plank, 2 of 2 timed sets: listed on the summary without a target.
    const plankDone = {
      id: "we-plank",
      slot_id: "plank",
      track_id: "track-plank",
      position: 4,
      measurement_type: "time",
      set_count: 2,
      confirmed_at: null,
      next_reps: null,
      next_weight_lb: null,
      removed_at: null,
      sets: sets(2),
    };
    const logs = [...allDone, plankDone];
    const result = submit(programWorkout, logs, allTargets);
    assert.deepEqual(
      result.track_updates.map((update) => update.id),
      ["track-bench", "track-rows", "track-curls"],
    );
  });

  test("removed and added-for-today exercises get no target", () => {
    // Rows swiped away, cable flyes added for today and logged (req 28, 29).
    const flyes = { ...freeformDips, id: "we-flyes", position: 4 };
    const logs = [benchDone, rowsRemoved, curlsDone, flyes];
    const result = submit(programWorkout, logs, [benchTarget, curlsTarget]);
    assert.deepEqual(
      result.track_updates.map((update) => update.id),
      ["track-bench", "track-curls"],
    );
  });

  test("throws for a workout that's already submitted", () => {
    const done = { ...programWorkout, status: "submitted" };
    assert.throws(() => submit(done, allDone, allTargets));
  });

  test("doesn't change its inputs", () => {
    const workoutCopy = structuredClone(programWorkout);
    const programCopy = structuredClone(program);
    const logsCopy = structuredClone(allDone);
    const targetsCopy = structuredClone(allTargets);
    submit(programWorkout, allDone, allTargets);
    assert.deepEqual(programWorkout, workoutCopy);
    assert.deepEqual(program, programCopy);
    assert.deepEqual(allDone, logsCopy);
    assert.deepEqual(allTargets, targetsCopy);
  });
});

describe("startScreen", () => {
  // Upper/Lower is active; Summer Block is saved but not active.
  const upperLowerActive = { id: "p-upper-lower", is_active: true };
  const summerInactive = { id: "p-summer", is_active: false };

  // Summer Block marked active too, for the case where two programs are
  // active. The database refuses this; the app checks anyway.
  const summerActive = { id: "p-summer", is_active: true };

  // An open program workout, and one that's already been submitted.
  const openWorkout = { kind: "program", status: "open", day_id: "upper-1" };
  const submittedWorkout = {
    kind: "program",
    status: "submitted",
    day_id: "upper-1",
  };

  test("an open workout comes first", () => {
    // Use case: you left the app mid-workout yesterday and open it again.
    assert.equal(
      startScreen(openWorkout, [upperLowerActive, summerInactive]),
      "resume_prompt",
    );
  });

  test("an open workout comes first even with no programs", () => {
    // Use case: you deleted your last program, then started a freeform
    // workout and left the app.
    const freeform = { kind: "freeform", status: "open", day_id: null };
    assert.equal(startScreen(freeform, []), "resume_prompt");
  });

  test("with no open workout, the active program", () => {
    assert.equal(
      startScreen(null, [summerInactive, upperLowerActive]),
      "active_program",
    );
  });

  test("programs saved but none active asks to pick one", () => {
    // Use case: you deleted Upper/Lower, the active program. Summer Block is
    // still saved.
    assert.equal(startScreen(null, [summerInactive]), "pick_program");
  });

  test("no programs at all is the empty state", () => {
    assert.equal(startScreen(null, []), "empty");
  });

  test("throws when the workout isn't open", () => {
    assert.throws(() => startScreen(submittedWorkout, [upperLowerActive]));
  });

  test("throws when two programs are active", () => {
    assert.throws(() => startScreen(null, [upperLowerActive, summerActive]));
  });

  test("doesn't change its inputs", () => {
    const programs = [summerInactive, upperLowerActive];
    const copies = structuredClone([openWorkout, programs]);
    startScreen(openWorkout, programs);
    assert.deepEqual([openWorkout, programs], copies);
  });
});
