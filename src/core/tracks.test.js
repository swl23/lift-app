/*
 * Tracks: pre-filling and checking a track in the program editor.
 * Decisions 006, 009, 014, 018; requirements 1, 7, 8, 9, 29.
 *
 * SHAPES (table rows, column names unchanged)
 *   exercise       { id, measurement_type, equipment, base_weight_lb,
 *                    plate_sides }
 *                  The weight floor comes from weightLimits in
 *                  equipment.js: the bar or a counted sled, else none.
 *                  Bodyweight and plates-only machines allow no weight.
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
 *   Then, for a reps exercise from any source:
 *     weight_lb  set to the floor (the bar or a counted sled) when it's
 *                below it or empty. So a brand-new barbell lift starts at
 *                the bar, shown in the field for the user to change. A
 *                stack or dumbbell lift with nothing to copy stays empty,
 *                and the user types a starting weight (018).
 *
 *   Throws: a track belongs to a different exercise.
 *
 * ---------------------------------------------------------------------------
 *
 * trackErrors(exercise, draft) -> [string]
 *
 *   Where it fits: the program editor's track fields, for a new track or an
 *   existing one, and the "Add to program day" form mid-workout, which is
 *   the same form (req 29). Save stays disabled, and each error is shown on
 *   its field, until this returns [] for every track being saved.
 *
 *   Inputs:
 *     exercise  the track's exercise
 *     draft     what the track fields hold, in newTrackValues' shape:
 *               { rule, rep_min, rep_max, target_reps, weight_lb,
 *                 target_seconds, increment_lb }
 *               Each is a number, or null when empty (weight_lb null =
 *               Bodyweight, target_reps null = AMRAP, target_seconds null =
 *               open-ended). A typed entry that isn't a number is NaN.
 *               rule: "single" | "double" | "none" | null (not picked)
 *
 *   Fields each rule uses. The form hides the rest, and this ignores them:
 *     reps, rule null:  weight_lb
 *     reps, "single":   target_reps, weight_lb, increment_lb
 *     reps, "double":   rep_min, rep_max, target_reps, weight_lb,
 *                       increment_lb
 *     reps, "none":     target_reps, weight_lb
 *     time:             target_seconds
 *     done:             nothing
 *
 *   Output: the problems, in this order, or [] when it can be saved. Each
 *   field gives at most one.
 *     "rule_missing"            a reps exercise with rule null
 *     "rep_range_missing"       double, rep_min or rep_max empty
 *     "rep_range_invalid"       double, rep_min or rep_max isn't a whole
 *                               number from 1 to 200 (NaN included)
 *     "rep_range_backwards"     double, rep_max below rep_min
 *     "target_reps_missing"     single or double, target_reps empty
 *     "target_reps_invalid"     target_reps filled but not a whole number
 *                               from 1 to 200
 *     "weight_missing"          weight_lb empty on an exercise that
 *                               doesn't allow no weight (anything but
 *                               bodyweight and plates-only machines)
 *     "weight_invalid"          weight_lb is NaN, 0 or less, 10,000 or
 *                               more, or has more than 2 decimal places
 *     "weight_below_lowest"     weight_lb below the bar or counted sled
 *     "increment_invalid"       single or double, increment_lb empty, NaN,
 *                               0 or less, 10,000 or more, or more than 2
 *                               decimal places
 *     "target_seconds_invalid"  time, target_seconds filled but not a
 *                               whole number of 1 or more
 *
 *   Throws: an unknown rule, or a rule other than "none" on a time or done
 *   exercise. The form only offers valid rules, so either is a bug.
 *
 * ---------------------------------------------------------------------------
 *
 * trackRow(exercise, draft)
 *   -> { rule, rep_min, rep_max, target_reps, weight_lb, target_seconds,
 *        increment_lb }
 *
 *   Where it fits: Save in the program editor. Turns a draft into the
 *   tracks columns to insert or update (the editor adds ids, program_id
 *   and measurement_type).
 *
 *   Input: an exercise, and a draft with no errors.
 *
 *   Output: the fields the rule uses (see trackErrors), as given. Every
 *   field it doesn't use is null, except increment_lb, which is 5 (the
 *   database requires one, and 5 is the default). rule is as given.
 *
 *   Throws: trackErrors(exercise, draft) isn't empty.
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
 *   - Logged sets aren't held to the floor (009), so a set on a lighter
 *     bar can be below it. The floor applies to every source.
 *   - Sets from off-program and freeform workouts count: they're still
 *     what you lifted.
 *   - A double track's rep target isn't limited to its range. The confirm
 *     screen can save one outside it (009, req 24), so an existing track
 *     may already hold one, and the editor must open it without errors.
 *   - When the user picks double and fills in the range, the screen puts
 *     rep_min in an empty rep target field, and the user can change it.
 *     That's the screen's job; nothing here fills it.
 *   - The floor applies to existing tracks too. A track left below it shows
 *     "weight_below_lowest" the next time it's edited (009: the floor
 *     applies to the next change).
 *   - Rep range ends use the confirm screen's 1–200 limit (req 24).
 *   - The slot's set count isn't part of the track. The database already
 *     refuses a set count below 1.
 */

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { newTrackValues, trackErrors, trackRow } from "./tracks.js";

