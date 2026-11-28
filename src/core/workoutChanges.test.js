/*
 * Workout changes: adding and removing exercises mid-workout.
 * Decisions 010, 012; requirements 13, 18, 28, 29.
 *
 * Every function is pure: it returns new arrays and objects and never
 * changes its inputs. Any rows or slots it returns are sorted by position.
 *
 * TERMS
 *   planned row  a row with a slot_id. It came from the program day.
 *   added row    a row with slot_id null: added for today, or freeform.
 *   removed row  a planned row with removed_at set. It keeps its position.
 *   position     on a row: its place in today's list (1, 2, 3...).
 *                On a slot: its place in the program day (can have gaps).
 *   anchor       the row holding the most recently logged set (latest
 *                logged_at across all rows). New exercises go right after
 *                it. There's no anchor when nothing is logged.
 *
 * SHAPES (table rows, column names unchanged)
 *   workout       { kind, status, day_id }
 *                 kind: "program" | "off_program_day" | "freeform"
 *   row           { id, slot_id, track_id, exercise_id, measurement_type,
 *                   position, set_count, confirmed_at, next_reps,
 *                   next_weight_lb, removed_at, sets }
 *                 workout.js's workoutExercises shape, plus exercise_id and
 *                 removed_at. id is null until saved.
 *                 sets: [{ set_number, logged_at }] (logged_at is a Date)
 *   rows          [row]  today's list, any order
 *   slot          { id, track_id, exercise_id, measurement_type, position,
 *                   set_count }  measurement_type comes from the track
 *   slots         [slot]  one program day's slots, any order
 *   programSlots  [{ id, track_id }]  every slot in the program, any order
 *
 * ---------------------------------------------------------------------------
 *
 * todayList(slots) -> rows
 *   The list a planned workout opens with: one unsaved planned row per
 *   slot, in slot order, numbered 1, 2, 3... (slot gaps are closed up).
 *     from the slot:  slot_id (= slot.id), track_id, exercise_id,
 *                     measurement_type, set_count
 *     null:           id, confirmed_at, next_reps, next_weight_lb,
 *                     removed_at
 *     sets:           []
 *   todayList([]) returns [] (freeform starts empty).
 *
 * swipeChoices(workout, row) -> [string]
 *   The options when you swipe a row.
 *   kind "program" and a planned row:
 *     ["remove_from_today", "delete_from_program_day"]
 *   anything else:
 *     ["remove_from_today"]
 *
 * addChoices(workout) -> [string]
 *   The options when you add an exercise.
 *   kind "program":  ["add_for_today", "add_to_program_day"]
 *   anything else:   ["add_for_today"]
 *
 * removeFromToday(rows, position, now) -> rows
 *   Takes the row at `position` off today's list. now is a Date.
 *   Returns rows with that row changed:
 *     planned row:  kept, with removed_at = now, sets = [], and
 *                   confirmed_at, next_reps, next_weight_lb = null.
 *                   (The mark lets Resume and Finish skip it later.)
 *     added row:    left out.
 *   Every other row is unchanged. Nothing is renumbered.
 *   Throws: no row has that position, or that row is already removed.
 *
 * workoutIsEmpty(rows) -> boolean
 *   true when no row has a logged set, false otherwise. Used after a
 *   remove: a saved workout that's empty is deleted, as if it never
 *   started (req 28, 13).
 *
 * deleteSlot(slot, programSlots) -> { slot_id, track_id }
 *   What to delete from the database when a slot is deleted.
 *     slot_id:   slot.id
 *     track_id:  slot.track_id, or null if any other slot in programSlots
 *                uses the same track (shared tracks are kept, 010)
 *
 * deleteFromProgramDay(workout, rows, position, programSlots)
 *   -> { rows, slot_id, track_id }
 *   Takes the row at `position` off today AND its slot off the program.
 *     rows:               the input rows without that row (its sets go
 *                         too). Nothing is renumbered.
 *     slot_id, track_id:  as deleteSlot returns for the row's slot
 *   Throws: kind isn't "program", no row has that position, or that row
 *   is an added row.
 *
 * addForToday(rows, exercise) -> rows
 *   exercise: { id, measurement_type }
 *   Returns rows plus one unsaved added row:
 *     from the exercise:  exercise_id (= exercise.id), measurement_type
 *     null:               id, slot_id, track_id, set_count, confirmed_at,
 *                         next_reps, next_weight_lb, removed_at
 *     sets:               []
 *     position:           anchor's position + 1. Every row after the
 *                         anchor moves down one (position + 1).
 *                         No anchor: highest position + 1 (1 if rows is
 *                         empty).
 *   Removed rows count like any other row: they move down, and they count
 *   toward "highest position".
 *
 * addToProgramDay(workout, rows, slots, newSlot) -> { rows, slots }
 *   newSlot: { id, track_id, exercise_id, measurement_type, set_count }
 *   (no position yet; the app makes the id so the row can point to it
 *   before saving)
 *   Adds the exercise to today AND to the program day.
 *     rows:   as addForToday, but the new row is planned: slot_id =
 *             newSlot.id, track_id and set_count from newSlot.
 *     slots:  the input slots plus newSlot, given a position:
 *             1. No anchor: last (highest slot position + 1).
 *             2. Otherwise find the reference row: the anchor if it's
 *                planned, else the nearest planned row before it
 *                (removed rows count; their slot is still on the day).
 *             3. Reference row found: right after its slot (that slot's
 *                position + 1). Slots after it move down one; gaps
 *                between them stay.
 *             4. No reference row: first (the first slot's position).
 *                Every slot moves down one.
 *   Throws: kind isn't "program".
 *
 * ---------------------------------------------------------------------------
 *
 * Choices:
 *   - From the first logged set, the saved workout has a row for every
 *     slot (from todayList). Before that, the same list lives on screen
 *     only. Why: an untouched slot needs a row position for new exercises
 *     to go after.
 *   - Removed rows are saved rows, so they keep their position.
 *   - deleteFromProgramDay drops the row instead of marking it removed:
 *     the slot is gone, so there's nothing left for Resume to skip.
 *   - Picking newSlot's track (shared or new, pre-filled per req 8) is
 *     step 6b. Here the track already exists.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  todayList,
  swipeChoices,
  addChoices,
  removeFromToday,
  workoutIsEmpty,
  deleteSlot,
  deleteFromProgramDay,
  addForToday,
  addToProgramDay,
} from "./workoutChanges.js";

// A time on the test day, 2026-11-21 UTC: at("18:05").
function at(time) {
  return new Date(`2026-11-21T${time}:00Z`);
}

const now = at("18:30");

const programWorkout = { kind: "program", status: "open", day_id: "upper-1" };
const offDayWorkout = {
  kind: "off_program_day",
  status: "open",
  day_id: "upper-1",
};
const freeformWorkout = { kind: "freeform", status: "open", day_id: null };

// Upper 1: bench, incline DB press, rows. Out of order, the way database
// rows can arrive.
const benchSlot = {
  id: "s-bench",
  track_id: "t-bench",
  exercise_id: "bench",
  measurement_type: "reps",
  position: 1,
  set_count: 3,
};
const inclineSlot = {
  id: "s-incline",
  track_id: "t-incline",
  exercise_id: "incline",
  measurement_type: "reps",
  position: 2,
  set_count: 3,
};
const rowsSlot = {
  id: "s-rows",
  track_id: "t-rows",
  exercise_id: "rows",
  measurement_type: "reps",
  position: 3,
  set_count: 3,
};
const slots = [rowsSlot, benchSlot, inclineSlot];

// Every slot in the program. Lateral raise on Upper 1 and Upper 2 share
// one track.
const latSlot1 = { id: "s-lat-1", track_id: "t-lat" };
const latSlot2 = { id: "s-lat-2", track_id: "t-lat" };
const programSlots = [
  { id: "s-squat", track_id: "t-squat" },
  latSlot2,
  { id: "s-bench", track_id: "t-bench" },
  { id: "s-incline", track_id: "t-incline" },
  latSlot1,
  { id: "s-rows", track_id: "t-rows" },
];

// A saved row for a slot, untouched unless the test adds sets.
function plannedRow(slot, position, extra = {}) {
  return {
    id: `we-${slot.exercise_id}`,
    slot_id: slot.id,
    track_id: slot.track_id,
    exercise_id: slot.exercise_id,
    measurement_type: slot.measurement_type,
    position,
    set_count: slot.set_count,
    confirmed_at: null,
    next_reps: null,
    next_weight_lb: null,
    removed_at: null,
    sets: [],
    ...extra,
  };
}

// A row added for today: no slot, no plan.
function addedRow(exercise_id, position, extra = {}) {
  return {
    id: `we-${exercise_id}`,
    slot_id: null,
    track_id: null,
    exercise_id,
    measurement_type: "reps",
    position,
    set_count: null,
    confirmed_at: null,
    next_reps: null,
    next_weight_lb: null,
    removed_at: null,
    sets: [],
    ...extra,
  };
}

// Logged sets at the given times: logged("18:01", "18:02").
function logged(...times) {
  return times.map((time, i) => ({ set_number: i + 1, logged_at: at(time) }));
}

// Mid-workout on Upper 1: 2 of 3 bench sets logged, incline and rows not
// started. Out of order on purpose.
const bench = plannedRow(benchSlot, 1, { sets: logged("18:01", "18:04") });
const incline = plannedRow(inclineSlot, 2);
const rows = plannedRow(rowsSlot, 3);
const midWorkout = [rows, bench, incline];

// Bench finished and confirmed: 9 reps at 135 lb next time.
const benchConfirmed = {
  ...bench,
  sets: logged("18:01", "18:04", "18:07"),
  confirmed_at: at("18:08"),
  next_reps: 9,
  next_weight_lb: 135,
};

const flyes = { id: "flyes", measurement_type: "reps" };

describe("todayList", () => {
  test("one row per slot, in slot position order", () => {
    assert.deepEqual(todayList(slots), [
      { ...plannedRow(benchSlot, 1), id: null },
      { ...plannedRow(inclineSlot, 2), id: null },
      { ...plannedRow(rowsSlot, 3), id: null },
    ]);
  });

  test("numbers rows 1, 2, 3 even when slot positions have gaps", () => {
    // Use case: a slot was deleted from the middle of the day earlier.
    const gappy = [
      { ...benchSlot, position: 2 },
      { ...rowsSlot, position: 7 },
    ];
    assert.deepEqual(
      todayList(gappy).map((row) => [row.slot_id, row.position]),
      [
        ["s-bench", 1],
        ["s-rows", 2],
      ],
    );
  });

  test("copies set_count and measurement type from each slot", () => {
    const plank = {
      id: "s-plank",
      track_id: "t-plank",
      exercise_id: "plank",
      measurement_type: "time",
      position: 1,
      set_count: 2,
    };
    const [row] = todayList([plank]);
    assert.equal(row.measurement_type, "time");
    assert.equal(row.set_count, 2);
  });

  test("empty for freeform (no slots)", () => {
    assert.deepEqual(todayList([]), []);
  });

  test("doesn't change its inputs", () => {
    // A fresh out-of-order array: earlier tests may have reordered `slots`.
    const unsorted = [rowsSlot, benchSlot, inclineSlot];
    const copy = structuredClone(unsorted);
    todayList(unsorted);
    assert.deepEqual(unsorted, copy);
  });
});

describe("swipeChoices", () => {
  test("a planned exercise in a program workout gets both", () => {
    assert.deepEqual(swipeChoices(programWorkout, incline), [
      "remove_from_today",
      "delete_from_program_day",
    ]);
  });

  test("an exercise added for today can only be removed from today", () => {
    assert.deepEqual(swipeChoices(programWorkout, addedRow("flyes", 4)), [
      "remove_from_today",
    ]);
  });

  test("an off-program day can't change the program (012)", () => {
    assert.deepEqual(swipeChoices(offDayWorkout, incline), [
      "remove_from_today",
    ]);
  });

  test("freeform can only remove from today", () => {
    assert.deepEqual(swipeChoices(freeformWorkout, addedRow("dips", 1)), [
      "remove_from_today",
    ]);
  });
});

describe("addChoices", () => {
  test("a program workout gets both", () => {
    assert.deepEqual(addChoices(programWorkout), [
      "add_for_today",
      "add_to_program_day",
    ]);
  });

  test("an off-program day only adds for today (012)", () => {
    assert.deepEqual(addChoices(offDayWorkout), ["add_for_today"]);
  });

  test("freeform only adds for today", () => {
    assert.deepEqual(addChoices(freeformWorkout), ["add_for_today"]);
  });
});

describe("removeFromToday", () => {
  test("marks an untouched planned exercise removed", () => {
    // Use case: you get to incline DB press and skip it today.
    assert.deepEqual(removeFromToday(midWorkout, 2, now), [
      bench,
      { ...incline, removed_at: now },
      rows,
    ]);
  });

  test("deletes a planned exercise's sets and confirmed target", () => {
    const list = [benchConfirmed, incline, rows];
    assert.deepEqual(removeFromToday(list, 1, now), [
      {
        ...benchConfirmed,
        sets: [],
        confirmed_at: null,
        next_reps: null,
        next_weight_lb: null,
        removed_at: now,
      },
      incline,
      rows,
    ]);
  });

  test("drops an exercise added for today, without renumbering", () => {
    const added = addedRow("flyes", 2, { sets: logged("18:10") });
    const list = [
      bench,
      added,
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ];
    assert.deepEqual(removeFromToday(list, 2, now), [
      bench,
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ]);
  });

  test("drops a freeform exercise", () => {
    const dips = addedRow("dips", 1, { sets: logged("18:01") });
    const pullups = addedRow("pullups", 2, { sets: logged("18:05") });
    assert.deepEqual(removeFromToday([dips, pullups], 1, now), [pullups]);
  });

  test("works on the unsaved list before the first set", () => {
    // Use case: you open Upper 1 and skip incline before logging anything.
    const list = todayList(slots);
    const result = removeFromToday(list, 2, now);
    assert.equal(result[1].removed_at, now);
    assert.equal(result[1].id, null);
  });

  test("throws when no row has that position", () => {
    assert.throws(() => removeFromToday(midWorkout, 9, now));
  });

  test("throws for a row that's already removed", () => {
    const list = [bench, { ...incline, removed_at: at("18:10") }, rows];
    assert.throws(() => removeFromToday(list, 2, now));
  });

  test("doesn't change its inputs", () => {
    const list = [benchConfirmed, incline, rows];
    const copy = structuredClone(list);
    removeFromToday(list, 1, now);
    assert.deepEqual(list, copy);
  });
});

describe("workoutIsEmpty", () => {
  test("false while any set is logged", () => {
    assert.equal(workoutIsEmpty(midWorkout), false);
  });

  test("true after removing the only logged exercise", () => {
    // Use case: 2 bench sets logged, then bench removed from today. The
    // workout goes back to never having started (req 28).
    assert.equal(workoutIsEmpty(removeFromToday(midWorkout, 1, now)), true);
  });

  test("true for an untouched list", () => {
    assert.equal(workoutIsEmpty(todayList(slots)), true);
  });

  test("true for an empty list", () => {
    assert.equal(workoutIsEmpty([]), true);
  });
});

describe("deleteSlot", () => {
  test("deletes the slot's own track with it", () => {
    assert.deepEqual(deleteSlot(inclineSlot, programSlots), {
      slot_id: "s-incline",
      track_id: "t-incline",
    });
  });

  test("keeps a track another slot still uses", () => {
    // Lateral raise on Upper 2 still uses the shared track.
    assert.deepEqual(deleteSlot(latSlot1, programSlots), {
      slot_id: "s-lat-1",
      track_id: null,
    });
  });

  test("deletes a shared track with its last slot", () => {
    // Upper 2's lateral raise slot was deleted earlier.
    const remaining = programSlots.filter((slot) => slot.id !== "s-lat-2");
    assert.deepEqual(deleteSlot(latSlot1, remaining), {
      slot_id: "s-lat-1",
      track_id: "t-lat",
    });
  });
});

describe("deleteFromProgramDay", () => {
  test("drops the row and deletes its slot and track", () => {
    // Use case: incline doesn't belong in this program anymore.
    assert.deepEqual(
      deleteFromProgramDay(programWorkout, midWorkout, 2, programSlots),
      { rows: [bench, rows], slot_id: "s-incline", track_id: "t-incline" },
    );
  });

  test("deletes today's sets with the row", () => {
    const list = [bench, { ...incline, sets: logged("18:10", "18:12") }, rows];
    const result = deleteFromProgramDay(programWorkout, list, 2, programSlots);
    assert.deepEqual(result.rows, [bench, rows]);
  });

  test("keeps a shared track", () => {
    const lat = plannedRow(
      {
        ...latSlot1,
        exercise_id: "lat",
        measurement_type: "reps",
        set_count: 3,
      },
      4,
    );
    const result = deleteFromProgramDay(
      programWorkout,
      [...midWorkout, lat],
      4,
      programSlots,
    );
    assert.equal(result.slot_id, "s-lat-1");
    assert.equal(result.track_id, null);
  });

  test("can empty the workout", () => {
    const list = [bench, incline, rows];
    const result = deleteFromProgramDay(programWorkout, list, 1, programSlots);
    assert.equal(workoutIsEmpty(result.rows), true);
  });

  test("throws in an off-program day", () => {
    assert.throws(() =>
      deleteFromProgramDay(offDayWorkout, midWorkout, 2, programSlots),
    );
  });

  test("throws for an exercise added for today", () => {
    const list = [...midWorkout, addedRow("flyes", 4)];
    assert.throws(() =>
      deleteFromProgramDay(programWorkout, list, 4, programSlots),
    );
  });

  test("throws when no row has that position", () => {
    assert.throws(() =>
      deleteFromProgramDay(programWorkout, midWorkout, 9, programSlots),
    );
  });

  test("doesn't change its inputs", () => {
    const copy = structuredClone(midWorkout);
    const slotsCopy = structuredClone(programSlots);
    deleteFromProgramDay(programWorkout, midWorkout, 2, programSlots);
    assert.deepEqual(midWorkout, copy);
    assert.deepEqual(programSlots, slotsCopy);
  });
});

describe("addForToday", () => {
  const newFlyes = (position) => ({ ...addedRow("flyes", position), id: null });

  test("goes right after the exercise you last logged", () => {
    // Use case: someone's on the incline bench after your bench sets, so you
    // add cable flyes. Incline and rows move down one.
    assert.deepEqual(addForToday(midWorkout, flyes), [
      bench,
      newFlyes(2),
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ]);
  });

  test("follows the most recent set, not the highest position", () => {
    // Rows was logged at 18:20, after bench.
    const rowsLogged = { ...rows, sets: logged("18:20") };
    assert.deepEqual(addForToday([bench, incline, rowsLogged], flyes), [
      bench,
      incline,
      rowsLogged,
      newFlyes(4),
    ]);
  });

  test("follows the most recent set, not the lowest position", () => {
    // Bench logged again at 18:25, after a rows set at 18:20.
    const benchLater = { ...bench, sets: logged("18:01", "18:25") };
    const rowsLogged = { ...rows, sets: logged("18:20") };
    assert.deepEqual(addForToday([benchLater, incline, rowsLogged], flyes), [
      benchLater,
      newFlyes(2),
      { ...incline, position: 3 },
      { ...rowsLogged, position: 4 },
    ]);
  });

  test("goes at the end when nothing is logged", () => {
    const list = todayList(slots);
    assert.deepEqual(addForToday(list, flyes), [...list, newFlyes(4)]);
  });

  test("is position 1 in an empty freeform list", () => {
    assert.deepEqual(addForToday([], flyes), [newFlyes(1)]);
  });

  test("a removed row still holds its place and moves down", () => {
    const removed = { ...incline, removed_at: at("18:10") };
    assert.deepEqual(addForToday([bench, removed, rows], flyes), [
      bench,
      newFlyes(2),
      { ...removed, position: 3 },
      { ...rows, position: 4 },
    ]);
  });

  test("a removed row at the end counts for the end", () => {
    const list = todayList(slots).map((row) =>
      row.position === 3 ? { ...row, removed_at: at("18:10") } : row,
    );
    assert.equal(addForToday(list, flyes).at(-1).position, 4);
  });

  test("nothing logged and a gap in positions: goes after the highest", () => {
    // Use case: freeform, before logging anything, you add dips, pull-ups
    // and curls, then remove pull-ups (positions 1, 3). Flyes go at 4, not
    // 3 (which curls already has).
    const list = [
      { ...addedRow("dips", 1), id: null },
      { ...addedRow("curls", 3), id: null },
    ];
    assert.deepEqual(
      addForToday(list, flyes).map((row) => [row.exercise_id, row.position]),
      [
        ["dips", 1],
        ["curls", 3],
        ["flyes", 4],
      ],
    );
  });

  test("nothing logged in saved rows: goes after the highest", () => {
    // Same as above, but the rows are already saved (every id is set).
    const list = [addedRow("dips", 1), addedRow("curls", 3)];
    assert.deepEqual(
      addForToday(list, flyes).map((row) => [row.exercise_id, row.position]),
      [
        ["dips", 1],
        ["curls", 3],
        ["flyes", 4],
      ],
    );
  });

  test("copies the exercise's measurement type", () => {
    const plank = { id: "plank", measurement_type: "time" };
    const result = addForToday([], plank);
    assert.equal(result[0].exercise_id, "plank");
    assert.equal(result[0].measurement_type, "time");
  });

  test("doesn't change its inputs", () => {
    const copy = structuredClone(midWorkout);
    addForToday(midWorkout, flyes);
    assert.deepEqual(midWorkout, copy);
  });
});

describe("addToProgramDay", () => {
  // Machine press, added to Upper 1 for good. The track already exists.
  const pressSlot = {
    id: "s-press",
    track_id: "t-press",
    exercise_id: "press",
    measurement_type: "reps",
    set_count: 3,
  };
  const pressRow = (position) => ({
    ...plannedRow(pressSlot, position),
    id: null,
  });

  test("adds a planned row after the exercise you last logged", () => {
    const result = addToProgramDay(
      programWorkout,
      midWorkout,
      slots,
      pressSlot,
    );
    assert.deepEqual(result.rows, [
      bench,
      pressRow(2),
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ]);
  });

  test("adds the slot at the matching place in the day", () => {
    const result = addToProgramDay(
      programWorkout,
      midWorkout,
      slots,
      pressSlot,
    );
    assert.deepEqual(result.slots, [
      benchSlot,
      { ...pressSlot, position: 2 },
      { ...inclineSlot, position: 3 },
      { ...rowsSlot, position: 4 },
    ]);
  });

  test("slot positions with gaps: only later slots move", () => {
    // Day positions 1, 5, 9; bench (1) was last logged.
    const gappy = [
      benchSlot,
      { ...inclineSlot, position: 5 },
      { ...rowsSlot, position: 9 },
    ];
    const result = addToProgramDay(
      programWorkout,
      midWorkout,
      gappy,
      pressSlot,
    );
    assert.deepEqual(result.slots, [
      benchSlot,
      { ...pressSlot, position: 2 },
      { ...inclineSlot, position: 6 },
      { ...rowsSlot, position: 10 },
    ]);
  });

  test("anchor added for today: uses the nearest planned row before it", () => {
    // Bench (1), flyes added for today (2) and logged last, incline (3),
    // rows (4). The new slot goes after bench's slot.
    const list = [
      bench,
      addedRow("flyes", 2, { sets: logged("18:15") }),
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ];
    const result = addToProgramDay(programWorkout, list, slots, pressSlot);
    assert.deepEqual(
      result.rows.map((row) => [row.exercise_id, row.position]),
      [
        ["bench", 1],
        ["flyes", 2],
        ["press", 3],
        ["incline", 4],
        ["rows", 5],
      ],
    );
    assert.deepEqual(
      result.slots.map((slot) => [slot.id, slot.position]),
      [
        ["s-bench", 1],
        ["s-press", 2],
        ["s-incline", 3],
        ["s-rows", 4],
      ],
    );
  });

  test("anchor with no planned row before it: the slot goes first", () => {
    // Flyes added for today at the top and logged; nothing else logged.
    const list = [
      addedRow("flyes", 1, { sets: logged("18:15") }),
      { ...bench, position: 2, sets: [] },
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ];
    const result = addToProgramDay(programWorkout, list, slots, pressSlot);
    assert.deepEqual(
      result.slots.map((slot) => [slot.id, slot.position]),
      [
        ["s-press", 1],
        ["s-bench", 2],
        ["s-incline", 3],
        ["s-rows", 4],
      ],
    );
  });

  test("a removed row's slot still marks the place in the day", () => {
    // Bench (1), incline removed (2), flyes added for today (3) and logged
    // last, rows (4). The nearest planned row before flyes is the removed
    // incline, whose slot is still on the day, so press goes after it.
    const list = [
      bench,
      { ...incline, removed_at: at("18:12") },
      addedRow("flyes", 3, { sets: logged("18:20") }),
      { ...rows, position: 4 },
    ];
    const result = addToProgramDay(programWorkout, list, slots, pressSlot);
    assert.deepEqual(
      result.rows.map((row) => [row.exercise_id, row.position]),
      [
        ["bench", 1],
        ["incline", 2],
        ["flyes", 3],
        ["press", 4],
        ["rows", 5],
      ],
    );
    assert.deepEqual(
      result.slots.map((slot) => [slot.id, slot.position]),
      [
        ["s-bench", 1],
        ["s-incline", 2],
        ["s-press", 3],
        ["s-rows", 4],
      ],
    );
  });

  test("goes after the anchor's slot position, not its row position", () => {
    // Day positions 1, 5, 9 (gaps from earlier deletes). Incline is row 2
    // but slot 5, and was logged last, so press goes at slot 6.
    const gappy = [
      benchSlot,
      { ...inclineSlot, position: 5 },
      { ...rowsSlot, position: 9 },
    ];
    const list = [bench, { ...incline, sets: logged("18:12") }, rows];
    const result = addToProgramDay(programWorkout, list, gappy, pressSlot);
    assert.deepEqual(
      result.slots.map((slot) => [slot.id, slot.position]),
      [
        ["s-bench", 1],
        ["s-incline", 5],
        ["s-press", 6],
        ["s-rows", 10],
      ],
    );
  });

  test("a gap in row positions before the anchor", () => {
    // Bench (1) logged, flyes added at 2 then removed (gap), curls added
    // at 3 and logged last, incline (4), rows (5). The nearest planned row
    // before curls is bench, so press goes after bench's slot.
    const list = [
      bench,
      addedRow("curls", 3, { sets: logged("18:20") }),
      { ...incline, position: 4 },
      { ...rows, position: 5 },
    ];
    const result = addToProgramDay(programWorkout, list, slots, pressSlot);
    assert.deepEqual(
      result.rows.map((row) => [row.exercise_id, row.position]),
      [
        ["bench", 1],
        ["curls", 3],
        ["press", 4],
        ["incline", 5],
        ["rows", 6],
      ],
    );
    assert.deepEqual(
      result.slots.map((slot) => [slot.id, slot.position]),
      [
        ["s-bench", 1],
        ["s-press", 2],
        ["s-incline", 3],
        ["s-rows", 4],
      ],
    );
  });

  test("no planned row before the anchor, slots start above 1", () => {
    // Day positions 3, 5, 9 (the first slots were deleted). Flyes added at
    // the top and logged. Press takes the first slot's position (3).
    const gappy = [
      { ...benchSlot, position: 3 },
      { ...inclineSlot, position: 5 },
      { ...rowsSlot, position: 9 },
    ];
    const list = [
      addedRow("flyes", 1, { sets: logged("18:15") }),
      { ...bench, position: 2, sets: [] },
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ];
    const result = addToProgramDay(programWorkout, list, gappy, pressSlot);
    assert.deepEqual(
      result.slots.map((slot) => [slot.id, slot.position]),
      [
        ["s-press", 3],
        ["s-bench", 4],
        ["s-incline", 6],
        ["s-rows", 10],
      ],
    );
  });

  test("a slot id equal to an exercise id doesn't mix up rows", () => {
    // Ids from different tables aren't guaranteed to differ. Here the new
    // slot's id matches bench's exercise_id, and bench comes first.
    const clash = { ...pressSlot, id: "bench" };
    const result = addToProgramDay(programWorkout, midWorkout, slots, clash);
    assert.deepEqual(result.rows, [
      bench,
      { ...plannedRow(clash, 2), id: null },
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ]);
  });

  test("an exercise already added for today: the logged row is untouched", () => {
    // Use case: you add flyes for today and log a set, then decide flyes
    // belong in the program. The new planned row goes after the logged
    // flyes row, which stays an added row.
    const flyesSlot = {
      id: "s-flyes",
      track_id: "t-flyes",
      exercise_id: "flyes",
      measurement_type: "reps",
      set_count: 3,
    };
    const loggedFlyes = addedRow("flyes", 2, { sets: logged("18:10") });
    const list = [
      bench,
      loggedFlyes,
      { ...incline, position: 3 },
      { ...rows, position: 4 },
    ];
    const result = addToProgramDay(programWorkout, list, slots, flyesSlot);
    assert.deepEqual(result.rows, [
      bench,
      loggedFlyes,
      { ...plannedRow(flyesSlot, 3), id: null },
      { ...incline, position: 4 },
      { ...rows, position: 5 },
    ]);
  });

  test("goes last when nothing is logged", () => {
    const result = addToProgramDay(
      programWorkout,
      todayList(slots),
      slots,
      pressSlot,
    );
    assert.deepEqual(result.rows.at(-1), pressRow(4));
    assert.deepEqual(result.slots.at(-1), { ...pressSlot, position: 4 });
  });

  test("throws in an off-program day", () => {
    assert.throws(() =>
      addToProgramDay(offDayWorkout, midWorkout, slots, pressSlot),
    );
  });

  test("throws in a freeform workout", () => {
    assert.throws(() => addToProgramDay(freeformWorkout, [], [], pressSlot));
  });

  test("doesn't change its inputs", () => {
    const copy = structuredClone(midWorkout);
    const slotsCopy = structuredClone(slots);
    const newCopy = structuredClone(pressSlot);
    addToProgramDay(programWorkout, midWorkout, slots, pressSlot);
    assert.deepEqual(midWorkout, copy);
    assert.deepEqual(slots, slotsCopy);
    assert.deepEqual(pressSlot, newCopy);
  });
});
