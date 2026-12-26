/*
 * Equipment rules (record 018; requirements 1, 24, 30–32). Everything here
 * is worked out from an exercise's equipment columns and the user's plates;
 * none of it is stored.
 *
 * `plates` is the user's plates list as plain numbers in lb, e.g.
 * [45, 35, 25, 10, 5, 2.5], in any order.
 */

const DEFAULT_STEP_LB = 2.5;

// Above 0, under 10,000, at most 2 decimal places. NaN fails every check.
function isValidPounds(value) {
  return value > 0 && value < 10000 && Math.round(value * 100) / 100 === value;
}

function round(number) {
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

// How many sides plates go on: a barbell always has two.
function plateSides(exercise) {
  return exercise.equipment === "barbell" ? 2 : exercise.plate_sides;
}

function usesPlates(exercise) {
  return (
    exercise.equipment === "barbell" || exercise.equipment === "plate_machine"
  );
}

/* weightLimits(exercise, plates) -> { lowest_lb, allows_empty, step_lb }

What a reps exercise's weight can be, for targets and the − / + buttons.
  lowest_lb     the bar or a counted sled; null when there's no floor above 0
  allows_empty  whether no weight is a valid target (bodyweight, plates only)
  step_lb       the lightest plate times the sides for barbells and plate
                machines; 2.5 lb for everything else, or with no plates */
function weightLimits(exercise, plates = []) {
  switch (exercise.equipment) {
    case "barbell":
    case "plate_machine": {
      const base = exercise.base_weight_lb;
      const step =
        plates.length === 0
          ? DEFAULT_STEP_LB
          : round(Math.min(...plates) * plateSides(exercise));
      return { lowest_lb: base, allows_empty: base === null, step_lb: step };
    }
    case "stack":
    case "dumbbells":
      return { lowest_lb: null, allows_empty: false, step_lb: DEFAULT_STEP_LB };
    case "bodyweight":
      return { lowest_lb: null, allows_empty: true, step_lb: DEFAULT_STEP_LB };
    default:
      throw new Error(`No weight limits for equipment ${exercise.equipment}.`);
  }
}

/* platesFor(weight_lb, exercise, plates)
  -> null | { status, per_side, weight_lb }

The plates to load for one weight (req 31), or null when the exercise doesn't
use plates. per_side is one side's plates, heaviest first. weight_lb is the
total those plates make, with the bar or counted sled.
  status "exact"       the weight can be made exactly
         "closest"     it can't; per_side makes the closest weight below
         "base"        the weight is just the bar or sled: nothing to load
         "none"        no weight on a plates-only machine: "No plates"
         "below_base"  lighter than the bar or sled: nothing to show

Works in hundredths of a pound, so 23.75 a side has no rounding error. Of the
weights that can be made, it picks the heaviest at or under the target, then
the heaviest plates for it: 60 a side is 45 + 10 + 5, not 35 + 25. */
function platesFor(weight_lb, exercise, plates) {
  if (!usesPlates(exercise)) {
    return null;
  }
  const base = exercise.base_weight_lb ?? 0;
  if (weight_lb === null) {
    return { status: "none", per_side: [], weight_lb: null };
  }
  if (weight_lb < base) {
    return { status: "below_base", per_side: [], weight_lb: weight_lb };
  }
  if (weight_lb === base) {
    return { status: "base", per_side: [], weight_lb: weight_lb };
  }

  const sides = plateSides(exercise);
  const toLoad = Math.round((weight_lb - base) * 100);
  const goal = Math.floor(toLoad / sides);
  const sizes = [...new Set(plates.map((plate) => Math.round(plate * 100)))]
    .filter((size) => size > 0)
    .sort((a, b) => b - a);

  // canMake[x]: some mix of plates weighs exactly x hundredths.
  const canMake = new Array(goal + 1).fill(false);
  canMake[0] = true;
  for (let x = 1; x <= goal; x += 1) {
    canMake[x] = sizes.some((size) => size <= x && canMake[x - size]);
  }
  let best = goal;
  while (!canMake[best]) {
    best -= 1;
  }

  // Heaviest plate first, as long as what's left can still be made.
  const perSide = [];
  let left = best;
  while (left > 0) {
    const size = sizes.find((each) => each <= left && canMake[left - each]);
    perSide.push(size / 100);
    left -= size;
  }

  const loaded = round(base + (best * sides) / 100);
  return {
    status: best * sides === toLoad ? "exact" : "closest",
    per_side: perSide,
    weight_lb: loaded,
  };
}

// The weight a logged total counts beyond the plates: the bar or a counted
// sled, else 0.
function countedBase(exercise) {
  return usesPlates(exercise) ? (exercise.base_weight_lb ?? 0) : 0;
}

/* baseShift(before, after) -> lb

How far every logged weight of an exercise moves when its bar or counted
sled changes (req 32): the new counted weight minus the old. 0 when the
equipment itself changed, since only the base weight rewrites history. */
function baseShift(before, after) {
  if (before.equipment !== after.equipment) {
    return 0;
  }
  return round(countedBase(after) - countedBase(before));
}

/* shiftWeight(weight_lb, shift_lb) -> weight_lb

One logged weight after a base change. No weight counts as 0, so turning a
sled count on gives an empty set the sled's weight. A result at or below 0
becomes no weight. A shift of 0 changes nothing. */
function shiftWeight(weight_lb, shift_lb) {
  if (shift_lb === 0) {
    return weight_lb;
  }
  const shifted = round((weight_lb ?? 0) + shift_lb);
  return shifted > 0 ? shifted : null;
}

export {
  isValidPounds,
  usesPlates,
  weightLimits,
  platesFor,
  baseShift,
  shiftWeight,
};