// EXERCISES

// A barbell lift: the 45 lb bar is the floor.
const bench = {
  id: "e-bench",
  measurement_type: "reps",
  equipment: "barbell",
  base_weight_lb: 45,
  plate_sides: null,
};

// A bodyweight lift that can take added weight.
const pullUp = {
  id: "e-pull-up",
  measurement_type: "reps",
  equipment: "bodyweight",
  base_weight_lb: null,
  plate_sides: null,
};

// A weight stack: anything above 0, never empty.
const cableRow = {
  id: "e-cable-row",
  measurement_type: "reps",
  equipment: "stack",
  base_weight_lb: null,
  plate_sides: null,
};

// A plate machine counted by plates only: no plates is allowed.
const hackSquat = {
  id: "e-hack-squat",
  measurement_type: "reps",
  equipment: "plate_machine",
  base_weight_lb: null,
  plate_sides: 2,
};

const plank = {
  id: "e-plank",
  measurement_type: "time",
  equipment: null,
  base_weight_lb: null,
  plate_sides: null,
};

const stretching = {
  id: "e-stretching",
  measurement_type: "done",
  equipment: null,
  base_weight_lb: null,
  plate_sides: null,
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

    test("raises a weight below the bar", () => {
      // Use case: older data holds a 40 lb target on a 45 lb bar.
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
        equipment: "bodyweight",
        base_weight_lb: null,
        plate_sides: null,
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

    test("raises a set below the bar", () => {
      // Use case: one day you logged an empty 35 lb bar, lighter than the
      // 45 lb bar the exercise is set up with.
      const lightBar = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: 10, weight_lb: 35, seconds: null }],
      };
      assert.equal(newTrackValues(bench, [], [lightBar]).weight_lb, 45);
    });

    test("keeps a no-plates set on a plates-only machine", () => {
      // Use case: you warmed up on the empty hack squat sled.
      const emptySled = {
        submitted_at: new Date("2026-11-22T18:30:00Z"),
        sets: [{ reps: 12, weight_lb: null, seconds: null }],
      };
      assert.equal(newTrackValues(hackSquat, [], [emptySled]).weight_lb, null);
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
    test("a barbell lift starts at the bar, with no rule", () => {
      // Use case: you just created bench and are adding it to a program.
      // There's nothing to copy, so the weight starts at the 45 lb bar.
      assert.deepEqual(newTrackValues(bench, [], []), {
        rule: null,
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: 45,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("a bodyweight lift starts at bodyweight, with no rule", () => {
      assert.deepEqual(newTrackValues(pullUp, [], []), {
        rule: null,
        rep_min: null,
        rep_max: null,
        target_reps: null,
        weight_lb: null,
        target_seconds: null,
        increment_lb: 5,
      });
    });

    test("a stack lift starts with no weight, for the user to type", () => {
      // Use case: you just created cable row. There's no floor to start
      // from, so the field is empty and the program can't be saved until
      // you type a starting weight (018).
      assert.deepEqual(newTrackValues(cableRow, [], []), {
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

// TRACK DRAFTS
//
// What the program editor's track fields hold when the user taps Save. Each
// one is valid; tests change one field at a time.

// Bench on double progression: 6–8 reps at 185, starting at the bottom.
const benchDoubleDraft = {
  rule: "double",
  rep_min: 6,
  rep_max: 8,
  target_reps: 6,
  weight_lb: 185,
  target_seconds: null,
  increment_lb: 5,
};

// Bench on single progression: 5 reps at 205, adding 10 lb.
const benchSingleDraft = {
  rule: "single",
  rep_min: null,
  rep_max: null,
  target_reps: 5,
  weight_lb: 205,
  target_seconds: null,
  increment_lb: 10,
};

// Pull-ups as many reps as possible at bodyweight, never moving.
const pullUpAmrapDraft = {
  rule: "none",
  rep_min: null,
  rep_max: null,
  target_reps: null,
  weight_lb: null,
  target_seconds: null,
  increment_lb: 5,
};

// A 90-second plank.
const plankDraft = {
  rule: "none",
  rep_min: null,
  rep_max: null,
  target_reps: null,
  weight_lb: null,
  target_seconds: 90,
  increment_lb: 5,
};

// Stretching: nothing to set beyond the slot's set count.
const stretchingDraft = {
  rule: "none",
  rep_min: null,
  rep_max: null,
  target_reps: null,
  weight_lb: null,
  target_seconds: null,
  increment_lb: 5,
};

describe("trackErrors", () => {
  describe("valid drafts", () => {
    test("a double track", () => {
      assert.deepEqual(trackErrors(bench, benchDoubleDraft), []);
    });

    test("a single track", () => {
      assert.deepEqual(trackErrors(bench, benchSingleDraft), []);
    });

    test("an AMRAP bodyweight track", () => {
      assert.deepEqual(trackErrors(pullUp, pullUpAmrapDraft), []);
    });

    test("a fixed target that never moves", () => {
      // Use case: pull-ups, 3 sets of 10 at bodyweight, always.
      const draft = { ...pullUpAmrapDraft, target_reps: 10 };
      assert.deepEqual(trackErrors(pullUp, draft), []);
    });

    test("added weight on a bodyweight lift", () => {
      const draft = { ...pullUpAmrapDraft, weight_lb: 25 };
      assert.deepEqual(trackErrors(pullUp, draft), []);
    });

    test("a weight exactly at the bar", () => {
      const draft = { ...benchSingleDraft, weight_lb: 45 };
      assert.deepEqual(trackErrors(bench, draft), []);
    });

    test("odd weights up to 2 decimal places", () => {
      // Use case: small plates on a machine.
      const draft = {
        ...benchSingleDraft,
        weight_lb: 46.25,
        increment_lb: 1.25,
      };
      assert.deepEqual(trackErrors(bench, draft), []);
    });

    test("a double target outside its range", () => {
      // Use case: you confirmed 9 reps on a 6–8 track (009 allows it), and
      // now you open the track in the editor.
      const above = { ...benchDoubleDraft, target_reps: 9 };
      const below = { ...benchDoubleDraft, target_reps: 4 };
      assert.deepEqual(trackErrors(bench, above), []);
      assert.deepEqual(trackErrors(bench, below), []);
    });

    test("a range of one rep count", () => {
      const draft = {
        ...benchDoubleDraft,
        rep_min: 8,
        rep_max: 8,
        target_reps: 8,
      };
      assert.deepEqual(trackErrors(bench, draft), []);
    });

    test("a timed track, and an open-ended one", () => {
      const openEnded = { ...plankDraft, target_seconds: null };
      assert.deepEqual(trackErrors(plank, plankDraft), []);
      assert.deepEqual(trackErrors(plank, openEnded), []);
    });

    test("a done track", () => {
      assert.deepEqual(trackErrors(stretching, stretchingDraft), []);
    });
  });

  describe("fields the rule doesn't use are ignored", () => {
    test("a single track still holding a range", () => {
      // Use case: you typed 6–8 for double, then switched to single.
      const draft = { ...benchSingleDraft, rep_min: 8, rep_max: 6 };
      assert.deepEqual(trackErrors(bench, draft), []);
    });

    test("a none track with a bad increment", () => {
      const draft = { ...pullUpAmrapDraft, increment_lb: NaN };
      assert.deepEqual(trackErrors(pullUp, draft), []);
    });

    test("a timed track with reps and weight", () => {
      const draft = { ...plankDraft, target_reps: 0, weight_lb: NaN };
      assert.deepEqual(trackErrors(plank, draft), []);
    });

    test("a done track with seconds", () => {
      const draft = { ...stretchingDraft, target_seconds: 0 };
      assert.deepEqual(trackErrors(stretching, draft), []);
    });
  });

  describe("rule", () => {
    test("a reps track needs a rule", () => {
      // Use case: a brand-new bench track (nothing to pre-fill from).
      const draft = { ...benchSingleDraft, rule: null, weight_lb: 45 };
      assert.deepEqual(trackErrors(bench, draft), ["rule_missing"]);
    });

    test("with no rule, only the weight is also checked", () => {
      const draft = {
        rule: null,
        rep_min: 0,
        rep_max: null,
        target_reps: 0,
        weight_lb: 30,
        target_seconds: null,
        increment_lb: 0,
      };
      assert.deepEqual(trackErrors(bench, draft), [
        "rule_missing",
        "weight_below_lowest",
      ]);
    });
  });

  describe("rep range (double)", () => {
    test("both ends are needed", () => {
      const noMax = { ...benchDoubleDraft, rep_max: null };
      const noMin = { ...benchDoubleDraft, rep_min: null };
      assert.deepEqual(trackErrors(bench, noMax), ["rep_range_missing"]);
      assert.deepEqual(trackErrors(bench, noMin), ["rep_range_missing"]);
    });

    test("ends are whole numbers from 1 to 200", () => {
      for (const rep_min of [0, 6.5, NaN]) {
        const draft = { ...benchDoubleDraft, rep_min };
        assert.deepEqual(trackErrors(bench, draft), ["rep_range_invalid"]);
      }
      for (const rep_max of [201, 7.5, NaN]) {
        const draft = { ...benchDoubleDraft, rep_max };
        assert.deepEqual(trackErrors(bench, draft), ["rep_range_invalid"]);
      }
    });

    test("the top can't be below the bottom", () => {
      const draft = { ...benchDoubleDraft, rep_min: 8, rep_max: 6 };
      assert.deepEqual(trackErrors(bench, draft), ["rep_range_backwards"]);
    });
  });

  describe("rep target", () => {
    test("single and double need one", () => {
      const single = { ...benchSingleDraft, target_reps: null };
      const double = { ...benchDoubleDraft, target_reps: null };
      assert.deepEqual(trackErrors(bench, single), ["target_reps_missing"]);
      assert.deepEqual(trackErrors(bench, double), ["target_reps_missing"]);
    });

    test("is a whole number from 1 to 200", () => {
      for (const target_reps of [0, 201, 5.5, NaN]) {
        const draft = { ...benchSingleDraft, target_reps };
        assert.deepEqual(trackErrors(bench, draft), ["target_reps_invalid"]);
      }
    });

    test("is checked on a none track when filled", () => {
      const draft = { ...pullUpAmrapDraft, target_reps: 0 };
      assert.deepEqual(trackErrors(pullUp, draft), ["target_reps_invalid"]);
    });
  });

  describe("weight", () => {
    test("a barbell lift can't be Bodyweight", () => {
      // Use case: you cleared the weight field on bench.
      const draft = { ...benchSingleDraft, weight_lb: null };
      assert.deepEqual(trackErrors(bench, draft), ["weight_missing"]);
    });

    test("a stack lift needs a weight", () => {
      const draft = { ...benchSingleDraft, weight_lb: null };
      assert.deepEqual(trackErrors(cableRow, draft), ["weight_missing"]);
    });

    test("a stack lift takes any weight above 0", () => {
      const draft = { ...benchSingleDraft, weight_lb: 1.25 };
      assert.deepEqual(trackErrors(cableRow, draft), []);
    });

    test("a plates-only machine can have no plates", () => {
      const draft = { ...benchSingleDraft, weight_lb: null };
      assert.deepEqual(trackErrors(hackSquat, draft), []);
    });

    test("can't go below the bar", () => {
      // Use case: you typed 40 on a lift with a 45 lb bar.
      const draft = { ...benchSingleDraft, weight_lb: 40 };
      assert.deepEqual(trackErrors(bench, draft), ["weight_below_lowest"]);
    });

    test("is above 0, under 10,000 and at most 2 decimal places", () => {
      for (const weight_lb of [0, -5, 10000, 42.555, NaN]) {
        const draft = { ...pullUpAmrapDraft, weight_lb };
        assert.deepEqual(trackErrors(pullUp, draft), ["weight_invalid"]);
      }
    });

    test("an invalid weight isn't also below the bar", () => {
      const draft = { ...benchSingleDraft, weight_lb: -5 };
      assert.deepEqual(trackErrors(bench, draft), ["weight_invalid"]);
    });
  });

  describe("increment", () => {
    test("single and double need a valid one", () => {
      for (const increment_lb of [null, 0, -5, 10000, 2.555, NaN]) {
        const single = { ...benchSingleDraft, increment_lb };
        const double = { ...benchDoubleDraft, increment_lb };
        assert.deepEqual(trackErrors(bench, single), ["increment_invalid"]);
        assert.deepEqual(trackErrors(bench, double), ["increment_invalid"]);
      }
    });
  });

  describe("target seconds", () => {
    test("is a whole number of 1 or more when filled", () => {
      for (const target_seconds of [0, -30, 45.5, NaN]) {
        const draft = { ...plankDraft, target_seconds };
        assert.deepEqual(trackErrors(plank, draft), ["target_seconds_invalid"]);
      }
    });
  });

  test("lists several problems in field order", () => {
    // Use case: you picked double on bench and cleared everything else.
    const draft = {
      rule: "double",
      rep_min: 6,
      rep_max: null,
      target_reps: null,
      weight_lb: null,
      target_seconds: null,
      increment_lb: 0,
    };
    assert.deepEqual(trackErrors(bench, draft), [
      "rep_range_missing",
      "target_reps_missing",
      "weight_missing",
      "increment_invalid",
    ]);
  });

  describe("throws", () => {
    test("for an unknown rule", () => {
      const draft = { ...benchSingleDraft, rule: "triple" };
      assert.throws(() => trackErrors(bench, draft));
    });

    test("for a rule other than none on a time exercise", () => {
      const draft = { ...plankDraft, rule: "double" };
      assert.throws(() => trackErrors(plank, draft));
    });

    test("for a rule other than none on a done exercise", () => {
      const draft = { ...stretchingDraft, rule: "single" };
      assert.throws(() => trackErrors(stretching, draft));
    });

    test("for a missing rule on a time exercise", () => {
      const draft = { ...plankDraft, rule: null };
      assert.throws(() => trackErrors(plank, draft));
    });
  });

  test("doesn't change its inputs", () => {
    const draft = { ...benchDoubleDraft, rep_max: null, weight_lb: 30 };
    const copies = structuredClone([bench, draft]);
    trackErrors(bench, draft);
    assert.deepEqual([bench, draft], copies);
  });
});

describe("trackRow", () => {
  test("a double track is saved as given", () => {
    assert.deepEqual(trackRow(bench, benchDoubleDraft), {
      rule: "double",
      rep_min: 6,
      rep_max: 8,
      target_reps: 6,
      weight_lb: 185,
      target_seconds: null,
      increment_lb: 5,
    });
  });

  test("a single track drops a leftover range", () => {
    const draft = { ...benchSingleDraft, rep_min: 6, rep_max: 8 };
    assert.deepEqual(trackRow(bench, draft), {
      rule: "single",
      rep_min: null,
      rep_max: null,
      target_reps: 5,
      weight_lb: 205,
      target_seconds: null,
      increment_lb: 10,
    });
  });

  test("a none track drops its range and resets the increment", () => {
    const draft = {
      rule: "none",
      rep_min: 6,
      rep_max: 8,
      target_reps: 10,
      weight_lb: 25,
      target_seconds: null,
      increment_lb: 10,
    };
    assert.deepEqual(trackRow(pullUp, draft), {
      rule: "none",
      rep_min: null,
      rep_max: null,
      target_reps: 10,
      weight_lb: 25,
      target_seconds: null,
      increment_lb: 5,
    });
  });

  test("a timed track keeps only its seconds", () => {
    const draft = {
      ...plankDraft,
      target_reps: 10,
      weight_lb: 25,
      increment_lb: 10,
    };
    assert.deepEqual(trackRow(plank, draft), {
      rule: "none",
      rep_min: null,
      rep_max: null,
      target_reps: null,
      weight_lb: null,
      target_seconds: 90,
      increment_lb: 5,
    });
  });

  test("a done track keeps nothing", () => {
    const draft = { ...stretchingDraft, target_seconds: 60, increment_lb: 10 };
    assert.deepEqual(trackRow(stretching, draft), {
      rule: "none",
      rep_min: null,
      rep_max: null,
      target_reps: null,
      weight_lb: null,
      target_seconds: null,
      increment_lb: 5,
    });
  });

  test("throws for a draft with errors", () => {
    const draft = { ...benchSingleDraft, weight_lb: 40 };
    assert.throws(() => trackRow(bench, draft));
  });

  test("doesn't change its inputs", () => {
    const draft = { ...benchSingleDraft, rep_min: 6, rep_max: 8 };
    const copies = structuredClone([bench, draft]);
    trackRow(bench, draft);
    assert.deepEqual([bench, draft], copies);
  });
});
