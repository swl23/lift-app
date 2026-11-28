/*
 * Guards: checks the app makes before letting an action go through.
 * Decisions 010, 012, 013; requirements 1, 18, 19, 28, 29.
 *
 *
 * SHAPES (table rows, column names unchanged)
 *   workout        { kind, status, day_id }
 *                  kind: "program" | "off_program_day" | "freeform"
 *                  day_id is null for freeform, or after its day is deleted.
 *   day            { id, program_id }
 *   program        { id, next_day_id }
 *   slot           { id, day_id }
 *   exercise draft what the "new exercise" form holds before saving:
 *                  { name, measurement_type, lowest_weight_chosen,
 *                    lowest_weight_lb }
 *                  measurement_type: "reps" | "time" | "done" | null
 *                    (null = not picked yet)
 *                  lowest_weight_chosen: false until the user picks
 *                    Bodyweight or types a weight
 *                  lowest_weight_lb: a number, or null for Bodyweight
 *
 * ---------------------------------------------------------------------------
 *
 * mustFinishFirst(action, workout, workoutDay, activeProgram) -> boolean
 *
 *   Where it fits: called when the user taps something that would change
 *   which workout is running or what it's based on. true means the app
 *   shows "Finish or discard your open workout first" instead of doing the
 *   action (req 18).
 *
 *   Inputs:
 *     action         what the user tapped, one of:
 *                      { type: "pick_day", day_id }
 *                        run a day of the active program
 *                      { type: "change_active_program", program_id }
 *                      { type: "start_off_program" }
 *                        an off-program day or a freeform workout
 *                      { type: "edit_program", program_id }
 *                        any change in the program editor, including
 *                        renaming or deleting the program
 *                      { type: "edit_exercise", exercise_id }
 *     workout        the open workout, or null when none is open
 *     workoutDay     the open workout's day, or null (no open workout,
 *                    freeform, or its day was deleted)
 *     activeProgram  the active program, or null when none is (013)
 *
 *   Output: true when the action must wait for the open workout to be
 *   finished or discarded, false when it can go ahead.
 *     No open workout:          false, whatever the action.
 *     pick_day:                 true, unless it's the day of the open
 *                               program workout (that's just resuming).
 *     change_active_program:    true, unless it's already the active one.
 *     start_off_program:        true.
 *     edit_program:             true for the active program and for the
 *                               program the open workout's day comes from.
 *                               false for any other program.
 *     edit_exercise:            false.
 *
 *   Throws: workout isn't open (pass null instead), or an unknown
 *   action type.
 *
 * ---------------------------------------------------------------------------
 *
 * slotFitsWorkout(workout, slot) -> boolean
 *
 *   Where it fits: called before saving a workout exercise that points to
 *   a slot (Phase 4). The database checks that the slot exists and has the
 *   same exercise, but not that it's on the workout's day; this does.
 *
 *   Inputs:
 *     workout  the workout being logged
 *     slot     the slot the workout exercise points to, or null for an
 *              exercise with no slot (freeform, or added for today)
 *
 *   Output:
 *     slot is null:        true (nothing to check)
 *     freeform workout:    false (freeform never has slots)
 *     workout has no day:  false (its day was deleted)
 *     otherwise:           true only when slot.day_id is workout.day_id
 *
 * ---------------------------------------------------------------------------
 *
 * exerciseErrors(draft) -> [string]
 *
 *   Where it fits: the "new exercise" form, used from the exercise list and
 *   mid-workout (req 1, 19). The Save button stays disabled, and each
 *   error is shown on its field, until this returns [].
 *
 *   Input: an exercise draft (see SHAPES).
 *
 *   Output: the problems, in this order, or [] when it can be saved:
 *     "name_blank"                  name is empty or only spaces
 *     "measurement_type_missing"    measurement_type is null
 *     "lowest_weight_not_chosen"    a reps exercise, and
 *                                   lowest_weight_chosen is false
 *     "lowest_weight_not_positive"  a reps exercise with a chosen weight
 *                                   of 0 or less, or NaN (Bodyweight is
 *                                   null)
 *   Lowest weight is only checked for reps exercises; time and done
 *   exercises ignore those fields (the form hides them).
 *
 * ---------------------------------------------------------------------------
 *
 * exerciseRow(draft) -> { name, measurement_type, lowest_weight_lb }
 *
 *   Where it fits: Save on the "new exercise" form. Turns the draft into
 *   the exercises row to insert.
 *
 *   Input: an exercise draft with no errors.
 *
 *   Output:
 *     name              trimmed of spaces at both ends
 *     measurement_type  as given
 *     lowest_weight_lb  as given for reps; null for time and done, even if
 *                       the draft still holds a weight from before the
 *                       user switched type
 *
 *   Throws: exerciseErrors(draft) isn't empty.
 *
 * ---------------------------------------------------------------------------
 *
 * Choices:
 *   - The workout screen's own changes (req 28, 29) don't go through
 *     mustFinishFirst: swipeChoices and addChoices in workoutChanges.js
 *     decide what's offered there. The guard is for the program editor and
 *     the main screen.
 *   - Unique exercise names (ignoring case and spaces) are left to the
 *     database, which already refuses duplicates; the form shows its error.
 *   - "Not chosen" is a separate flag rather than a special value, because
 *     null already means Bodyweight (req 1).
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  mustFinishFirst,
  slotFitsWorkout,
  exerciseErrors,
  exerciseRow,
} from "./guards.js";

// PROGRAMS AND DAYS
//
// Upper/Lower is the active program. Summer Block and Old Split are saved
// but not active.

const upperLower = { id: "p-upper-lower", next_day_id: "d-lower-1" };

const upper1 = { id: "d-upper-1", program_id: "p-upper-lower" };
const lower1 = { id: "d-lower-1", program_id: "p-upper-lower" };
const summerA = { id: "d-summer-a", program_id: "p-summer" };

// WORKOUTS
//
// Each is open. Only one can be open at a time; each test picks one.

// Running Upper 1 from the active program.
const upper1Workout = {
  kind: "program",
  status: "open",
  day_id: "d-upper-1",
};

// Running Summer A (from the inactive Summer Block) as an off-program day.
const summerAWorkout = {
  kind: "off_program_day",
  status: "open",
  day_id: "d-summer-a",
};

// Running Upper 1 (from the active program) as an off-program day, so it
// won't move the next day.
const upper1OffProgramWorkout = {
  kind: "off_program_day",
  status: "open",
  day_id: "d-upper-1",
};

// A freeform workout: no day.
const freeformWorkout = {
  kind: "freeform",
  status: "open",
  day_id: null,
};

// An off-program day whose day was deleted after it started.
const orphanedWorkout = {
  kind: "off_program_day",
  status: "open",
  day_id: null,
};

// A workout that's already been submitted.
const submittedWorkout = {
  kind: "program",
  status: "submitted",
  day_id: "d-upper-1",
};

describe("mustFinishFirst", () => {
  describe("with no open workout", () => {
    test("picking a day goes ahead", () => {
      const action = { type: "pick_day", day_id: "d-lower-1" };
      assert.equal(mustFinishFirst(action, null, null, upperLower), false);
    });

    test("changing the active program goes ahead", () => {
      const action = { type: "change_active_program", program_id: "p-summer" };
      assert.equal(mustFinishFirst(action, null, null, upperLower), false);
    });

    test("starting an off-program workout goes ahead", () => {
      const action = { type: "start_off_program" };
      assert.equal(mustFinishFirst(action, null, null, upperLower), false);
    });

    test("editing the active program goes ahead", () => {
      const action = { type: "edit_program", program_id: "p-upper-lower" };
      assert.equal(mustFinishFirst(action, null, null, upperLower), false);
    });

    test("works with no active program", () => {
      const action = { type: "edit_program", program_id: "p-summer" };
      assert.equal(mustFinishFirst(action, null, null, null), false);
    });
  });

  describe("pick_day", () => {
    test("a different day of the active program must wait", () => {
      // Use case: mid-Upper 1, you tap Lower 1 on the main screen.
      const action = { type: "pick_day", day_id: "d-lower-1" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        true,
      );
    });

    test("the day already being run goes ahead (it's resuming)", () => {
      const action = { type: "pick_day", day_id: "d-upper-1" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        false,
      );
    });

    test("any day must wait during an off-program day", () => {
      const action = { type: "pick_day", day_id: "d-upper-1" };
      assert.equal(
        mustFinishFirst(action, summerAWorkout, summerA, upperLower),
        true,
      );
    });

    test("the same day run off-program must wait (it's not resuming)", () => {
      // Use case: you start Upper 1 off-program, then tap Upper 1 on the
      // main screen. That would start a second, program workout.
      const action = { type: "pick_day", day_id: "d-upper-1" };
      assert.equal(
        mustFinishFirst(action, upper1OffProgramWorkout, upper1, upperLower),
        true,
      );
    });

    test("any day must wait during a freeform workout", () => {
      const action = { type: "pick_day", day_id: "d-upper-1" };
      assert.equal(
        mustFinishFirst(action, freeformWorkout, null, upperLower),
        true,
      );
    });
  });

  describe("change_active_program", () => {
    test("a different program must wait", () => {
      const action = { type: "change_active_program", program_id: "p-summer" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        true,
      );
    });

    test("must wait during a freeform workout too", () => {
      const action = { type: "change_active_program", program_id: "p-summer" };
      assert.equal(
        mustFinishFirst(action, freeformWorkout, null, upperLower),
        true,
      );
    });

    test("must wait when no program is active yet", () => {
      // Use case: you deleted the active program, started a freeform
      // workout, and now pick Summer Block as active.
      const action = { type: "change_active_program", program_id: "p-summer" };
      assert.equal(mustFinishFirst(action, freeformWorkout, null, null), true);
    });

    test("picking the program that's already active goes ahead", () => {
      const action = {
        type: "change_active_program",
        program_id: "p-upper-lower",
      };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        false,
      );
    });
  });

  describe("start_off_program", () => {
    test("must wait during a program workout", () => {
      const action = { type: "start_off_program" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        true,
      );
    });

    test("must wait during another off-program workout", () => {
      const action = { type: "start_off_program" };
      assert.equal(
        mustFinishFirst(action, freeformWorkout, null, upperLower),
        true,
      );
    });
  });

  describe("edit_program", () => {
    test("the active program must wait during its own workout", () => {
      // Use case: mid-Upper 1, you open Upper/Lower in the program editor.
      const action = { type: "edit_program", program_id: "p-upper-lower" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        true,
      );
    });

    test("an inactive program goes ahead during a program workout", () => {
      // Use case: between sets of Upper 1, you plan next month's Summer
      // Block.
      const action = { type: "edit_program", program_id: "p-summer" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        false,
      );
    });

    test("the off-program day's own program must wait, though inactive", () => {
      // Use case: running Summer A as an off-program day, you open Summer
      // Block to delete a slot you're logging.
      const action = { type: "edit_program", program_id: "p-summer" };
      assert.equal(
        mustFinishFirst(action, summerAWorkout, summerA, upperLower),
        true,
      );
    });

    test("the active program must wait during an off-program day", () => {
      const action = { type: "edit_program", program_id: "p-upper-lower" };
      assert.equal(
        mustFinishFirst(action, summerAWorkout, summerA, upperLower),
        true,
      );
    });

    test("any other program goes ahead during an off-program day", () => {
      const action = { type: "edit_program", program_id: "p-old-split" };
      assert.equal(
        mustFinishFirst(action, summerAWorkout, summerA, upperLower),
        false,
      );
    });

    test("the active program must wait during a freeform workout", () => {
      const action = { type: "edit_program", program_id: "p-upper-lower" };
      assert.equal(
        mustFinishFirst(action, freeformWorkout, null, upperLower),
        true,
      );
    });

    test("an inactive program goes ahead during a freeform workout", () => {
      const action = { type: "edit_program", program_id: "p-summer" };
      assert.equal(
        mustFinishFirst(action, freeformWorkout, null, upperLower),
        false,
      );
    });

    test("any program goes ahead in freeform with no active program", () => {
      const action = { type: "edit_program", program_id: "p-summer" };
      assert.equal(mustFinishFirst(action, freeformWorkout, null, null), false);
    });

    test("a workout with a deleted day guards only the active program", () => {
      const editSummer = { type: "edit_program", program_id: "p-summer" };
      const editActive = { type: "edit_program", program_id: "p-upper-lower" };
      assert.equal(
        mustFinishFirst(editSummer, orphanedWorkout, null, upperLower),
        false,
      );
      assert.equal(
        mustFinishFirst(editActive, orphanedWorkout, null, upperLower),
        true,
      );
    });

    test("a deleted day and no active program guards nothing", () => {
      // Use case: mid-Upper 1 off-program, you delete Upper/Lower. Its days
      // go with it and nothing is active. Then you open Summer Block.
      const action = { type: "edit_program", program_id: "p-summer" };
      assert.equal(mustFinishFirst(action, orphanedWorkout, null, null), false);
    });

    test("with no active program, only the day's own program waits", () => {
      // Use case: no program is active, and you're running Summer A
      // off-program. Old Split has nothing to do with it.
      const editSummer = { type: "edit_program", program_id: "p-summer" };
      const editOldSplit = { type: "edit_program", program_id: "p-old-split" };
      assert.equal(
        mustFinishFirst(editSummer, summerAWorkout, summerA, null),
        true,
      );
      assert.equal(
        mustFinishFirst(editOldSplit, summerAWorkout, summerA, null),
        false,
      );
    });
  });

  describe("edit_exercise", () => {
    test("goes ahead during any workout", () => {
      // Use case: mid-Upper 1, you rename "DB press" to "Incline DB press".
      const action = { type: "edit_exercise", exercise_id: "e-db-press" };
      assert.equal(
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
        false,
      );
      assert.equal(
        mustFinishFirst(action, summerAWorkout, summerA, upperLower),
        false,
      );
    });
  });

  describe("throws", () => {
    test("when the workout isn't open", () => {
      const action = { type: "pick_day", day_id: "d-lower-1" };
      assert.throws(() =>
        mustFinishFirst(action, submittedWorkout, upper1, upperLower),
      );
    });

    test("for an unknown action type", () => {
      const action = { type: "delete_account" };
      assert.throws(() =>
        mustFinishFirst(action, upper1Workout, upper1, upperLower),
      );
    });
  });

  test("doesn't change its inputs", () => {
    const action = { type: "edit_program", program_id: "p-upper-lower" };
    const copies = structuredClone([action, upper1Workout, upper1, upperLower]);
    mustFinishFirst(action, upper1Workout, upper1, upperLower);
    assert.deepEqual([action, upper1Workout, upper1, upperLower], copies);
  });
});

describe("slotFitsWorkout", () => {
  // Bench on Upper 1, squat on Lower 1.
  const benchSlot = { id: "s-bench", day_id: "d-upper-1" };
  const squatSlot = { id: "s-squat", day_id: "d-lower-1" };

  test("a slot on the workout's day fits", () => {
    assert.equal(slotFitsWorkout(upper1Workout, benchSlot), true);
  });

  test("a slot from another day doesn't fit", () => {
    // Use case: a bug saves squat (Lower 1) into an Upper 1 workout.
    assert.equal(slotFitsWorkout(upper1Workout, squatSlot), false);
  });

  test("an off-program day takes its own day's slots", () => {
    const summerSlot = { id: "s-summer-row", day_id: "d-summer-a" };
    assert.equal(slotFitsWorkout(summerAWorkout, summerSlot), true);
    assert.equal(slotFitsWorkout(summerAWorkout, benchSlot), false);
  });

  test("a freeform workout takes no slots", () => {
    assert.equal(slotFitsWorkout(freeformWorkout, benchSlot), false);
  });

  test("a workout whose day was deleted takes no slots", () => {
    assert.equal(slotFitsWorkout(orphanedWorkout, benchSlot), false);
  });

  test("an exercise with no slot always fits", () => {
    // Added for today, or logged in freeform.
    assert.equal(slotFitsWorkout(upper1Workout, null), true);
    assert.equal(slotFitsWorkout(freeformWorkout, null), true);
  });
});

describe("exerciseErrors", () => {
  test("a complete reps exercise with a bar weight has no errors", () => {
    const draft = {
      name: "Bench press",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: 45,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a reps exercise with Bodyweight chosen has no errors", () => {
    const draft = {
      name: "Pull-up",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a reps exercise needs a lowest weight choice", () => {
    // Use case: you type a name, pick Reps, and tap Save without picking
    // Bodyweight or a weight. There's no default (req 1).
    const draft = {
      name: "Cable fly",
      measurement_type: "reps",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), ["lowest_weight_not_chosen"]);
  });

  test("a chosen weight must be above 0", () => {
    const zero = {
      name: "Cable fly",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: 0,
    };
    const negative = {
      name: "Cable fly",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: -5,
    };
    assert.deepEqual(exerciseErrors(zero), ["lowest_weight_not_positive"]);
    assert.deepEqual(exerciseErrors(negative), ["lowest_weight_not_positive"]);
  });

  test("a weight that isn't a number is an error", () => {
    // Use case: on the decimal keypad you type "4..5"; it turns into NaN.
    const draft = {
      name: "Cable fly",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: NaN,
    };
    assert.deepEqual(exerciseErrors(draft), ["lowest_weight_not_positive"]);
  });

  test("a time exercise needs no lowest weight", () => {
    const draft = {
      name: "Plank",
      measurement_type: "time",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a done exercise needs no lowest weight", () => {
    const draft = {
      name: "Stretching",
      measurement_type: "done",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a blank name is an error", () => {
    const empty = {
      name: "",
      measurement_type: "time",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    const spaces = {
      name: "   ",
      measurement_type: "time",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(empty), ["name_blank"]);
    assert.deepEqual(exerciseErrors(spaces), ["name_blank"]);
  });

  test("no measurement type is an error", () => {
    const draft = {
      name: "Farmer carry",
      measurement_type: null,
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), ["measurement_type_missing"]);
  });

  test("lists every problem, in order", () => {
    // Use case: you tap Save on a reps exercise with nothing else filled.
    const draft = {
      name: " ",
      measurement_type: "reps",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), [
      "name_blank",
      "lowest_weight_not_chosen",
    ]);
  });

  test("an untouched form has a blank name and no type", () => {
    const draft = {
      name: "",
      measurement_type: null,
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseErrors(draft), [
      "name_blank",
      "measurement_type_missing",
    ]);
  });

  test("doesn't change its input", () => {
    const draft = {
      name: "  Bench press  ",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: 45,
    };
    const copy = structuredClone(draft);
    exerciseErrors(draft);
    assert.deepEqual(draft, copy);
  });
});

describe("exerciseRow", () => {
  test("a reps exercise keeps its lowest weight", () => {
    const draft = {
      name: "Bench press",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: 45,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Bench press",
      measurement_type: "reps",
      lowest_weight_lb: 45,
    });
  });

  test("Bodyweight is saved as null", () => {
    const draft = {
      name: "Pull-up",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: null,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Pull-up",
      measurement_type: "reps",
      lowest_weight_lb: null,
    });
  });

  test("trims spaces from the name", () => {
    const draft = {
      name: "  Bench press ",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: 45,
    };
    assert.equal(exerciseRow(draft).name, "Bench press");
  });

  test("drops a weight left over from switching to time", () => {
    // Use case: you pick Reps, type 45, then switch to Time. The form
    // hides the weight but still holds it; the database would refuse it.
    const draft = {
      name: "Plank",
      measurement_type: "time",
      lowest_weight_chosen: true,
      lowest_weight_lb: 45,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Plank",
      measurement_type: "time",
      lowest_weight_lb: null,
    });
  });

  test("throws when the draft has errors", () => {
    const draft = {
      name: "Cable fly",
      measurement_type: "reps",
      lowest_weight_chosen: false,
      lowest_weight_lb: null,
    };
    assert.throws(() => exerciseRow(draft));
  });

  test("doesn't change its input", () => {
    const draft = {
      name: "  Bench press  ",
      measurement_type: "reps",
      lowest_weight_chosen: true,
      lowest_weight_lb: 45,
    };
    const copy = structuredClone(draft);
    exerciseRow(draft);
    assert.deepEqual(draft, copy);
  });
});
