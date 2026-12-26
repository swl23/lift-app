/*
 * Finish summary rules: the − / + buttons, typed values, which exercises get
 * a row, and the change chips. Decisions 009 (and its amendments) and 018;
 * requirements 1, 15, 21, 23, 24.
 *
 * Weights are numbers in lb; null = no weight (Bodyweight, or no plates), as
 * in the tables. `limits` is what weightLimits in equipment.js returns for the
 * exercise: { lowest_lb, allows_empty, step_lb }.
 *   lowest_lb: the floor for targets (the bar, a counted sled), or null when
 *     there's none above 0.
 *   allows_empty: whether no weight is a valid target (bodyweight, plates
 *     only).
 *   step_lb: how far − and + move.
 *
 * stepWeight(weight_lb, direction, limits) -> weight_lb
 *   direction "up" or "down". Moves exactly one step from the current value,
 *   even an odd one (46.25 -> 48.75).
 *   - Up: no weight -> one step. No upper limit, except the database's: a step
 *     that would reach 10,000 lb or more does nothing.
 *   - Down, with a floor: stops at the floor (47 -> 45 on a 45 lb bar, never
 *     no weight). A value already below the floor (the floor was raised
 *     later) doesn't move down.
 *   - Down, when no weight is allowed: from one step or less -> no weight. No
 *     weight stays no weight.
 *   - Down, with neither (stacks, dumbbells): stops above 0. A step that would
 *     reach 0 or below does nothing.
 *
 * stepReps(reps, direction) -> reps
 *   Moves 1, between 1 and 200, ignoring the rep range.
 *
 * parseWeight(text, limits, previous) -> weight_lb
 *   A typed weight. Spaces around it are ignored. Accepted: a number with at
 *   most 2 decimal places (".5" is 0.5), above 0, under 10,000, and at least
 *   the floor when the floor is a number. Anything else returns `previous`
 *   unchanged, including an empty entry. Bodyweight is reached with −, not
 *   by typing.
 *
 * parseReps(text, previous) -> reps
 *   A typed whole number from 1 to 200, spaces ignored. Anything else returns
 *   `previous`.
 *
 * summaryRows(workout, workoutExercises)
 *   -> [{ id, sets_logged, set_count, unfinished, has_target }]
 *   Where it fits: the Finish summary (req 15, 21, 23). It decides which
 *   exercises get a row, which carry the amber unfinished tag, and which get
 *   next time's target. The screen counts the unfinished rows for the notice
 *   at the top (unfinishedNotice in workout.js), and submitWorkout uses
 *   has_target to check it got every target.
 *   workout           { kind }  'program', 'off_program_day' or 'freeform'
 *   workoutExercises  [{ id, position, measurement_type, track_id,
 *                        set_count, removed_at, sets }], any order
 *                     set_count and track_id are the slot's (null when there's
 *                     no slot: freeform, added for today, slot deleted);
 *                     removed_at is filled when removed from today (req 28);
 *                     sets is the exercise's logged sets
 *   Output, one row per listed exercise, in workout position order:
 *   - Listed: not removed from today, and planned (set_count isn't null) or
 *     at least one set logged. A planned exercise with no sets is listed.
 *   - sets_logged: how many sets are logged; set_count: copied (or null).
 *   - unfinished: planned, and fewer sets logged than set_count.
 *   - has_target: a program workout's reps exercise (AMRAP included) with a
 *     track. Timed and done exercises, and every exercise in an off-program
 *     or freeform workout, have none.
 *
 * changeLabels(track, next) -> [text]
 *   Where it fits: the chip on the right of a summary row with a target. The
 *   screen shows "Stay" for [] and otherwise one line per label.
 *   track  { weight_lb, target_reps, rep_min }  the target before this
 *          workout (weight_lb null = Bodyweight, target_reps null = AMRAP)
 *   next   { next_weight_lb, next_reps }  the target on the summary now:
 *          the suggestion, or what the user changed it to
 *   Output, weight first:
 *   - Weight changed: "180 lb (+5)", "42.5 lb (−2.5)", or "Bodyweight
 *     (−2.5)" when it went back to Bodyweight (counted as 0).
 *   - Reps changed: "9 reps (+1)", "1 rep (−1)". "10 reps (reset)" instead
 *     when the weight went up and reps dropped to rep_min.
 *   - Nothing changed: [].
 *   The minus is a real minus sign (−), not a hyphen.
 *
 * Choices:
 *   - Results are rounded to 2 decimal places, so floating point drift
 *     (1.07 + 2.5 = 3.5700000000000003) never reaches the screen or the
 *     database's numeric(6, 2).
 *   - The floor limits targets only. Logged sets aren't checked here (009).
 *   - An unfinished exercise is still listed, with the same target again
 *     (suggestNextTarget already returns that) and still editable.
 *   - Extra sets past the plan still count as finished.
 *   - An exercise added for today (or whose slot was deleted) with no sets
 *     isn't listed: it has no plan and nothing to show.
 *   - Pure functions: inputs are never changed.
 */

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import {
  stepWeight,
  stepReps,
  parseWeight,
  parseReps,
  summaryRows,
  changeLabels,
} from "./confirmScreen.js";

