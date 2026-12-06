/*
 * The data a fresh install starts with: my 4-day split as of 2026-11-12
 * (examples/current-program.md), with Upper 1 next and no past workouts.
 *
 * Ids are readable ("ex-hack-squat") so seeded rows are easy to spot while
 * debugging. Rows made in the app get random UUIDs, as the database will.
 * Every machine's lowest weight is 5 lb; dips' is Bodyweight (null).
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

const MACHINE_LOWEST_LB = 5;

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
          lowest_weight_lb: name === "Dips" ? null : MACHINE_LOWEST_LB,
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

export { seedData };
