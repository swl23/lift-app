/*
 * Tracks: pre-filling a new track in the program editor.
 * Decisions 006, 009, 014; requirements 1, 8, 9.
 *
 * SHAPES (table rows, column names unchanged)
 *   exercise       { id, measurement_type, lowest_weight_lb }
 *                  lowest_weight_lb: null = Bodyweight
 *   track          { exercise_id, rule, rep_min, rep_max, target_reps,
 *                    weight_lb, target_seconds, increment_lb, created_at,
 *                    moved_at }
 *                  created_at, moved_at: Dates. moved_at null = never moved
 *                  by a submitted workout.
 *   past exercise  one workout_exercises row from a submitted workout, with
 *                  that workout's submitted_at and its sets:
 *                  { submitted_at, sets: [{ reps, weight_lb, seconds }] }
 *                  reps set: reps and weight_lb (null = bodyweight)
 *                  time set: seconds
 *                  done set: all three null
 *
 * ---------------------------------------------------------------------------
 *
 * newTrackValues(exercise, tracks, pastExercises)
 *   -> { rule, rep_min, rep_max, target_reps, weight_lb, target_seconds,
 *        increment_lb }
 *
 *   Where it fits: the program editor, when the user adds an exercise to a
 *   day and it gets a new track (req 8; the default, unless the user picks
 *   an existing track to share). The editor shows these values and the
 *   user can change any of them before saving the program.
 *
 *   Inputs:
 *     exercise       the exercise being added
 *     tracks         every track of this exercise, in any program, any
 *                    order; [] when it has none
 *     pastExercises  this exercise's rows from submitted workouts of any
 *                    kind, any order; [] when it's never been logged. The
 *                    open workout's rows are left out.
 *
 *   Output, from the first source that exists (014):
 *     1. Moved track: the track with the latest moved_at. Copies rule,
 *        rep_min, rep_max, target_reps, weight_lb, target_seconds and
 *        increment_lb.
 *     2. Logged sets: the past exercise with the latest submitted_at that
 *        has a set that counts. Done exercises skip this step.
 *          reps: its heaviest set that counts (bodyweight is lightest; ties
 *                go to more reps). rule "single", target_reps = that set's
 *                reps, weight_lb = its weight.
 *          time: its longest set that counts. rule "none",
 *                target_seconds = its seconds.
 *        Everything else null, increment_lb 5.
 *     3. Unmoved track: the track with the latest created_at, copied as
 *        in 1.
 *     4. Nothing: everything null, increment_lb 5. rule is null for reps
 *        (the user picks one), "none" for time and done (their only rule).
 *   Then, for a reps exercise filled from sources 1-3:
 *     weight_lb  raised to lowest_weight_lb when it's below it, or
 *                bodyweight (null) on an exercise that isn't Bodyweight.
 *                Source 4's empty weight stays empty.
 *
 *   Throws: a track belongs to a different exercise.
 *
 * ---------------------------------------------------------------------------
 *
 * Choices:
 *   - A set with 0 reps or 0 seconds doesn't count: it's a failed attempt,
 *     and a target can't be 0. A past exercise whose sets all fail, or
 *     that has none (planned but skipped), is passed over for an earlier
 *     one.
 *   - target_reps from a set is capped at 200, the confirm screen's limit
 *     (req 24).
 *   - The lowest weight can be raised after tracks and sets exist (e.g. you
 *     set the bar to 45 lb later), so the floor applies to every source.
 *   - Sets from off-program and freeform workouts count: they're still
 *     what you lifted.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { newTrackValues } from "./tracks.js";

// EXERCISES

// A barbell lift: the bar is the lowest weight.
const bench = {
  id: "e-bench",
  measurement_type: "reps",
  lowest_weight_lb: 45,
};

// A bodyweight lift that can take added weight.
const pullUp = {
  id: "e-pull-up",
  measurement_type: "reps",
  lowest_weight_lb: null,
};

const plank = {
  id: "e-plank",
  measurement_type: "time",
  lowest_weight_lb: null,
};

const stretching = {
  id: "e-stretching",
  measurement_type: "done",
  lowest_weight_lb: null,
};

// BENCH TRACKS
//
// Upper/Lower's was moved most recently; Summer Block's earlier. The other
// two programs were built but never run.

const upperLowerBench = {
  exercise_id: "e-bench",
  rule: "double",
  rep_min: 6,
  rep_max: 8,
  target_reps: 7,
  weight_lb: 185,
  target_seconds: null,
  increment_lb: 5,
  created_at: new Date("2026-10-01T12:00:00Z"),
  moved_at: new Date("2026-11-20T18:30:00Z"),
};

const summerBench = {
  exercise_id: "e-bench",
  rule: "single",
  rep_min: null,
  rep_max: null,
  target_reps: 5,
  weight_lb: 205,
  target_seconds: null,
  increment_lb: 10,
  created_at: new Date("2026-10-15T12:00:00Z"),
  moved_at: new Date("2026-11-10T18:30:00Z"),
};

// Built on Nov 25, never run.
const newProgramBench = {
  exercise_id: "e-bench",
  rule: "single",
  rep_min: null,
  rep_max: null,
  target_reps: 3,
  weight_lb: 225,
  target_seconds: null,
  increment_lb: 5,
  created_at: new Date("2026-11-25T12:00:00Z"),
  moved_at: null,
};

// Built on Nov 1, never run.
const olderProgramBench = {
  exercise_id: "e-bench",
  rule: "none",
  rep_min: null,
  rep_max: null,
  target_reps: null,
  weight_lb: 135,
  target_seconds: null,
  increment_lb: 5,
  created_at: new Date("2026-11-01T12:00:00Z"),
  moved_at: null,
};

// PAST BENCH WORKOUTS

// Nov 15: three sets at 175.
const benchNov15 = {
  submitted_at: new Date("2026-11-15T18:30:00Z"),
  sets: [
    { reps: 6, weight_lb: 175, seconds: null },
    { reps: 6, weight_lb: 175, seconds: null },
    { reps: 5, weight_lb: 175, seconds: null },
  ],
};

// Nov 22: a top set at 185, then back-off sets at 155.
const benchNov22 = {
  submitted_at: new Date("2026-11-22T18:30:00Z"),
  sets: [
    { reps: 5, weight_lb: 185, seconds: null },
    { reps: 8, weight_lb: 155, seconds: null },
    { reps: 8, weight_lb: 155, seconds: null },
  ],
};

describe("newTrackValues", () => {
  describe("from a moved track", () => {
    test("copies the most recently moved track", () => {
      // Use case: you're adding bench to a new program. Upper/Lower moved
      // its bench track after Summer Block did.
      const tracks = [summerBench, upperLowerBench];
      assert.deepEqual(newTrackValues(bench, tracks, []), {
        rule: "double",
        rep_min: 6,
        rep_max: 8,
        target_reps: 7,
        weight_lb: 185,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("beats logged sets and newer unmoved tracks", () => {
      const tracks = [newProgramBench, summerBench];
      const past = [benchNov22];
      assert.deepEqual(newTrackValues(bench, tracks, past), {
        rule: "single",
        rep_min: null,
        rep_max: null,
        target_reps: 5,
        weight_lb: 205,
        target_seconds: null,
        increment_lb: 10,
      });
    });

    test("raises a weight below the exercise's lowest weight", () => {
      // Use case: the track was set to 40 lb before you set the bar to
      // 45 lb.
      const lightTrack = {
        exercise_id: "e-bench",
        rule: "single",
        rep_min: null,
        rep_max: null,
        target_reps: 10,
        weight_lb: 40,
        target_seconds: null,
        increment_lb: 5,
        created_at: new Date("2026-10-01T12:00:00Z"),
        moved_at: new Date("2026-11-20T18:30:00Z"),
      };
      assert.equal(newTrackValues(bench, [lightTrack], []).weight_lb, 45);
    });

    test("copies a timed track", () => {
      const plankTrack = {
        exercise_id: "e-plank",
        rule: "none",
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: 90,
        increment_lb: 5,
        created_at: new Date("2026-10-01T12:00:00Z"),
        moved_at: new Date("2026-11-20T18:30:00Z"),
      };
      assert.deepEqual(newTrackValues(plank, [plankTrack], []), {
        rule: "none",
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: 90,
        increment_lb: 5,
      });
    });
  });

  describe("from logged sets", () => {
    test("the heaviest set in the most recent workout", () => {
      // Use case: bench is only on a program you never ran, but you've
      // logged it in freeform. Your last session's top set was 185x5.
      const past = [benchNov22, benchNov15];
      assert.deepEqual(newTrackValues(bench, [newProgramBench], past), {
        rule: "single",
        rep_min: null,
        rep_max: null,
        target_reps: 5,
        weight_lb: 185,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("finds the most recent workout in any order", () => {
      const past = [benchNov15, benchNov22];
      assert.equal(newTrackValues(bench, [], past).weight_lb, 185);
    });

    test("a tie on weight goes to more reps", () => {
      const tied = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [
          { reps: 5, weight_lb: 185, seconds: null },
          { reps: 6, weight_lb: 185, seconds: null },
          { reps: 4, weight_lb: 185, seconds: null },
        ],
      };
      assert.equal(newTrackValues(bench, [], [tied]).target_reps, 6);
    });

    test("skips a later workout where bench had no sets", () => {
      // Use case: bench was planned on Nov 26 but you skipped it.
      const skippedNov26 = {
        submitted_at: new Date("2026-11-26T18:30:00Z"),
        sets: [],
      };
      const past = [benchNov22, skippedNov26];
      assert.equal(newTrackValues(bench, [], past).weight_lb, 185);
    });

    test("a set with 0 reps doesn't count", () => {
      // Use case: on Nov 27 you failed a single attempt at 225 and left.
      const failedNov27 = {
        submitted_at: new Date("2026-11-27T18:30:00Z"),
        sets: [{ reps: 0, weight_lb: 225, seconds: null }],
      };
      const past = [benchNov22, failedNov27];
      assert.equal(newTrackValues(bench, [], past).weight_lb, 185);
    });

    test("a failed set isn't the heaviest set", () => {
      // Use case: on Nov 28 you missed 225, then did 185x5 the same day.
      const missThenWorkNov28 = {
        submitted_at: new Date("2026-11-28T18:30:00Z"),
        sets: [
          { reps: 0, weight_lb: 225, seconds: null },
          { reps: 5, weight_lb: 185, seconds: null },
        ],
      };
      const values = newTrackValues(bench, [], [missThenWorkNov28]);
      assert.equal(values.weight_lb, 185);
      assert.equal(values.target_reps, 5);
    });

    test("caps the rep target at 200", () => {
      const pushUp = {
        id: "e-push-up",
        measurement_type: "reps",
        lowest_weight_lb: null,
      };
      const challenge = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: 230, weight_lb: null, seconds: null }],
      };
      assert.equal(newTrackValues(pushUp, [], [challenge]).target_reps, 200);
    });

    test("bodyweight is lighter than any added weight", () => {
      const pullUps = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [
          { reps: 10, weight_lb: null, seconds: null },
          { reps: 6, weight_lb: 25, seconds: null },
        ],
      };
      const values = newTrackValues(pullUp, [], [pullUps]);
      assert.equal(values.weight_lb, 25);
      assert.equal(values.target_reps, 6);
    });

    test("all bodyweight sets stay bodyweight", () => {
      const pullUps = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [
          { reps: 8, weight_lb: null, seconds: null },
          { reps: 10, weight_lb: null, seconds: null },
        ],
      };
      assert.deepEqual(newTrackValues(pullUp, [], [pullUps]), {
        rule: "single",
        rep_min: null,
        rep_max: null,
        target_reps: 10,
        weight_lb: null,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("raises a set below the exercise's lowest weight", () => {
      // Use case: you logged an empty 35 lb bar before you set the
      // lowest weight to 45 lb.
      const lightBar = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: 10, weight_lb: 35, seconds: null }],
      };
      assert.equal(newTrackValues(bench, [], [lightBar]).weight_lb, 45);
    });

    test("raises bodyweight sets on an exercise with a lowest weight", () => {
      // Use case: you logged dips as bodyweight, then set their lowest
      // weight to 10 lb for a weighted belt.
      const dips = {
        id: "e-dips",
        measurement_type: "reps",
        lowest_weight_lb: 10,
      };
      const bodyweightDips = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: 12, weight_lb: null, seconds: null }],
      };
      assert.equal(newTrackValues(dips, [], [bodyweightDips]).weight_lb, 10);
    });

    test("a time exercise uses its longest set", () => {
      const planks = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [
          { reps: null, weight_lb: null, seconds: 60 },
          { reps: null, weight_lb: null, seconds: 75 },
          { reps: null, weight_lb: null, seconds: 45 },
        ],
      };
      assert.deepEqual(newTrackValues(plank, [], [planks]), {
        rule: "none",
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: 75,
        increment_lb: 5,
      });
    });

    test("a set of 0 seconds doesn't count", () => {
      const failedPlank = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: null, weight_lb: null, seconds: 0 }],
      };
      assert.equal(
        newTrackValues(plank, [], [failedPlank]).target_seconds,
        null,
      );
    });

    test("a done exercise ignores its sets", () => {
      const stretched = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: null, weight_lb: null, seconds: null }],
      };
      assert.deepEqual(newTrackValues(stretching, [], [stretched]), {
        rule: "none",
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: null,
        increment_lb: 5,
      });
    });
  });

  describe("from an unmoved track", () => {
    test("copies the most recently created one", () => {
      // Use case: bench is on two programs you built but never ran, and
      // you've never logged it.
      const tracks = [olderProgramBench, newProgramBench];
      assert.deepEqual(newTrackValues(bench, tracks, []), {
        rule: "single",
        rep_min: null,
        rep_max: null,
        target_reps: 3,
        weight_lb: 225,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("is used when every logged set failed", () => {
      const failedNov27 = {
        submitted_at: new Date("2026-11-27T18:30:00Z"),
        sets: [{ reps: 0, weight_lb: 225, seconds: null }],
      };
      const values = newTrackValues(bench, [olderProgramBench], [failedNov27]);
      assert.equal(values.rule, "none");
      assert.equal(values.weight_lb, 135);
    });
  });

  describe("from nothing", () => {
    test("a reps exercise starts empty, with no rule picked", () => {
      // Use case: you just created bench and are adding it to a program.
      // The weight stays empty, not the 45 lb bar: there's nothing to copy.
      assert.deepEqual(newTrackValues(bench, [], []), {
        rule: null,
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("a time exercise starts empty, on its only rule", () => {
      assert.deepEqual(newTrackValues(plank, [], []), {
        rule: "none",
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("a done exercise starts empty, on its only rule", () => {
      assert.deepEqual(newTrackValues(stretching, [], []), {
        rule: "none",
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: null,
        increment_lb: 5,
      });
    });
  });

  test("throws for a track from another exercise", () => {
    // Use case: a bug passes Upper/Lower's squat track with bench's.
    const squatTrack = {
      exercise_id: "e-squat",
      rule: "double",
      rep_min: 5,
      rep_max: 8,
      target_reps: 5,
      weight_lb: 225,
      target_seconds: null,
      increment_lb: 10,
      created_at: new Date("2026-10-01T12:00:00Z"),
      moved_at: new Date("2026-11-20T18:30:00Z"),
    };
    assert.throws(() => newTrackValues(bench, [squatTrack], []));
  });

  test("doesn't change its inputs", () => {
    const tracks = [summerBench, newProgramBench];
    const past = [benchNov15, benchNov22];
    const copies = structuredClone([bench, tracks, past]);
    newTrackValues(bench, tracks, past);
    assert.deepEqual([bench, tracks, past], copies);
  });
});