// A 45 lb bar, with 1.25 lb plates making 2.5 lb steps.
const BAR = { lowest_lb: 45, allows_empty: false, step_lb: 2.5 };
// Dips: no weight is a valid target.
const BODYWEIGHT = { lowest_lb: null, allows_empty: true, step_lb: 2.5 };
// A cable or dumbbell lift: anything above 0.
const STACK = { lowest_lb: null, allows_empty: false, step_lb: 2.5 };
// A 45 lb bar with 2.5 lb plates on both sides: 5 lb steps.
const BAR_BY_5 = { lowest_lb: 45, allows_empty: false, step_lb: 5 };
// A plates-only machine with 2.5 lb plates on both sides.
const PLATES_ONLY = { lowest_lb: null, allows_empty: true, step_lb: 5 };

describe("stepWeight: up", () => {
  test("adds 2.5 lb", () => {
    assert.equal(stepWeight(135, "up", BAR), 137.5);
  });

  test("adds exactly 2.5 to an odd weight", () => {
    assert.equal(stepWeight(46.25, "up", BAR), 48.75);
  });

  test("Bodyweight goes to 2.5 lb", () => {
    assert.equal(stepWeight(null, "up", BODYWEIGHT), 2.5);
  });

  test("a value below a raised floor still goes up by 2.5", () => {
    assert.equal(stepWeight(40, "up", BAR), 42.5);
  });

  test("does nothing at the database's limit", () => {
    assert.equal(stepWeight(9998, "up", BAR), 9998);
  });

  test("rounds away floating point drift", () => {
    assert.equal(stepWeight(1.07, "up", BODYWEIGHT), 3.57);
  });
});

describe("stepWeight: down with a weight floor", () => {
  test("takes off 2.5 lb", () => {
    assert.equal(stepWeight(135, "down", BAR), 132.5);
  });

  test("takes exactly 2.5 off an odd weight", () => {
    assert.equal(stepWeight(48.75, "down", BAR), 46.25);
  });

  test("stops at the floor instead of going under it", () => {
    assert.equal(stepWeight(46, "down", BAR), 45);
  });

  test("stays at the floor", () => {
    assert.equal(stepWeight(45, "down", BAR), 45);
  });

  test("a value already below a raised floor doesn't move down", () => {
    assert.equal(stepWeight(40, "down", BAR), 40);
  });

  test("a small value below a raised floor doesn't jump up to it", () => {
    assert.equal(stepWeight(2, "down", BAR), 2);
  });

  test("rounds away floating point drift", () => {
    const floorOf1 = { lowest_lb: 1, allows_empty: false, step_lb: 2.5 };
    assert.equal(stepWeight(3.57, "down", floorOf1), 1.07);
  });
});

describe("stepWeight: down on a stack or dumbbells (above 0)", () => {
  test("takes off 2.5 lb", () => {
    assert.equal(stepWeight(10, "down", STACK), 7.5);
  });

  test("an odd weight can land under 2.5", () => {
    assert.equal(stepWeight(3.75, "down", STACK), 1.25);
  });

  test("2.5 lb stays, never no weight", () => {
    assert.equal(stepWeight(2.5, "down", STACK), 2.5);
  });

  test("a typed weight under one step stays", () => {
    assert.equal(stepWeight(1.25, "down", STACK), 1.25);
  });
});

