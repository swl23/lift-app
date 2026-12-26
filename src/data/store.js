/*
 * The data store: every screen reads and saves through these functions
 * (records 015, 016). Until Phase 4 it's a fake that keeps the tables in
 * localStorage; Phase 4 replaces each function's insides with a database
 * call, and screens don't change.
 *
 * How it works:
 *   - Every function is async and waits a simulated delay first (400 ms in
 *     development, 0 in tests), so screens show their loading states now.
 *   - A write works on a copy of the tables and saves the copy only at the
 *     end, so it saves everything or nothing.
 *   - It refuses what the database will refuse, by throwing a StoreError
 *     with a code the screen can explain. App rules live in src/core/.
 *   - Rows use the table columns in docs/data-model.md, minus user_id. Times
 *     are Date objects. Callers get copies, so changing a returned row never
 *     changes the store.
 *
 * Functions are added with the screen that needs them (016).
 */

import { baseShift, shiftWeight } from "../core/equipment.js";
import { mockupData, seedData } from "./seed.js";

// Bump the version if the tables' shape changes, so old data is replaced
// with a fresh seed instead of breaking the app.
const DATA_KEY = "lift-data-v2";
const DELAY_KEY = "lift-dev-delay";

const DEFAULT_DELAY_MS = 400;

const MESSAGES = {
  save_failed: "Couldn't save. Check your connection and try again.",
  not_found: "That item no longer exists.",
  name_taken: "You already have an exercise with that name.",
  in_use:
    "This exercise has logged sets or is on a program, so it can't be deleted.",
  type_locked:
    "This exercise has logged sets, so its measurement type can't change.",
  equipment_locked:
    "This exercise has logged sets, so its equipment can't change.",
};

// The error every store function throws. error.code is one of the keys in
// MESSAGES; error.message is a sentence the screen can show as is.
class StoreError extends Error {
  constructor(code) {
    super(MESSAGES[code]);
    this.name = "StoreError";
    this.code = code;
  }
}

// ---------- Dev tools: delay and failures ----------

function startingDelay() {
  if (import.meta.env.MODE === "test") {
    return 0;
  }
  const saved = localStorage.getItem(DELAY_KEY);
  const ms = Number(saved);
  return saved !== null && ms >= 0 ? ms : DEFAULT_DELAY_MS;
}

let delayMs = startingDelay();
let failNext = false;

// How long every store call waits, in ms. Remembered across reloads.
function setDelay(ms) {
  delayMs = ms;
  localStorage.setItem(DELAY_KEY, String(ms));
}

function getDelay() {
  return delayMs;
}

// The next write throws a "save_failed" StoreError and saves nothing.
// failNextSave(false) takes that back (tests use it to start clean).
function failNextSave(armed = true) {
  failNext = armed;
}

// Whether that failure is still waiting for a write. The Dev menu reads it,
// so its button resets once the failure has happened.
function isFailNextArmed() {
  return failNext;
}

function wait() {
  if (delayMs === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

// ---------- Reading and writing the tables ----------

// Turns the text times JSON stores back into Dates: every column ending in
// "_at" is a time.
function reviveDates(key, value) {
  if (key.endsWith("_at") && typeof value === "string") {
    return new Date(value);
  }
  return value;
}

// Missing or unreadable saved data starts again from the seed, as on a
// fresh install, instead of breaking every screen.
function readTables() {
  const saved = localStorage.getItem(DATA_KEY);
  if (saved !== null) {
    try {
      return JSON.parse(saved, reviveDates);
    } catch {
      // Unreadable: fall through to a fresh seed.
    }
  }
  const fresh = seedData();
  writeTables(fresh);
  return fresh;
}

// If the browser refuses to save (storage full, private mode), screens get
// the same "save_failed" error as any other failed save.
function writeTables(tables) {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(tables));
  } catch {
    throw new StoreError("save_failed");
  }
}

// Every read: wait, then hand back a copy of the answer.
async function read(pick) {
  await wait();
  return structuredClone(pick(readTables()));
}

// Every write: wait, maybe fail on purpose, change a copy of the tables,
// then save the copy. If change throws, nothing is saved.
async function write(change) {
  await wait();
  if (failNext) {
    failNext = false;
    throw new StoreError("save_failed");
  }
  const tables = readTables();
  const result = change(tables);
  writeTables(tables);
  return structuredClone(result);
}

// Back to my split, as on a fresh install.
async function resetData() {
  await wait();
  writeTables(seedData());
}

// No exercises, programs or workouts: the empty state.
async function emptyData() {
  await wait();
  const empty = Object.fromEntries(
    Object.keys(seedData()).map((table) => [table, []]),
  );
  writeTables(empty);
}

// My split with the style mockup's Lower 1 workout open and part logged,
// to compare a screen with the mockup (docs/style.md).
async function loadMockupWorkout() {
  await wait();
  writeTables(mockupData());
}

// ---------- Helpers ----------

function findOrFail(rows, id) {
  const row = rows.find((each) => each.id === id);
  if (!row) {
    throw new StoreError("not_found");
  }
  return row;
}

// The database compares names trimmed and ignoring case.
function sameName(a, b) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

// The exercise's rows in workouts, and which of those have sets.
function workoutRowsOf(tables, exerciseId) {
  return tables.workout_exercises.filter(
    (row) => row.exercise_id === exerciseId,
  );
}

function hasSets(tables, workoutExerciseId) {
  return tables.sets.some(
    (set) => set.workout_exercise_id === workoutExerciseId,
  );
}

