/*
 * The fake data store (records 015, 016): the foundation and the exercise
 * functions. More functions arrive with their screens.
 *
 * Every function is async. Rows use the table columns in
 * docs/data-model.md, minus user_id; times are Dates. Returned rows are
 * copies. Errors are StoreError objects: error.code says what happened and
 * error.message is a sentence a screen can show.
 *
 * FOUNDATION
 *   First use: with nothing saved, the store starts with the seeded split
 *   (seed.js): 21 exercises, one active program "4-day split" with 4 days
 *   and 23 slots, Upper 1 next, no workouts. A lift on two days (lateral
 *   raise, seated calf raise) has one exercise and one shared track.
 *
 *   All or nothing: a write that throws saves nothing.
 *
 *   Saved data that can't be read starts again from the seeded split. A
 *   save the browser refuses (storage full) throws "save_failed".
 *
 *   setDelay(ms), getDelay()
 *     Where it fits: the dev menu. How long every call waits before
 *     answering, so loading states show. 400 ms in development, 0 in tests.
 *     The chosen delay is remembered across reloads.
 *
 *   failNextSave()
 *     Where it fits: the dev menu, to build the retry path (req 22). The next
 *     write throws "save_failed" and saves nothing; the one after works.
 *     Reads aren't affected. failNextSave(false) takes it back.
 *
 *   isFailNextArmed() -> boolean
 *     Where it fits: the dev menu's button label. True from failNextSave()
 *     until a write has failed.
 *
 *   resetData()   back to the seeded split.
 *   emptyData()   every table empty: the first-run empty state.
 *
 *   loadMockupWorkout()
 *     Where it fits: the dev menu, to compare a screen with the style
 *     mockup (docs/style.md). The seeded split, plus:
 *       - two timed lifts at the end of Lower 1, two sets each: Dead hang
 *         (45 s target) and Plank (no target: as long as you can). 23
 *         exercises in all.
 *       - Lower 1 as the program's next day, and an open program workout
 *         on it.
 *       - logged sets, each carrying its track's target:
 *           Hack squat        8 at 100, 7 at 100, 5 at 90 lb (all 3 done)
 *           Seated leg curl   8 at 90 lb (1 of 3)
 *           Hip thrust        3 × 7 at 120 lb
 *           Hip abduction     3 × 12 at 175 lb
 *         Nothing else logged. Only those four lifts have workout rows,
 *         each at its slot's position.
 *
 * EXERCISES (req 1–3)
 *   listExercises() -> [exercise]
 *     Where it fits: the exercise list and the exercise pickers. Every
 *     exercise, A to Z ignoring case.
 *
 *   loadExercise(id) -> { exercise, is_logged, on_program }
 *     Where it fits: the exercise editor. is_logged: it has at least one
 *     logged set, so its measurement type is locked (req 3, 017). A
 *     workout row with no sets, such as one removed from today, doesn't
 *     count. on_program: a track uses it, so it can't be deleted, and a type
 *     change clears its targets (the editor can warn).
 *     Throws "not_found" for an unknown id.
 *
 *   createExercise(row) -> exercise
 *     row: { name, measurement_type, equipment, base_weight_lb, plate_sides }
 *     from exerciseRow in src/core/guards.js (already checked and trimmed).
 *     Returns the saved row with a new random id and created_at = now.
 *     Throws "name_taken" when another exercise has the same name, trimmed
 *     and ignoring case.
 *
 *   updateExercise(id, row) -> exercise
 *     Same row shape. Returns the saved exercise; id and created_at stay.
 *     A new measurement type (017):
 *       - is copied onto the exercise's tracks, clearing what the type
 *         can't hold. To time: no rule, rep range, rep target or weight.
 *         To reps: no seconds target (AMRAP at Bodyweight). To done:
 *         neither.
 *       - is copied onto its workout rows (none have sets, or it would be
 *         locked), clearing any confirmed next reps and weight.
 *     Throws:
 *       "not_found"    unknown id
 *       "name_taken"   another exercise has that name (its own is fine)
 *       "type_locked"  the type changed and the exercise has logged sets
 *
 *   deleteExercise(id)
 *     Deletes its workout rows too; they have no sets, or it would be
 *     refused (017). Throws "not_found" for an unknown id, and "in_use"
 *     when it has logged sets or is on a program (010).
 *
 * Choices:
 *   - The store refuses only what the database will; core checks the rest.
 *   - Tests reach into localStorage only to set up workouts, which no store
 *     function can create yet, and to break the saved data on purpose.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  StoreError,
  setDelay,
  getDelay,
  failNextSave,
  isFailNextArmed,
  resetData,
  emptyData,
  loadMockupWorkout,
  listExercises,
  loadExercise,
  createExercise,
  updateExercise,
  deleteExercise,
} from "./store.js";

const DATA_KEY = "lift-data-v2";

// A new reps exercise, as exerciseRow returns it.
const goblet = {
  name: "Goblet squat",
  measurement_type: "reps",
  equipment: "dumbbells",
  base_weight_lb: null,
  plate_sides: null,
};

// The saved tables, read straight from storage.
function savedTables() {
  return JSON.parse(localStorage.getItem(DATA_KEY));
}

// Pretends the exercise was logged once: a submitted freeform workout with
// one workout exercise for it and one set of 8 at 25 lb, straight into
// storage.
function markLogged(exerciseId) {
  const tables = savedTables();
  tables.workouts.push({
    id: "w1",
    kind: "freeform",
    status: "submitted",
    day_id: null,
    started_at: "2026-11-17T18:00:00Z",
    submitted_at: "2026-11-17T19:00:00Z",
  });
  tables.workout_exercises.push({
    id: "we1",
    workout_id: "w1",
    exercise_id: exerciseId,
    measurement_type: "reps",
    slot_id: null,
    position: 1,
    next_reps: null,
    next_weight_lb: null,
    confirmed_at: null,
    removed_at: null,
  });
  tables.sets.push({
    id: "set1",
    workout_exercise_id: "we1",
    measurement_type: "reps",
    set_number: 1,
    target_reps: null,
    target_weight_lb: null,
    target_seconds: null,
    reps: 8,
    weight_lb: 25,
    seconds: null,
    done: null,
    logged_at: "2026-11-17T18:10:00Z",
  });
  localStorage.setItem(DATA_KEY, JSON.stringify(tables));
}

// Pretends the exercise was planned, confirmed at 8 reps and 25 lb, then
// removed from today in a submitted program workout (req 28): a workout row
// with removed_at and no sets. The confirmed target is left in on purpose,
// to check a type change clears it. Not logged (017).
function markRemovedFromToday(exerciseId) {
  const tables = savedTables();
  tables.workouts.push({
    id: "w2",
    kind: "program",
    status: "submitted",
    day_id: "day-upper-1",
    started_at: "2026-11-18T18:00:00Z",
    submitted_at: "2026-11-18T19:00:00Z",
  });
  tables.workout_exercises.push({
    id: "we2",
    workout_id: "w2",
    exercise_id: exerciseId,
    measurement_type: "reps",
    slot_id: null,
    position: 1,
    next_reps: 8,
    next_weight_lb: 25,
    confirmed_at: null,
    removed_at: "2026-11-18T18:05:00Z",
  });
  localStorage.setItem(DATA_KEY, JSON.stringify(tables));
}

// Expects promise to reject with a StoreError carrying this code.
async function expectStoreError(promise, code) {
  const error = await promise.catch((caught) => caught);
  expect(error).toBeInstanceOf(StoreError);
  expect(error.code).toBe(code);
  expect(error.message).not.toBe("");
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  setDelay(0);
  failNextSave(false);
  vi.useRealTimers();
});

describe("first use", () => {
  test("starts with the seeded split", async () => {
    const exercises = await listExercises();
    expect(exercises).toHaveLength(21);
    const tables = savedTables();
    expect(tables.programs).toEqual([
      expect.objectContaining({
        name: "4-day split",
        is_active: true,
        next_day_id: "day-upper-1",
      }),
    ]);
    expect(tables.days.map((day) => day.name)).toEqual([
      "Upper 1",
      "Lower 1",
      "Upper 2",
      "Lower 2",
    ]);
    expect(tables.slots).toHaveLength(23);
    expect(tables.workouts).toEqual([]);
  });

  test("a lift on two days shares one exercise and one track", async () => {
    await listExercises();
    const tables = savedTables();
    const lateral = tables.slots.filter(
      (slot) => slot.exercise_id === "ex-lateral-raise-machine",
    );
    expect(lateral.map((slot) => slot.day_id)).toEqual([
      "day-upper-1",
      "day-upper-2",
    ]);
    expect(new Set(lateral.map((slot) => slot.track_id)).size).toBe(1);
  });

  test("seeds double progression, AMRAP and Bodyweight as in the split", async () => {
    await listExercises();
    const tables = savedTables();
    const track = (id) => tables.tracks.find((each) => each.id === id);
    expect(track("track-tricep-pushdown")).toMatchObject({
      rule: "double",
      rep_min: 8,
      rep_max: 10,
      target_reps: 9,
      weight_lb: 42.5,
      increment_lb: 5,
    });
    expect(track("track-seated-calf-raise")).toMatchObject({
      rule: "none",
      target_reps: null,
      weight_lb: 165,
    });
    expect(track("track-dips")).toMatchObject({
      rule: "none",
      target_reps: null,
      weight_lb: null,
    });
    const exercise = (id) => tables.exercises.find((each) => each.id === id);
    expect(exercise("ex-hack-squat")).toMatchObject({
      equipment: "plate_machine",
      base_weight_lb: null,
      plate_sides: 2,
    });
    expect(exercise("ex-cable-row").equipment).toBe("stack");
    expect(exercise("ex-dips").equipment).toBe("bodyweight");
    expect(tables.plates.map((plate) => plate.weight_lb)).toEqual([
      45, 35, 25, 10, 5, 2.5,
    ]);
  });
});

describe("dev tools", () => {
  test("no delay in tests", () => {
    expect(getDelay()).toBe(0);
  });

  test("calls wait the chosen delay before answering", async () => {
    vi.useFakeTimers();
    setDelay(400);
    let answered = false;
    const pending = listExercises().then(() => {
      answered = true;
    });
    await vi.advanceTimersByTimeAsync(399);
    expect(answered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(answered).toBe(true);
  });

  test("the chosen delay is remembered", () => {
    setDelay(2000);
    expect(localStorage.getItem("lift-dev-delay")).toBe("2000");
  });

  test("failNextSave fails one write and saves nothing", async () => {
    failNextSave();
    await expectStoreError(createExercise(goblet), "save_failed");
    expect(await listExercises()).toHaveLength(21);
    await createExercise(goblet);
    expect(await listExercises()).toHaveLength(22);
  });

  test("isFailNextArmed is true until the failure happens", async () => {
    expect(isFailNextArmed()).toBe(false);
    failNextSave();
    expect(isFailNextArmed()).toBe(true);
    await expectStoreError(createExercise(goblet), "save_failed");
    expect(isFailNextArmed()).toBe(false);
  });

  test("failNextSave(false) takes it back", async () => {
    failNextSave();
    failNextSave(false);
    expect(isFailNextArmed()).toBe(false);
    await createExercise(goblet);
    expect(await listExercises()).toHaveLength(22);
  });

  test("failNextSave doesn't affect reads", async () => {
    failNextSave();
    expect(await listExercises()).toHaveLength(21);
    await expectStoreError(createExercise(goblet), "save_failed");
  });

  test("emptyData empties every table; resetData brings the split back", async () => {
    await emptyData();
    expect(await listExercises()).toEqual([]);
    expect(savedTables().programs).toEqual([]);
    await resetData();
    expect(await listExercises()).toHaveLength(21);
  });
});

describe("loadMockupWorkout", () => {
  test("adds Dead hang and Plank as timed lifts at the end of Lower 1", async () => {
    await loadMockupWorkout();
    expect(await listExercises()).toHaveLength(23);
    const tables = savedTables();
    const lower1 = tables.slots
      .filter((slot) => slot.day_id === "day-lower-1")
      .sort((a, b) => a.position - b.position);
    expect(lower1.map((slot) => slot.exercise_id)).toEqual([
      "ex-hack-squat",
      "ex-seated-leg-curl",
      "ex-smith-machine-hip-thrust",
      "ex-seated-leg-extension",
      "ex-hip-abduction",
      "ex-seated-calf-raise",
      "ex-dead-hang",
      "ex-plank",
    ]);
    expect(lower1.slice(6).map((slot) => slot.set_count)).toEqual([2, 2]);
    const track = (id) => tables.tracks.find((each) => each.id === id);
    expect(track("track-dead-hang")).toMatchObject({
      measurement_type: "time",
      rule: "none",
      target_reps: null,
      weight_lb: null,
      target_seconds: 45,
    });
    expect(track("track-plank").target_seconds).toBe(null);
  });

  test("opens a Lower 1 workout, the program's next day", async () => {
    await loadMockupWorkout();
    const tables = savedTables();
    expect(tables.programs[0].next_day_id).toBe("day-lower-1");
    expect(tables.workouts).toEqual([
      expect.objectContaining({
        kind: "program",
        status: "open",
        day_id: "day-lower-1",
        submitted_at: null,
      }),
    ]);
  });

  test("logs the mockup's sets, with their targets", async () => {
    await loadMockupWorkout();
    const tables = savedTables();
    const logged = (exerciseId) => {
      const row = tables.workout_exercises.find(
        (each) => each.exercise_id === exerciseId,
      );
      return tables.sets
        .filter((set) => set.workout_exercise_id === row.id)
        .sort((a, b) => a.set_number - b.set_number)
        .map((set) => [set.reps, set.weight_lb]);
    };
    expect(logged("ex-hack-squat")).toEqual([
      [8, 100],
      [7, 100],
      [5, 90],
    ]);
    expect(logged("ex-seated-leg-curl")).toEqual([[8, 90]]);
    expect(logged("ex-smith-machine-hip-thrust")).toEqual([
      [7, 120],
      [7, 120],
      [7, 120],
    ]);
    expect(logged("ex-hip-abduction")).toEqual([
      [12, 175],
      [12, 175],
      [12, 175],
    ]);
    expect(tables.sets).toHaveLength(10);
    // Hack squat's target is 8 reps at 100 lb, so set 3 shows as lighter.
    expect(tables.sets[2]).toMatchObject({
      target_reps: 8,
      target_weight_lb: 100,
      target_seconds: null,
    });
  });

  test("only logged lifts have workout rows, at their slot's position", async () => {
    await loadMockupWorkout();
    const rows = savedTables().workout_exercises;
    expect(rows.map((row) => [row.exercise_id, row.position])).toEqual([
      ["ex-hack-squat", 1],
      ["ex-seated-leg-curl", 2],
      ["ex-smith-machine-hip-thrust", 3],
      ["ex-hip-abduction", 5],
    ]);
  });

  test("a logged lift's type is locked, as in a real workout", async () => {
    await loadMockupWorkout();
    const { is_logged } = await loadExercise("ex-hack-squat");
    expect(is_logged).toBe(true);
  });
});

describe("saved data", () => {
  test("unreadable saved data starts again from the split", async () => {
    localStorage.setItem(DATA_KEY, "{not json");
    expect(await listExercises()).toHaveLength(21);
    expect(savedTables().programs).toHaveLength(1);
  });

  test("a save the browser refuses throws save_failed, saves nothing", async () => {
    await listExercises(); // seed
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      });
    await expectStoreError(createExercise(goblet), "save_failed");
    setItem.mockRestore();
    expect(await listExercises()).toHaveLength(21);
  });
});

describe("listExercises", () => {
  test("A to Z, ignoring case", async () => {
    await emptyData();
    await createExercise({ ...goblet, name: "bench press" });
    await createExercise({ ...goblet, name: "Arnold press" });
    await createExercise({ ...goblet, name: "Curl" });
    const names = (await listExercises()).map((each) => each.name);
    expect(names).toEqual(["Arnold press", "bench press", "Curl"]);
  });

  test("returns copies", async () => {
    const first = await listExercises();
    first[0].name = "Changed";
    const second = await listExercises();
    expect(second[0].name).not.toBe("Changed");
  });
});

describe("loadExercise", () => {
  test("a new exercise is neither logged nor on a program", async () => {
    const saved = await createExercise(goblet);
    expect(await loadExercise(saved.id)).toEqual({
      exercise: saved,
      is_logged: false,
      on_program: false,
    });
  });

  test("a seeded lift is on a program", async () => {
    const result = await loadExercise("ex-hack-squat");
    expect(result.exercise.name).toBe("Hack squat");
    expect(result.on_program).toBe(true);
    expect(result.is_logged).toBe(false);
  });

  test("a logged exercise says so", async () => {
    await listExercises(); // seed
    markLogged("ex-hack-squat");
    expect((await loadExercise("ex-hack-squat")).is_logged).toBe(true);
  });

  test("one removed from today with no sets isn't logged", async () => {
    await listExercises(); // seed
    markRemovedFromToday("ex-hack-squat");
    expect((await loadExercise("ex-hack-squat")).is_logged).toBe(false);
  });

  test("throws for an unknown id", async () => {
    await expectStoreError(loadExercise("nope"), "not_found");
  });
});

describe("createExercise", () => {
  test("saves it with a new id and time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-05T18:00:00Z"));
    const saved = await createExercise(goblet);
    expect(saved).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      ...goblet,
      created_at: new Date("2026-12-05T18:00:00Z"),
    });
    expect(await listExercises()).toContainEqual(saved);
  });

  test("times come back as Dates after a reload", async () => {
    const saved = await createExercise(goblet);
    const loaded = await loadExercise(saved.id);
    expect(loaded.exercise.created_at).toBeInstanceOf(Date);
  });

  test("refuses a name already used, ignoring case and spaces at the ends", async () => {
    await expectStoreError(
      createExercise({ ...goblet, name: "  hack SQUAT " }),
      "name_taken",
    );
    expect(await listExercises()).toHaveLength(21);
  });
});

describe("updateExercise", () => {
  test("saves the new values; id and created_at stay", async () => {
    const saved = await createExercise(goblet);
    const updated = await updateExercise(saved.id, {
      name: "Goblet squat (cable)",
      measurement_type: "reps",
      equipment: "stack",
      base_weight_lb: null,
      plate_sides: null,
    });
    expect(updated).toEqual({
      ...saved,
      name: "Goblet squat (cable)",
      equipment: "stack",
    });
    expect((await loadExercise(saved.id)).exercise).toEqual(updated);
  });

  test("keeping its own name isn't a clash", async () => {
    const saved = await createExercise(goblet);
    const updated = await updateExercise(saved.id, {
      ...goblet,
      name: "GOBLET SQUAT",
    });
    expect(updated.name).toBe("GOBLET SQUAT");
  });

  test("refuses another exercise's name", async () => {
    const saved = await createExercise(goblet);
    await expectStoreError(
      updateExercise(saved.id, { ...goblet, name: "Dips" }),
      "name_taken",
    );
  });

  test("an unlogged exercise off any program can change type", async () => {
    const saved = await createExercise(goblet);
    const updated = await updateExercise(saved.id, {
      name: "Goblet squat",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
    });
    expect(updated.measurement_type).toBe("time");
  });

  test("refuses a type change once logged", async () => {
    const saved = await createExercise(goblet);
    markLogged(saved.id);
    await expectStoreError(
      updateExercise(saved.id, {
        name: "Goblet squat",
        measurement_type: "time",
        equipment: null,
        base_weight_lb: null,
        plate_sides: null,
      }),
      "type_locked",
    );
  });

  test("a logged exercise can still be renamed", async () => {
    const saved = await createExercise(goblet);
    markLogged(saved.id);
    const updated = await updateExercise(saved.id, {
      ...goblet,
      name: "Goblet",
    });
    expect(updated.name).toBe("Goblet");
  });

  test("reps to time: the track keeps only what a timed track can hold", async () => {
    // Hack squat: double progression 6-8, 8 reps at 100 lb.
    await updateExercise("ex-hack-squat", {
      name: "Hack squat hold",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
    });
    const track = savedTables().tracks.find(
      (each) => each.id === "track-hack-squat",
    );
    expect(track).toMatchObject({
      measurement_type: "time",
      rule: "none",
      rep_min: null,
      rep_max: null,
      target_reps: null,
      weight_lb: null,
      target_seconds: null,
      increment_lb: 5,
    });
  });

  test("time to reps: the seconds target goes, leaving AMRAP at Bodyweight", async () => {
    // Hack squat, first made timed with a 45 s target on its track.
    await updateExercise("ex-hack-squat", {
      name: "Hack squat",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
    });
    const tables = savedTables();
    tables.tracks.find(
      (each) => each.id === "track-hack-squat",
    ).target_seconds = 45;
    localStorage.setItem(DATA_KEY, JSON.stringify(tables));

    await updateExercise("ex-hack-squat", {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: null,
      plate_sides: 2,
    });
    const track = savedTables().tracks.find(
      (each) => each.id === "track-hack-squat",
    );
    expect(track).toMatchObject({
      measurement_type: "reps",
      rule: "none",
      target_reps: null,
      weight_lb: null,
      target_seconds: null,
    });
  });

  test("a track shared by two days changes once for both", async () => {
    // Lateral raise machine is on Upper 1 and Upper 2 with one track.
    await updateExercise("ex-lateral-raise-machine", {
      name: "Lateral raise machine",
      measurement_type: "done",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
    });
    const tracks = savedTables().tracks.filter(
      (each) => each.exercise_id === "ex-lateral-raise-machine",
    );
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      measurement_type: "done",
      rule: "none",
      target_reps: null,
      weight_lb: null,
      target_seconds: null,
    });
  });

  test("one removed from today with no sets can change type; its row follows", async () => {
    await listExercises(); // seed
    markRemovedFromToday("ex-hack-squat");
    await updateExercise("ex-hack-squat", {
      name: "Hack squat",
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
    });
    const row = savedTables().workout_exercises.find(
      (each) => each.id === "we2",
    );
    expect(row).toMatchObject({
      measurement_type: "time",
      next_reps: null,
      next_weight_lb: null,
    });
  });

  test("a refused type change saves nothing", async () => {
    await listExercises(); // seed
    markLogged("ex-hack-squat");
    await expectStoreError(
      updateExercise("ex-hack-squat", {
        name: "Hack squat hold",
        measurement_type: "time",
        equipment: null,
        base_weight_lb: null,
        plate_sides: null,
      }),
      "type_locked",
    );
    const track = savedTables().tracks.find(
      (each) => each.id === "track-hack-squat",
    );
    expect(track.measurement_type).toBe("reps");
    expect(track.target_reps).toBe(8);
    expect((await loadExercise("ex-hack-squat")).exercise.name).toBe(
      "Hack squat",
    );
  });

  test("refuses an equipment change once logged", async () => {
    const saved = await createExercise(goblet);
    markLogged(saved.id);
    await expectStoreError(
      updateExercise(saved.id, { ...goblet, equipment: "stack" }),
      "equipment_locked",
    );
  });

  test("counting the sled moves the whole history by the sled", async () => {
    // Hack squat, logged by plates only: a set of 8 at 25 lb, and a set on
    // the empty sled (no plates). Its track targets 100 lb, and one
    // workout confirmed 100 lb for next time.
    await listExercises(); // seed
    markLogged("ex-hack-squat");
    const tables = savedTables();
    tables.sets.push({
      id: "set2",
      workout_exercise_id: "we1",
      measurement_type: "reps",
      set_number: 2,
      target_reps: null,
      target_weight_lb: null,
      target_seconds: null,
      reps: 12,
      weight_lb: null,
      seconds: null,
      done: null,
      logged_at: "2026-11-17T18:12:00Z",
    });
    const workoutRow = tables.workout_exercises.find((row) => row.id === "we1");
    workoutRow.next_reps = 8;
    workoutRow.next_weight_lb = 100;
    workoutRow.confirmed_at = "2026-11-17T19:00:00Z";
    localStorage.setItem(DATA_KEY, JSON.stringify(tables));

    // Switch on "Count the sled's weight": 118 lb.
    await updateExercise("ex-hack-squat", {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      plate_sides: 2,
    });

    const after = savedTables();
    const set = (id) => after.sets.find((each) => each.id === id);
    expect(set("set1").weight_lb).toBe(143);
    expect(set("set2").weight_lb).toBe(118);
    // A freeform set has no target, and still has none.
    expect(set("set1").target_weight_lb).toBe(null);
    expect(
      after.tracks.find((each) => each.id === "track-hack-squat").weight_lb,
    ).toBe(218);
    expect(
      after.workout_exercises.find((row) => row.id === "we1").next_weight_lb,
    ).toBe(218);
    // Other exercises don't move.
    expect(
      after.tracks.find((each) => each.id === "track-incline-leg-press")
        .weight_lb,
    ).toBe(110);
  });

  test("turning the sled count off again puts everything back", async () => {
    await listExercises(); // seed
    markLogged("ex-hack-squat");
    const counted = {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      plate_sides: 2,
    };
    await updateExercise("ex-hack-squat", counted);
    await updateExercise("ex-hack-squat", { ...counted, base_weight_lb: null });

    const after = savedTables();
    expect(after.sets.find((each) => each.id === "set1").weight_lb).toBe(25);
    expect(
      after.tracks.find((each) => each.id === "track-hack-squat").weight_lb,
    ).toBe(100);
  });

  test("a weight at or below 0 after the shift becomes no weight", async () => {
    // Use case: a set logged at 100 lb while the 118 lb sled was counted,
    // then the count is turned off.
    const legPress = {
      name: "Incline leg press",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      plate_sides: 2,
    };
    await updateExercise("ex-incline-leg-press", legPress);
    markLogged("ex-incline-leg-press");
    const tables = savedTables();
    tables.sets.find((each) => each.id === "set1").weight_lb = 100;
    localStorage.setItem(DATA_KEY, JSON.stringify(tables));

    await updateExercise("ex-incline-leg-press", {
      ...legPress,
      base_weight_lb: null,
    });
    expect(
      savedTables().sets.find((each) => each.id === "set1").weight_lb,
    ).toBe(null);
  });

  test("an unconfirmed next weight doesn't move", async () => {
    // markRemovedFromToday leaves 25 lb in next_weight_lb, never confirmed.
    await listExercises(); // seed
    markRemovedFromToday("ex-hack-squat");
    await updateExercise("ex-hack-squat", {
      name: "Hack squat",
      measurement_type: "reps",
      equipment: "plate_machine",
      base_weight_lb: 118,
      plate_sides: 2,
    });
    expect(
      savedTables().workout_exercises.find((row) => row.id === "we2")
        .next_weight_lb,
    ).toBe(25);
  });

  test("throws for an unknown id", async () => {
    await expectStoreError(updateExercise("nope", goblet), "not_found");
  });
});

describe("deleteExercise", () => {
  test("deletes an unused exercise", async () => {
    const saved = await createExercise(goblet);
    await deleteExercise(saved.id);
    expect(await listExercises()).not.toContainEqual(saved);
    await expectStoreError(loadExercise(saved.id), "not_found");
  });

  test("refuses one on a program", async () => {
    await expectStoreError(deleteExercise("ex-hack-squat"), "in_use");
  });

  test("refuses one that's logged", async () => {
    const saved = await createExercise(goblet);
    markLogged(saved.id);
    await expectStoreError(deleteExercise(saved.id), "in_use");
  });

  test("deletes one removed from today with no sets, and its row", async () => {
    const saved = await createExercise(goblet);
    markRemovedFromToday(saved.id);
    await deleteExercise(saved.id);
    await expectStoreError(loadExercise(saved.id), "not_found");
    const rows = savedTables().workout_exercises.filter(
      (each) => each.exercise_id === saved.id,
    );
    expect(rows).toEqual([]);
  });

  test("throws for an unknown id", async () => {
    await expectStoreError(deleteExercise("nope"), "not_found");
  });
});