describe("stepWeight: the step follows the plates", () => {
  test("adds and takes off 5 lb", () => {
    assert.equal(stepWeight(135, "up", BAR_BY_5), 140);
    assert.equal(stepWeight(135, "down", BAR_BY_5), 130);
  });

  test("stops at the bar", () => {
    assert.equal(stepWeight(47.5, "down", BAR_BY_5), 45);
  });

  test("plates only: no plates goes to one step, and back", () => {
    assert.equal(stepWeight(null, "up", PLATES_ONLY), 5);
    assert.equal(stepWeight(5, "down", PLATES_ONLY), null);
  });
});

describe("stepWeight: down when no weight is allowed", () => {
  test("takes off 2.5 lb above 2.5", () => {
    assert.equal(stepWeight(10, "down", BODYWEIGHT), 7.5);
  });

  test("an odd weight can land under 2.5", () => {
    assert.equal(stepWeight(3, "down", BODYWEIGHT), 0.5);
  });

  test("2.5 lb goes to Bodyweight", () => {
    assert.equal(stepWeight(2.5, "down", BODYWEIGHT), null);
  });

  test("under 2.5 lb goes to Bodyweight", () => {
    assert.equal(stepWeight(1, "down", BODYWEIGHT), null);
  });

  test("Bodyweight stays Bodyweight", () => {
    assert.equal(stepWeight(null, "down", BODYWEIGHT), null);
  });
});

describe("stepReps", () => {
  test("adds and takes off one rep", () => {
    assert.equal(stepReps(8, "up"), 9);
    assert.equal(stepReps(8, "down"), 7);
  });

  test("stops at 1", () => {
    assert.equal(stepReps(1, "down"), 1);
  });

  test("stops at 200", () => {
    assert.equal(stepReps(200, "up"), 200);
  });
});

describe("parseWeight", () => {
  test("accepts a whole number", () => {
    assert.equal(parseWeight("135", BAR, 100), 135);
  });

  test("accepts up to 2 decimal places", () => {
    assert.equal(parseWeight("46.25", BAR, 100), 46.25);
  });

  test("ignores spaces around the number", () => {
    assert.equal(parseWeight(" 47.5 ", BAR, 100), 47.5);
  });

  test("accepts a leading decimal point on a Bodyweight exercise", () => {
    assert.equal(parseWeight(".5", BODYWEIGHT, null), 0.5);
  });

  test("accepts the floor itself", () => {
    assert.equal(parseWeight("45", BAR, 100), 45);
  });

  test("accepts the largest weight the database holds", () => {
    assert.equal(parseWeight("9999.99", BAR, 100), 9999.99);
  });

  test("accepts any weight above 0 when the floor is Bodyweight", () => {
    assert.equal(parseWeight("1", BODYWEIGHT, null), 1);
  });

  test("accepts any weight above 0 on a stack, even under one step", () => {
    assert.equal(parseWeight("1.25", STACK, 10), 1.25);
  });

  test("rejects a weight below the floor", () => {
    assert.equal(parseWeight("30", BAR, 100), 100);
  });

  test("rejects 0", () => {
    assert.equal(parseWeight("0", BODYWEIGHT, 10), 10);
  });

  test("rejects 10,000 lb or more", () => {
    assert.equal(parseWeight("10000", BAR, 100), 100);
  });

  test("rejects more than 2 decimal places", () => {
    assert.equal(parseWeight("46.255", BAR, 100), 100);
  });

  test("rejects anything that isn't a plain number", () => {
    for (const text of ["", "  ", "abc", "-5", "1e3", "45lb", "4 5", "."]) {
      assert.equal(parseWeight(text, BAR, 100), 100, `"${text}"`);
    }
  });

  test("returns Bodyweight when that was the previous value", () => {
    assert.equal(parseWeight("", BODYWEIGHT, null), null);
  });
});

describe("parseReps", () => {
  test("accepts a whole number from 1 to 200", () => {
    assert.equal(parseReps("1", 8), 1);
    assert.equal(parseReps("15", 8), 15);
    assert.equal(parseReps("200", 8), 200);
  });

  test("ignores spaces around the number", () => {
    assert.equal(parseReps(" 12 ", 8), 12);
  });

  test("rejects anything else", () => {
    for (const text of ["", "0", "201", "8.5", "-3", "1e1", "abc", "8 reps"]) {
      assert.equal(parseReps(text, 8), 8, `"${text}"`);
    }
  });
});

