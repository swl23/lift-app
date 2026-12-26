/* stepWeight(weight_lb, direction, limits) -> weight_lb

One − or + press (req 24). limits comes from weightLimits in equipment.js:
{ lowest_lb, allows_empty, step_lb }. null weight means no weight. */
function stepWeight(weight_lb, direction, limits) {
  const { lowest_lb, allows_empty, step_lb } = limits;
  if (direction === "up") {
    const next = (weight_lb ?? 0) + step_lb;
    return next >= 10000 ? weight_lb : round(next);
  }

  // Down
  if (weight_lb === null) {
    return null;
  }
  // Below a floor that was raised later: don't move.
  if (lowest_lb !== null && weight_lb < lowest_lb) {
    return weight_lb;
  }
  const next = weight_lb - step_lb;
  if (lowest_lb !== null && next < lowest_lb) {
    return lowest_lb;
  }
  if (next <= 0) {
    // Bodyweight and plates only drop to no weight; stacks stay above 0.
    return allows_empty ? null : weight_lb;
  }
  return round(next);
}

function stepReps(reps, direction) {
  if (direction === "up") {
    if (reps === 200) {
      return 200;
    } else {
      return reps + 1;
    }
  } else if (direction === "down") {
    if (reps === 1) {
      return 1;
    } else {
      return reps - 1;
    }
  }
}

function checkText(text) {
  const library = ".0123456789";
  let pass = true;
  let periodCount = 0;
  for (const char of text.toString()) {
    if (!library.includes(char)) {
      pass = false;
    }
    if (char === ".") {
      periodCount += 1;
    }
  }
  if (periodCount > 1) {
    pass = false;
  }
  return { pass, periodCount };
}

function parseWeight(text, limits, previous) {
  let trimmed = text.trim();
  if (!checkText(trimmed).pass) {
    return previous;
  }
  let num = Number(trimmed);
  const decimalCheck = trimmed.split(".");
  if (decimalCheck.length > 1) {
    if (decimalCheck[1].length > 2) {
      return previous;
    }
  }
  if (
    Number.isNaN(num) ||
    (limits.lowest_lb !== null && num < limits.lowest_lb) ||
    num === 0 ||
    num >= 10000
  ) {
    return previous;
  }
  return num;
}

function parseReps(text, previous) {
  const num = Number(text);
  const library = "0123456789";
  for (const char of text.trim()) {
    if (!library.includes(char)) {
      return previous;
    }
  }
  if (num >= 1 && num <= 200) {
    return num;
  } else {
    return previous;
  }
}
/* summaryRows(workout, workoutExercises)
  -> [{ id, sets_logged, set_count, unfinished, has_target }]

The rows of the Finish summary (req 15, 23), in workout position order.
A row is listed when it isn't removed from today and it's planned (has a
set_count) or has at least one logged set. unfinished: planned, with fewer
sets logged than set_count. has_target: a program workout's reps exercise
with a track, so it gets next time's target. */
function summaryRows(workout, workoutExercises) {
  const rows = [];
  workoutExercises.forEach((exercise) => {
    const planned = exercise.set_count !== null;
    if (exercise.removed_at !== null) {
      return;
    }
    if (!planned && exercise.sets.length === 0) {
      return;
    }
    rows.push({
      id: exercise.id,
      position: exercise.position,
      sets_logged: exercise.sets.length,
      set_count: exercise.set_count,
      unfinished: planned && exercise.sets.length < exercise.set_count,
      has_target:
        workout.kind === "program" &&
        exercise.measurement_type === "reps" &&
        exercise.track_id !== null,
    });
  });
  return rows
    .sort((a, b) => a.position - b.position)
    .map(({ position, ...row }) => row);
}

function round(number) {
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

// +5, −2.5 (a real minus sign, as on screen)
function signed(number) {
  return number > 0 ? `+${number}` : `−${Math.abs(number)}`;
}

/* changeLabels(track, next) -> [text]

The summary chip for one row: one line per changed value, weight first.
[] means nothing changed, and the chip says "Stay". */
function changeLabels(track, next) {
  const labels = [];
  const weightChange = round(
    (next.next_weight_lb ?? 0) - (track.weight_lb ?? 0),
  );
  if (weightChange !== 0) {
    const value =
      next.next_weight_lb === null
        ? "Bodyweight"
        : `${round(next.next_weight_lb)} lb`;
    labels.push(`${value} (${signed(weightChange)})`);
  }
  if (
    next.next_reps !== null &&
    track.target_reps !== null &&
    next.next_reps !== track.target_reps
  ) {
    const reset =
      weightChange > 0 &&
      next.next_reps === track.rep_min &&
      next.next_reps < track.target_reps;
    const unit = next.next_reps === 1 ? "rep" : "reps";
    const change = reset ? "reset" : signed(next.next_reps - track.target_reps);
    labels.push(`${next.next_reps} ${unit} (${change})`);
  }
  return labels;
}

export {
  stepWeight,
  stepReps,
  parseWeight,
  parseReps,
  summaryRows,
  changeLabels,
};
