const EMPTY = {
  rep_min: null,
  rep_max: null,
  target_reps: null,
  weight_lb: null,
  target_seconds: null,
  increment_lb: 5,
};

function newTrackValues(exercise, tracks, pastExercises) {
  for (const track of tracks) {
    if (track.exercise_id !== exercise.id) {
      throw new Error(
        `Track for ${track.exercise_id} passed with ${exercise.id}.`,
      );
    }
  }

  // 1. Moved track
  const movedTracks = tracks.filter((track) => track.moved_at !== null);
  if (movedTracks.length > 0) {
    const track = latestBy(movedTracks, "moved_at");
    return withWeightFloor(exercise, copyTrack(track));
  }

  // 2. Logged sets
  if (exercise.measurement_type !== "done") {
    const counted = pastExercises.filter((past) =>
      past.sets.some((set) => setCounts(exercise, set)),
    );
    if (counted.length > 0) {
      const latest = latestBy(counted, "submitted_at");
      const sets = latest.sets.filter((set) => setCounts(exercise, set));
      return withWeightFloor(exercise, valuesFromSets(exercise, sets));
    }
  }

  // 3. Unmoved track
  const unmovedTracks = tracks.filter((track) => track.moved_at === null);
  if (unmovedTracks.length > 0) {
    const track = latestBy(unmovedTracks, "created_at");
    return withWeightFloor(exercise, copyTrack(track));
  }

  // 4. Nothing
  return {
    rule: exercise.measurement_type === "reps" ? null : "none",
    ...EMPTY,
  };
}

// The item with the latest date in `key`. `items` must not be empty.
function latestBy(items, key) {
  return items.reduce((latest, current) =>
    current[key] > latest[key] ? current : latest,
  );
}

function copyTrack(track) {
  return {
    rule: track.rule,
    rep_min: track.rep_min,
    rep_max: track.rep_max,
    target_reps: track.target_reps,
    weight_lb: track.weight_lb,
    target_seconds: track.target_seconds,
    increment_lb: track.increment_lb,
  };
}

// A failed attempt (0 reps or 0 seconds) doesn't count.
function setCounts(exercise, set) {
  return exercise.measurement_type === "reps" ? set.reps > 0 : set.seconds > 0;
}

// `sets` are the counting sets of one past exercise; never empty.
function valuesFromSets(exercise, sets) {
  if (exercise.measurement_type === "time") {
    const longest = sets.reduce((top, current) =>
      current.seconds > top.seconds ? current : top,
    );
    return { rule: "none", ...EMPTY, target_seconds: longest.seconds };
  }
  const heaviest = sets.reduce((top, current) =>
    isHeavier(current, top) ? current : top,
  );
  return {
    rule: "single",
    ...EMPTY,
    target_reps: Math.min(heaviest.reps, 200),
    weight_lb: heaviest.weight_lb,
  };
}

// Bodyweight (null) is lighter than any added weight; ties go to more reps.
function isHeavier(a, b) {
  const aWeight = a.weight_lb ?? -Infinity;
  const bWeight = b.weight_lb ?? -Infinity;
  return aWeight > bWeight || (aWeight === bWeight && a.reps > b.reps);
}

// Raises a reps exercise's weight to its lowest weight. Bodyweight
// exercises (lowest_weight_lb null) have no floor.
function withWeightFloor(exercise, values) {
  const lowest = exercise.lowest_weight_lb;
  if (exercise.measurement_type !== "reps" || lowest === null) {
    return values;
  }
  if (values.weight_lb === null || values.weight_lb < lowest) {
    return { ...values, weight_lb: lowest };
  }
  return values;
}

export { newTrackValues };
