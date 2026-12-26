/*
 * Guards: checks the app makes before letting an action go through.
 * Decisions 010, 012, 013, 018; requirements 1, 18, 19, 28, 29.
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
 *                  { name, measurement_type, equipment, base_weight_lb,
 *                    counts_sled, plate_sides }
 *                  measurement_type: "reps" | "time" | "done" | null
 *                    (null = not picked yet)
 *                  equipment: "barbell" | "plate_machine" | "stack" |
 *                    "dumbbells" | "bodyweight" | null (not picked yet)
 *                  base_weight_lb: the bar or sled weight field. The form
 *                    pre-fills 45 for a barbell. null = left blank
 *                  counts_sled: the plate machine's "Count the sled's
 *                    weight" switch
 *                  plate_sides: 1 or 2 for a plate machine, else null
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
 *     "equipment_missing"           a reps exercise with no equipment
 *     "base_weight_missing"         a barbell, or a plate machine that
 *                                   counts its sled, with no weight
 *     "base_weight_invalid"         that weight is 0 or less, NaN,
 *                                   10,000 or more, or has more than 2
 *                                   decimal places
 *     "plate_sides_missing"         a plate machine with no side count
 *   Equipment is only checked for reps exercises, and the weight and sides
 *   only for the equipment that asks for them; the form hides the rest.
 *
 * ---------------------------------------------------------------------------
 *
 * exerciseRow(draft)
 *   -> { name, measurement_type, equipment, base_weight_lb, plate_sides }
 *
 *   Where it fits: Save on the "new exercise" form. Turns the draft into
 *   the exercises row to insert.
 *
 *   Input: an exercise draft with no errors.
 *
 *   Output:
 *     name              trimmed of spaces at both ends
 *     measurement_type  as given
 *     equipment         as given for reps; null for time and done
 *     base_weight_lb    the bar, or the sled when it's counted; else null
 *     plate_sides       plate machines only; else null
 *   Fields the form hides are dropped, even if the draft still holds them
 *   from before the user switched type or equipment.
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

import { describe, test } from "vitest";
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
  test("a barbell with its bar weight has no errors", () => {
    const draft = {
      name: "Squat",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a plate machine counted by plates only has no errors", () => {
    // Hack squat as I log it: plates only, on both sides.
    const draft = {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a plate machine that counts its sled has no errors", () => {
    const draft = {
      name: "Incline leg press",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      counts_sled: true,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("stacks, dumbbells and bodyweight ask nothing more", () => {
    for (const equipment of ["stack", "dumbbells", "bodyweight"]) {
      const draft = {
        name: "Some lift",
        measurement_type: "reps",
        equipment: equipment,
        base_weight_lb: null,
        counts_sled: false,
        plate_sides: null,
      };
      assert.deepEqual(exerciseErrors(draft), [], equipment);
    }
  });

  test("a reps exercise needs its equipment", () => {
    // Use case: you type a name, pick Reps, and tap Save without picking
    // the equipment. There's no default (req 1).
    const draft = {
      name: "Cable fly",
      measurement_type: "reps",
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), ["equipment_missing"]);
  });

  test("a barbell needs a bar weight", () => {
    // Use case: you clear the pre-filled 45 and tap Save.
    const draft = {
      name: "Squat",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), ["base_weight_missing"]);
  });

  test("a counted sled needs its weight", () => {
    // Use case: you switch on "Count the sled's weight" and leave it blank.
    const draft = {
      name: "Incline leg press",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: null,
      counts_sled: true,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseErrors(draft), ["base_weight_missing"]);
  });

  test("a bar or sled weight must be a valid weight", () => {
    // Use case: on the decimal keypad you type "4..5"; it turns into NaN.
    for (const weight of [0, -5, NaN, 10000, 45.255]) {
      const draft = {
        name: "Squat",
        measurement_type: "reps",
        equipment: "barbell",
        base_weight_lb: weight,
        counts_sled: false,
        plate_sides: null,
      };
      assert.deepEqual(
        exerciseErrors(draft),
        ["base_weight_invalid"],
        String(weight),
      );
    }
  });

  test("a sled weight left in the field doesn't count when switched off", () => {
    // Use case: you type 118, then switch the sled count off again.
    const draft = {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 0,
      counts_sled: false,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a plate machine needs a side count", () => {
    const draft = {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), ["plate_sides_missing"]);
  });

  test("a time exercise needs no equipment", () => {
    const draft = {
      name: "Plank",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a done exercise needs no equipment", () => {
    const draft = {
      name: "Stretching",
      measurement_type: "done",
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), []);
  });

  test("a blank name is an error", () => {
    const empty = {
      name: "",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    const spaces = {
      name: "   ",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(empty), ["name_blank"]);
    assert.deepEqual(exerciseErrors(spaces), ["name_blank"]);
  });

  test("no measurement type is an error", () => {
    const draft = {
      name: "Farmer carry",
      measurement_type: null,
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), ["measurement_type_missing"]);
  });

  test("lists every problem, in order", () => {
    // Use case: a plate machine with a blank name, a counted sled with no
    // weight, and no side count.
    const draft = {
      name: " ",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: null,
      counts_sled: true,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), [
      "name_blank",
      "base_weight_missing",
      "plate_sides_missing",
    ]);
  });

  test("an untouched form has a blank name and no type", () => {
    const draft = {
      name: "",
      measurement_type: null,
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseErrors(draft), [
      "name_blank",
      "measurement_type_missing",
    ]);
  });

  test("doesn't change its input", () => {
    const draft = {
      name: "  Squat  ",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: null,
    };
    const copy = structuredClone(draft);
    exerciseErrors(draft);
    assert.deepEqual(draft, copy);
  });
});

describe("exerciseRow", () => {
  test("a barbell keeps its bar weight", () => {
    const draft = {
      name: "Squat",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Squat",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: 45,
      plate_sides: null,
    });
  });

  test("a counted sled keeps its weight and sides", () => {
    const draft = {
      name: "Incline leg press",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      counts_sled: true,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Incline leg press",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      plate_sides: 2,
    });
  });

  test("a sled that isn't counted is saved as null", () => {
    // Use case: you type 118, then switch the sled count off.
    const draft = {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      counts_sled: false,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: null,
      plate_sides: 2,
    });
  });

  test("drops a bar weight left over from switching to dumbbells", () => {
    // Use case: you pick Barbell (45 pre-filled), then Dumbbells. The form
    // hides the weight but still holds it; the database would refuse it.
    const draft = {
      name: "Shoulder press",
      measurement_type: "reps",
      equipment: "dumbbells",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: 2,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Shoulder press",
      measurement_type: "reps",
      equipment: "dumbbells",
      base_weight_lb: null,
      plate_sides: null,
    });
  });

  test("trims spaces from the name", () => {
    const draft = {
      name: "  Squat ",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: null,
    };
    assert.equal(exerciseRow(draft).name, "Squat");
  });

  test("drops equipment left over from switching to time", () => {
    // Use case: you pick Reps and Barbell, then switch to Time.
    const draft = {
      name: "Plank",
      measurement_type: "time",
      equipment: "barbell",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: null,
    };
    assert.deepEqual(exerciseRow(draft), {
      name: "Plank",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
    });
  });

  test("throws when the draft has errors", () => {
    const draft = {
      name: "Cable fly",
      measurement_type: "reps",
      equipment: null,
      base_weight_lb: null,
      counts_sled: false,
      plate_sides: null,
    };
    assert.throws(() => exerciseRow(draft));
  });

  test("doesn't change its input", () => {
    const draft = {
      name: "  Squat  ",
      measurement_type: "reps",
      equipment: "barbell",
      base_weight_lb: 45,
      counts_sled: false,
      plate_sides: null,
    };
    const copy = structuredClone(draft);
    exerciseRow(draft);
    assert.deepEqual(draft, copy);
  });
});
