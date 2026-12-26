/*
 * The data a fresh install starts with: my 4-day split as of 2026-11-12
 * (examples/current-program.md), with Upper 1 next and no past workouts.
 *
 * Ids are readable ("ex-hack-squat") so seeded rows are easy to spot while
 * debugging. Rows made in the app get random UUIDs, as the database will.
 * Equipment (018): the three plate-loaded machines count plates only, as I
 * log them; dips are bodyweight; every other machine is a weight stack.
 * Plates start as a new user's (req 30).
 */

// One row per lift: [name, range (null = AMRAP), sets, current reps, weight]
// weight null = Bodyweight. A lift on two days appears on both, but the
// second one says `shared` and reuses the first one's exercise and track.
const DAYS = [
  {
    name: "Upper 1",
    lifts: [
      ["Chest press", [6, 8], 3, 6, 110],
      ["Cable row", [7, 9], 3, 8, 110],
      ["Shoulder press machine", [6, 8], 3, 8, 50],
      ["Pulldown machine", [7, 9], 3, 7, 115],
      ["Lateral raise machine", [6, 8], 3, 7, 70],
      ["Tricep pushdown", [8, 10], 3, 9, 42.5],
    ],
  },
  {
    name: "Lower 1",
    lifts: [
      ["Hack squat", [6, 8], 3, 8, 100],
      ["Seated leg curl", [8, 10], 3, 8, 90],
      ["Smith machine hip thrust", [7, 9], 3, 7, 120],
      ["Seated leg extension", [7, 9], 3, 9, 105],
      ["Hip abduction", [10, 12], 3, 12, 175],
      ["Seated calf raise", null, 2, null, 165],
    ],
  },
  {
    name: "Upper 2",
    lifts: [
      ["Wide-grip seated row", [8, 10], 3, 8, 100],
      ["Pec deck", [6, 8], 3, 7, 85],
      ["Reverse pec deck", [10, 12], 3, 10, 80],
      ["Bicep curl machine", [6, 8], 3, 7, 80],
      ["Lateral raise machine", "shared", 3],
      ["Overhead tricep extension", [8, 10], 3, 9, 30],
    ],
  },
  {
    name: "Lower 2",
    lifts: [
      ["Incline leg press", [6, 8], 3, 6, 110],
      ["Hip adduction", [10, 12], 3, 10, 175],
      ["Ab crunch machine", [10, 12], 3, 11, 40],
      ["Seated calf raise", "shared", 2],
      ["Dips", null, 2, null, null],
    ],
  },
];

// Plate-loaded machines, counted by plates only (plates on both sides).
const PLATE_MACHINES = [
  "Hack squat",
  "Smith machine hip thrust",
  "Incline leg press",
];

// A new user's plates (req 30).
const STARTING_PLATES = [45, 35, 25, 10, 5, 2.5];

function equipmentOf(name) {
  if (name === "Dips") {
    return "bodyweight";
  }
  return PLATE_MACHINES.includes(name) ? "plate_machine" : "stack";
}

// "Lateral raise machine" -> "lateral-raise-machine"
function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

// A fresh copy of the seeded tables. createdAt stamps every created_at.
function seedData(createdAt = new Date()) {
  const programId = "program-split";
  const data = {
    exercises: [],
    programs: [
      {
        id: programId,
        name: "4-day split",
        is_active: true,
        next_day_id: "day-upper-1",
        created_at: createdAt,
      },
    ],
    days: [],
    tracks: [],
    slots: [],
    workouts: [],
    workout_exercises: [],
    sets: [],
    plates: STARTING_PLATES.map((weight_lb) => ({ weight_lb })),
  };

  DAYS.forEach((day, dayIndex) => {
    const dayId = `day-${slug(day.name)}`;
    data.days.push({
      id: dayId,
      program_id: programId,
      name: day.name,
      position: dayIndex + 1,
    });

    day.lifts.forEach(([name, range, setCount, reps, weight], liftIndex) => {
      const exerciseId = `ex-${slug(name)}`;
      const trackId = `track-${slug(name)}`;

      if (range !== "shared") {
        data.exercises.push({
          id: exerciseId,
          name: name,
          measurement_type: "reps",
          equipment: equipmentOf(name),
          base_weight_lb: null,
          plate_sides: PLATE_MACHINES.includes(name) ? 2 : null,
          created_at: createdAt,
        });
        // A rep range means double progression; AMRAP lifts have no rule
        // and no rep target (current-program.md, "AMRAP lifts").
        data.tracks.push({
          id: trackId,
          program_id: programId,
          exercise_id: exerciseId,
          measurement_type: "reps",
          rule: range === null ? "none" : "double",
          rep_min: range === null ? null : range[0],
          rep_max: range === null ? null : range[1],
          target_reps: reps,
          weight_lb: weight,
          target_seconds: null,
          increment_lb: 5,
          created_at: createdAt,
          moved_at: null,
        });
      }

      data.slots.push({
        id: `slot-${slug(day.name)}-${liftIndex + 1}`,
        program_id: programId,
        day_id: dayId,
        track_id: trackId,
        exercise_id: exerciseId,
        position: liftIndex + 1,
        set_count: setCount,
      });
    });
  });

  return data;
}