describe("summaryRows", () => {
  const program = { kind: "program" };

  // A planned reps exercise with 3 sets, all logged. Pass fields to change,
  // e.g. exercise("a", 1, { sets: [{}] }).
  function exercise(id, position, overrides) {
    const defaults = {
      id: id,
      position: position,
      measurement_type: "reps",
      track_id: `track-${id}`,
      set_count: 3,
      removed_at: null,
      sets: [{}, {}, {}],
    };
    return { ...defaults, ...overrides };
  }

  test("a finished reps exercise gets a target", () => {
    assert.deepEqual(summaryRows(program, [exercise("a", 1)]), [
      {
        id: "a",
        sets_logged: 3,
        set_count: 3,
        unfinished: false,
        has_target: true,
      },
    ]);
  });

  test("a partly logged exercise is unfinished and still gets a target", () => {
    const partial = exercise("a", 1, { sets: [{}] });
    assert.deepEqual(summaryRows(program, [partial]), [
      {
        id: "a",
        sets_logged: 1,
        set_count: 3,
        unfinished: true,
        has_target: true,
      },
    ]);
  });

  test("a planned exercise with no sets is listed as unfinished", () => {
    const untouched = exercise("a", 1, { sets: [] });
    const [row] = summaryRows(program, [untouched]);
    assert.equal(row.sets_logged, 0);
    assert.equal(row.unfinished, true);
    assert.equal(row.has_target, true);
  });

  test("extra sets past the plan still count as finished", () => {
    const extra = exercise("a", 1, { sets: [{}, {}, {}, {}] });
    assert.equal(summaryRows(program, [extra])[0].unfinished, false);
  });

  test("timed and done exercises are listed without a target", () => {
    const timed = exercise("a", 1, { measurement_type: "time", sets: [{}] });
    const done = exercise("b", 2, { measurement_type: "done" });
    assert.deepEqual(summaryRows(program, [timed, done]), [
      {
        id: "a",
        sets_logged: 1,
        set_count: 3,
        unfinished: true,
        has_target: false,
      },
      {
        id: "b",
        sets_logged: 3,
        set_count: 3,
        unfinished: false,
        has_target: false,
      },
    ]);
  });

  test("an exercise removed from today isn't listed", () => {
    const removed = exercise("a", 1, {
      sets: [],
      removed_at: "2026-11-17T18:30:00Z",
    });
    assert.deepEqual(summaryRows(program, [removed]), []);
  });

  test("an exercise added for today is listed without a target", () => {
    // Req 29: no slot, so no plan and no track.
    const added = exercise("a", 1, {
      track_id: null,
      set_count: null,
      sets: [{}, {}],
    });
    assert.deepEqual(summaryRows(program, [added]), [
      {
        id: "a",
        sets_logged: 2,
        set_count: null,
        unfinished: false,
        has_target: false,
      },
    ]);
  });

  test("an exercise added for today with no sets isn't listed", () => {
    const added = exercise("a", 1, {
      track_id: null,
      set_count: null,
      sets: [],
    });
    assert.deepEqual(summaryRows(program, [added]), []);
  });

  test("an off-program day lists unfinished exercises but no targets", () => {
    const list = [exercise("a", 1), exercise("b", 2, { sets: [{}] })];
    const rows = summaryRows({ kind: "off_program_day" }, list);
    assert.deepEqual(
      rows.map((row) => [row.id, row.unfinished, row.has_target]),
      [
        ["a", false, false],
        ["b", true, false],
      ],
    );
  });

  test("a freeform workout lists logged exercises, none unfinished", () => {
    // Freeform exercises have no slot, track or plan.
    const freeform = { track_id: null, set_count: null };
    const list = [
      exercise("a", 1, { ...freeform, sets: [{}, {}] }),
      exercise("b", 2, { ...freeform, sets: [] }),
    ];
    assert.deepEqual(summaryRows({ kind: "freeform" }, list), [
      {
        id: "a",
        sets_logged: 2,
        set_count: null,
        unfinished: false,
        has_target: false,
      },
    ]);
  });

  test("returns rows in workout position order", () => {
    const list = [exercise("c", 3), exercise("a", 1), exercise("b", 2)];
    assert.deepEqual(
      summaryRows(program, list).map((row) => row.id),
      ["a", "b", "c"],
    );
  });

  test("an empty workout has no rows", () => {
    assert.deepEqual(summaryRows(program, []), []);
  });

  test("does not change its inputs", () => {
    const list = [exercise("b", 2), exercise("a", 1, { sets: [] })];
    const before = structuredClone(list);
    summaryRows(program, list);
    assert.deepEqual(list, before);
  });
});

