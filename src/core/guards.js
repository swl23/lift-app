import { isValidPounds } from "./equipment.js";

function mustFinishFirst(action, workout, workoutDay, activeProgram) {
  if (workout === null) {
    return false;
  } else if (workout.status !== "open") {
    throw new Error(`No open workout found.`);
  }
  if (
    ![
      "pick_day",
      "change_active_program",
      "start_off_program",
      "edit_program",
      "edit_exercise",
    ].includes(action.type)
  ) {
    throw new Error(`Invalid action type.`);
  }
  if (action.type === "pick_day") {
    if (action.day_id === workout.day_id && workout.kind === "program") {
      return false;
    } else {
      return true;
    }
  } else if (action.type === "change_active_program") {
    return activeProgram === null || action.program_id !== activeProgram.id;
  } else if (action.type === "start_off_program") {
    return true;
  } else if (action.type === "edit_program") {
    if (workoutDay === null && workout.kind !== "freeform") {
      if (activeProgram === null) {
        return false;
      } else {
        return action.program_id === activeProgram.id;
      }
    }
    if (activeProgram === null) {
      if (
        workout.kind !== "freeform" &&
        workoutDay.program_id === action.program_id
      ) {
        return true;
      } else {
        return false;
      }
    }
    if (
      action.program_id === activeProgram.id ||
      (workout.kind === "off_program_day" &&
        action.program_id === workoutDay.program_id)
    ) {
      return true;
    } else {
      return false;
    }
  } else if (action.type === "edit_exercise") {
    return false;
  }
}

function slotFitsWorkout(workout, slot) {
  if (slot === null) {
    return true;
  } else if (workout.kind === "freeform" || workout.day_id === null) {
    return false;
  } else {
    return slot.day_id === workout.day_id;
  }
}

// Whether the form asks for a bar or sled weight (req 1, 018).
function asksBaseWeight(draft) {
  return (
    draft.equipment === "barbell" ||
    (draft.equipment === "plate_machine" && draft.counts_sled)
  );
}

function exerciseErrors(draft) {
  const status = [];
  if (draft.name === null || draft.name.trim().length === 0) {
    status.push("name_blank");
  }
  if (draft.measurement_type === null) {
    status.push("measurement_type_missing");
  }
  if (draft.measurement_type !== "reps") {
    return status;
  }
  if (draft.equipment === null) {
    status.push("equipment_missing");
  }
  if (asksBaseWeight(draft)) {
    if (draft.base_weight_lb === null) {
      status.push("base_weight_missing");
    } else if (!isValidPounds(draft.base_weight_lb)) {
      status.push("base_weight_invalid");
    }
  }
  if (
    draft.equipment === "plate_machine" &&
    ![1, 2].includes(draft.plate_sides)
  ) {
    status.push("plate_sides_missing");
  }
  return status;
}

function exerciseRow(draft) {
  const errors = exerciseErrors(draft);
  if (errors.length > 0) {
    throw new Error(`Exercise draft contains errors: ${errors.join(",")}`);
  }
  const reps = draft.measurement_type === "reps";
  return {
    name: draft.name.trim(),
    measurement_type: draft.measurement_type,
    equipment: reps ? draft.equipment : null,
    base_weight_lb: reps && asksBaseWeight(draft) ? draft.base_weight_lb : null,
    plate_sides:
      reps && draft.equipment === "plate_machine" ? draft.plate_sides : null,
  };
}

export { mustFinishFirst, slotFitsWorkout, exerciseErrors, exerciseRow };