// ---------- The mockup workout (Dev menu) ----------

// Two timed lifts the mockup adds to Lower 1, to show how timed sets look:
// [name, target seconds (null = as long as you can)]. Two sets each.
const MOCKUP_TIMED = [
  ["Dead hang", 45],
  ["Plank", null],
];

// What the mockup has logged on Lower 1: [lift, sets as [reps, weight]].
// Lifts not listed have nothing logged yet.
const MOCKUP_LOGGED = [
  // Set 2 missed a rep (amber dot); set 3 went lighter (accent dot).
  [
    "Hack squat",
    [
      [8, 100],
      [7, 100],
      [5, 90],
    ],
  ],
  // One of three sets done: the exercise the mockup shows open.
  ["Seated leg curl", [[8, 90]]],
  [
    "Smith machine hip thrust",
    [
      [7, 120],
      [7, 120],
      [7, 120],
    ],
  ],
  [
    "Hip abduction",
    [
      [12, 175],
      [12, 175],
      [12, 175],
    ],
  ],
];

const MINUTE_MS = 60 * 1000;

// The style mockup's starting point (docs/style.md), so a screen can be
// compared with the mockup side by side: my split, plus the two timed lifts
// on Lower 1, and an open Lower 1 workout started 30 minutes before `now`
// with the sets above logged two minutes apart.
function mockupData(now = new Date()) {
  const startedAt = new Date(now.getTime() - 30 * MINUTE_MS);
  // Everything else was made the day before.
  const data = seedData(new Date(now.getTime() - 24 * 60 * MINUTE_MS));
  const createdAt = data.programs[0].created_at;
  const dayId = "day-lower-1";
  const programId = data.programs[0].id;

  // Lower 1 is today's day, so it's also the program's next day until the
  // workout is submitted.
  data.programs[0].next_day_id = dayId;

  const lowerSlotCount = data.slots.filter(
    (slot) => slot.day_id === dayId,
  ).length;

  MOCKUP_TIMED.forEach(([name, seconds], index) => {
    const exerciseId = `ex-${slug(name)}`;
    const trackId = `track-${slug(name)}`;
    const position = lowerSlotCount + index + 1;

    data.exercises.push({
      id: exerciseId,
      name: name,
      measurement_type: "time",
      equipment: null,
      base_weight_lb: null,
      plate_sides: null,
      created_at: createdAt,
    });
    // A timed track has only a seconds target, or none.
    data.tracks.push({
      id: trackId,
      program_id: programId,
      exercise_id: exerciseId,
      measurement_type: "time",
      rule: "none",
      rep_min: null,
      rep_max: null,
      target_reps: null,
      weight_lb: null,
      target_seconds: seconds,
      increment_lb: 5,
      created_at: createdAt,
      moved_at: null,
    });
    data.slots.push({
      id: `slot-lower-1-${position}`,
      program_id: programId,
      day_id: dayId,
      track_id: trackId,
      exercise_id: exerciseId,
      position: position,
      set_count: 2,
    });
  });

  const workoutId = "workout-mockup";
  data.workouts.push({
    id: workoutId,
    kind: "program",
    status: "open",
    day_id: dayId,
    started_at: startedAt,
    submitted_at: null,
  });

  // A workout row exists only once its exercise has a logged set. Its
  // position is the slot's, so the workout lists lifts in the day's order.
  let setsLogged = 0;
  MOCKUP_LOGGED.forEach(([name, loggedSets]) => {
    const exerciseId = `ex-${slug(name)}`;
    const slot = data.slots.find(
      (each) => each.day_id === dayId && each.exercise_id === exerciseId,
    );
    const track = data.tracks.find((each) => each.id === slot.track_id);
    const workoutExerciseId = `we-${slug(name)}`;

    data.workout_exercises.push({
      id: workoutExerciseId,
      workout_id: workoutId,
      exercise_id: exerciseId,
      measurement_type: "reps",
      slot_id: slot.id,
      position: slot.position,
      next_reps: null,
      next_weight_lb: null,
      confirmed_at: null,
      removed_at: null,
    });

    loggedSets.forEach(([reps, weight], index) => {
      setsLogged += 1;
      data.sets.push({
        id: `set-${slug(name)}-${index + 1}`,
        workout_exercise_id: workoutExerciseId,
        measurement_type: "reps",
        set_number: index + 1,
        target_reps: track.target_reps,
        target_weight_lb: track.weight_lb,
        target_seconds: null,
        reps: reps,
        weight_lb: weight,
        seconds: null,
        done: null,
        logged_at: new Date(startedAt.getTime() + setsLogged * 2 * MINUTE_MS),
      });
    });
  });

  return data;
}

export { seedData, mockupData };