// Logged means at least one logged set (req 3, 017). A workout row with no
// sets, such as one removed from today, doesn't count.
function isLogged(tables, exerciseId) {
  return workoutRowsOf(tables, exerciseId).some((row) =>
    hasSets(tables, row.id),
  );
}

function isOnProgram(tables, exerciseId) {
  return tables.tracks.some((track) => track.exercise_id === exerciseId);
}

// Moves a track to a new measurement type, clearing the columns that type
// can't hold (the database's check on tracks, 017):
//   reps: no seconds target, so a timed track becomes AMRAP at Bodyweight.
//   time: no reps, weight, rep range or rule; the seconds target stays.
//   done: nothing but the type.
function moveTrackToType(track, type) {
  track.measurement_type = type;
  if (type === "reps" || type === "done") {
    track.target_seconds = null;
  }
  if (type === "time" || type === "done") {
    track.rule = "none";
    track.rep_min = null;
    track.rep_max = null;
    track.target_reps = null;
    track.weight_lb = null;
  }
}

// Moves every weight of the exercise by shift_lb, after its bar or counted
// sled changed (req 32, 018). Logged weights and tracks count no weight as
// 0, so turning a sled count on gives them the sled. A set's target and a
// next weight move only when they were set: an empty target means freeform,
// and an unconfirmed next weight was never kept.
function shiftHistory(tables, exerciseId, shift_lb) {
  tables.tracks
    .filter((track) => track.exercise_id === exerciseId)
    .forEach((track) => {
      track.weight_lb = shiftWeight(track.weight_lb, shift_lb);
    });
  workoutRowsOf(tables, exerciseId).forEach((workoutRow) => {
    if (workoutRow.confirmed_at !== null) {
      workoutRow.next_weight_lb = shiftWeight(
        workoutRow.next_weight_lb,
        shift_lb,
      );
    }
    tables.sets
      .filter((set) => set.workout_exercise_id === workoutRow.id)
      .forEach((set) => {
        set.weight_lb = shiftWeight(set.weight_lb, shift_lb);
        if (set.target_weight_lb !== null) {
          set.target_weight_lb = shiftWeight(set.target_weight_lb, shift_lb);
        }
      });
  });
}

// ---------- Exercises (req 1–3) ----------

// Every exercise, A to Z.
async function listExercises() {
  return read((tables) =>
    [...tables.exercises].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    ),
  );
}

// One exercise for its editor, plus what limits editing it:
// is_logged (type is locked, req 3) and on_program (can't be deleted).
async function loadExercise(id) {
  return read((tables) => ({
    exercise: findOrFail(tables.exercises, id),
    is_logged: isLogged(tables, id),
    on_program: isOnProgram(tables, id),
  }));
}

// row: { name, measurement_type, equipment, base_weight_lb, plate_sides },
// from exerciseRow in src/core/guards.js. Returns the saved exercise with
// its id.
async function createExercise(row) {
  return write((tables) => {
    if (tables.exercises.some((each) => sameName(each.name, row.name))) {
      throw new StoreError("name_taken");
    }
    const exercise = {
      id: crypto.randomUUID(),
      name: row.name,
      measurement_type: row.measurement_type,
      equipment: row.equipment,
      base_weight_lb: row.base_weight_lb,
      plate_sides: row.plate_sides,
      created_at: new Date(),
    };
    tables.exercises.push(exercise);
    return exercise;
  });
}

// Same row shape as createExercise. A new type or equipment is refused once
// the exercise has logged sets (req 3). Otherwise, on a new type its tracks
// follow and lose the targets that don't fit, and its set-less workout rows
// follow and lose any confirmed next target (017). A new bar or counted
// sled weight moves its whole history by the difference (req 32). Returns
// the saved exercise.
async function updateExercise(id, row) {
  return write((tables) => {
    const exercise = findOrFail(tables.exercises, id);
    const nameTaken = tables.exercises.some(
      (each) => each.id !== id && sameName(each.name, row.name),
    );
    if (nameTaken) {
      throw new StoreError("name_taken");
    }

    if (row.measurement_type !== exercise.measurement_type) {
      if (isLogged(tables, id)) {
        throw new StoreError("type_locked");
      }
      tables.tracks
        .filter((track) => track.exercise_id === id)
        .forEach((track) => moveTrackToType(track, row.measurement_type));
      workoutRowsOf(tables, id).forEach((workoutRow) => {
        workoutRow.measurement_type = row.measurement_type;
        workoutRow.next_reps = null;
        workoutRow.next_weight_lb = null;
      });
    }

    if (row.equipment !== exercise.equipment && isLogged(tables, id)) {
      throw new StoreError("equipment_locked");
    }
    const shift = baseShift(exercise, row);
    if (shift !== 0) {
      shiftHistory(tables, id, shift);
    }

    exercise.name = row.name;
    exercise.measurement_type = row.measurement_type;
    exercise.equipment = row.equipment;
    exercise.base_weight_lb = row.base_weight_lb;
    exercise.plate_sides = row.plate_sides;
    return exercise;
  });
}

// Refused once the exercise has logged sets or is on a program (req 1,
// 010). Its workout rows with no sets are deleted with it (017).
async function deleteExercise(id) {
  return write((tables) => {
    findOrFail(tables.exercises, id);
    if (isLogged(tables, id) || isOnProgram(tables, id)) {
      throw new StoreError("in_use");
    }
    tables.workout_exercises = tables.workout_exercises.filter(
      (row) => row.exercise_id !== id,
    );
    tables.exercises = tables.exercises.filter((each) => each.id !== id);
  });
}

export {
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
};
