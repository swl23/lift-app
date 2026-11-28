function todayList(slots) {
  return [...slots]
    .sort((a, b) => a.position - b.position)
    .map((slot, index) =>
      unsavedRow({
        slot_id: slot.id,
        track_id: slot.track_id,
        exercise_id: slot.exercise_id,
        measurement_type: slot.measurement_type,
        set_count: slot.set_count,
        position: index + 1,
      }),
    );
}

function swipeChoices(workout, row) {
  if (workout.kind === "program" && row.slot_id !== null) {
    return ["remove_from_today", "delete_from_program_day"];
  } else {
    return ["remove_from_today"];
  }
}

function addChoices(workout) {
  return workout.kind === "program"
    ? ["add_for_today", "add_to_program_day"]
    : ["add_for_today"];
}

function removeFromToday(rows, position, now) {
  const originalRow = rows.find((row) => row.position === position);
  if (!originalRow) {
    throw new Error(`No row at position ${position}.`);
  } else if (originalRow.removed_at) {
    throw new Error(`Row at position ${position} is already removed.`);
  }
  const result = structuredClone(rows);
  const target = result.find((row) => row.position === position);
  if (target.slot_id !== null) {
    target.removed_at = now;
    target.confirmed_at = null;
    target.next_reps = null;
    target.next_weight_lb = null;
    target.sets = [];
  } else {
    result.splice(result.indexOf(target), 1);
    return result;
  }

  return result.sort((a, b) => a.position - b.position);
}

function workoutIsEmpty(rows) {
  return !rows.some((row) => row.sets.length > 0);
}

function deleteSlot(slot, programSlots) {
  const shared = programSlots.some(
    (other) => other.id !== slot.id && other.track_id === slot.track_id,
  );
  return { slot_id: slot.id, track_id: shared ? null : slot.track_id };
}

function deleteFromProgramDay(workout, rows, position, programSlots) {
  const target = rows.find((row) => row.position === position);
  if (workout.kind !== "program") {
    throw new Error(`Can't change the program in a ${workout.kind} workout.`);
  } else if (!target) {
    throw new Error(`No row at position ${position}.`);
  } else if (target.slot_id === null) {
    throw new Error(`One-off exercise can't be deleted from a program.`);
  }
  const result = structuredClone(rows);
  const final = {
    rows: result
      .filter((row) => row.position !== position)
      .sort((a, b) => a.position - b.position),
  };
  const slot = programSlots.find((slot) => target.slot_id === slot.id);
  const deleted = deleteSlot(slot, programSlots);
  final.slot_id = deleted.slot_id;
  final.track_id = deleted.track_id;
  return final;
}

/* The row holding the most recently logged set (latest logged_at across
all rows), or null when nothing is logged. Returns the row itself, not
its id: unsaved rows all have id null, so an id can't pick one out. */
function anchorRow(rows) {
  let anchor = null;
  let latest = -Infinity;
  for (const row of rows) {
    for (const set of row.sets) {
      if (set.logged_at > latest) {
        latest = set.logged_at;
        anchor = row;
      }
    }
  }
  return anchor;
}

/* A copy of rows with newRow placed in today's list: right after the
anchor, with every row after it moving down one; or, with no anchor,
after the highest position (1 if rows is empty). newRow is complete
except for its position, so callers never have to find it afterwards. */
function insertRow(rows, newRow) {
  const result = structuredClone(rows);
  const anchor = anchorRow(result);
  let position;
  if (anchor === null) {
    position =
      result.length === 0
        ? 1
        : Math.max(...result.map((row) => row.position)) + 1;
  } else {
    position = anchor.position + 1;
    result.forEach((row) => {
      if (row.position >= position) {
        row.position += 1;
      }
    });
  }
  result.push({ ...structuredClone(newRow), position });
  return result.sort((a, b) => a.position - b.position);
}

/* An unsaved row with nothing planned or logged yet; fields fills in the
rest (exercise_id, measurement_type, and the plan for a planned row). */
function unsavedRow(fields) {
  return {
    id: null,
    slot_id: null,
    track_id: null,
    set_count: null,
    confirmed_at: null,
    next_reps: null,
    next_weight_lb: null,
    removed_at: null,
    sets: [],
    ...fields,
  };
}

function addForToday(rows, exercise) {
  return insertRow(
    rows,
    unsavedRow({
      exercise_id: exercise.id,
      measurement_type: exercise.measurement_type,
    }),
  );
}

function addToProgramDay(workout, rows, slots, newSlot) {
  if (workout.kind !== "program") {
    throw new Error(`Can't change the program in a ${workout.kind} workout.`);
  }
  const mySlots = structuredClone(slots);
  const anchor = anchorRow(rows);
  let slotPosition;
  // no exercises logged: the new slot goes last
  if (anchor === null) {
    slotPosition = Math.max(...mySlots.map((slot) => slot.position)) + 1;
  } else {
    // reference row: the anchor if it's planned, else the nearest planned
    // row before it (removed rows count)
    const reference =
      rows
        .filter(
          (row) => row.slot_id !== null && row.position <= anchor.position,
        )
        .sort((a, b) => a.position - b.position)
        .at(-1) ?? null;
    if (reference === null) {
      // no reference row: the new slot goes first
      slotPosition = Math.min(...mySlots.map((slot) => slot.position));
    } else {
      // right after the reference row's slot
      slotPosition =
        mySlots.find((slot) => slot.id === reference.slot_id).position + 1;
    }
    mySlots.forEach((slot) => {
      if (slot.position >= slotPosition) {
        slot.position += 1;
      }
    });
  }
  mySlots.push({ ...newSlot, position: slotPosition });

  return {
    rows: insertRow(
      rows,
      unsavedRow({
        slot_id: newSlot.id,
        track_id: newSlot.track_id,
        exercise_id: newSlot.exercise_id,
        measurement_type: newSlot.measurement_type,
        set_count: newSlot.set_count,
      }),
    ),
    slots: mySlots.sort((a, b) => a.position - b.position),
  };
}

export {
  todayList,
  swipeChoices,
  addChoices,
  removeFromToday,
  workoutIsEmpty,
  deleteSlot,
  deleteFromProgramDay,
  addForToday,
  addToProgramDay,
};