describe("changeLabels", () => {
  // Hack squat: range 6–8, currently 7 reps at 100 lb.
  const hackSquat = { weight_lb: 100, target_reps: 7, rep_min: 6 };

  test("nothing changed: empty, so the chip says Stay", () => {
    const next = { next_weight_lb: 100, next_reps: 7 };
    assert.deepEqual(changeLabels(hackSquat, next), []);
  });

  test("one more rep", () => {
    const next = { next_weight_lb: 100, next_reps: 8 };
    assert.deepEqual(changeLabels(hackSquat, next), ["8 reps (+1)"]);
  });

  test("fewer reps use a minus sign", () => {
    const next = { next_weight_lb: 100, next_reps: 5 };
    assert.deepEqual(changeLabels(hackSquat, next), ["5 reps (−2)"]);
  });

  test("one rep, singular", () => {
    const track = { weight_lb: 100, target_reps: 2, rep_min: 1 };
    const next = { next_weight_lb: 100, next_reps: 1 };
    assert.deepEqual(changeLabels(track, next), ["1 rep (−1)"]);
  });

  test("weight up and reps back to the bottom of the range: reset", () => {
    const top = { weight_lb: 100, target_reps: 8, rep_min: 6 };
    const next = { next_weight_lb: 105, next_reps: 6 };
    assert.deepEqual(changeLabels(top, next), [
      "105 lb (+5)",
      "6 reps (reset)",
    ]);
  });

  test("weight up but reps not at the bottom: a plain change", () => {
    // The user tapped − once after raising the weight.
    const top = { weight_lb: 100, target_reps: 8, rep_min: 6 };
    const next = { next_weight_lb: 105, next_reps: 7 };
    assert.deepEqual(changeLabels(top, next), ["105 lb (+5)", "7 reps (−1)"]);
  });

  test("weight down and reps down to the bottom: not a reset", () => {
    const top = { weight_lb: 100, target_reps: 8, rep_min: 6 };
    const next = { next_weight_lb: 95, next_reps: 6 };
    assert.deepEqual(changeLabels(top, next), ["95 lb (−5)", "6 reps (−2)"]);
  });

  test("weight only, with decimals", () => {
    const pushdown = { weight_lb: 42.5, target_reps: 9, rep_min: 8 };
    const next = { next_weight_lb: 40, next_reps: 9 };
    assert.deepEqual(changeLabels(pushdown, next), ["40 lb (−2.5)"]);
  });

  test("rounds away floating point drift", () => {
    const track = { weight_lb: 1.07, target_reps: 9, rep_min: 8 };
    const next = { next_weight_lb: 3.57, next_reps: 9 };
    assert.deepEqual(changeLabels(track, next), ["3.57 lb (+2.5)"]);
  });

  test("Bodyweight to 2.5 lb", () => {
    const dips = { weight_lb: null, target_reps: null, rep_min: null };
    const next = { next_weight_lb: 2.5, next_reps: null };
    assert.deepEqual(changeLabels(dips, next), ["2.5 lb (+2.5)"]);
  });

  test("back to Bodyweight", () => {
    const dips = { weight_lb: 2.5, target_reps: null, rep_min: null };
    const next = { next_weight_lb: null, next_reps: null };
    assert.deepEqual(changeLabels(dips, next), ["Bodyweight (−2.5)"]);
  });

  test("AMRAP has no reps line", () => {
    // Seated calf raise, AMRAP at 165 lb.
    const calves = { weight_lb: 165, target_reps: null, rep_min: null };
    assert.deepEqual(
      changeLabels(calves, { next_weight_lb: 165, next_reps: null }),
      [],
    );
    assert.deepEqual(
      changeLabels(calves, { next_weight_lb: 170, next_reps: null }),
      ["170 lb (+5)"],
    );
  });

  test("does not change its inputs", () => {
    const track = { ...hackSquat };
    const next = { next_weight_lb: 105, next_reps: 6 };
    changeLabels(track, next);
    assert.deepEqual(track, hackSquat);
    assert.deepEqual(next, { next_weight_lb: 105, next_reps: 6 });
  });
});
