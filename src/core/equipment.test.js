/*
 * Equipment rules: weight limits, plates to load, and shifting history when
 * a bar or sled weight changes. Decision 018; requirements 1, 24, 30–32.
 * Each function is described above it in equipment.js.
 */

import { describe, test } from "vitest";
import assert from "node:assert/strict";
import {
  isValidPounds,
  usesPlates,
  weightLimits,
  platesFor,
  baseShift,
  shiftWeight,
} from "./equipment.js";

// A new user's plates (req 30).
const STARTING_PLATES = [45, 35, 25, 10, 5, 2.5];

// A barbell squat on a 45 lb bar.
const SQUAT = {
  equipment: "barbell",
  base_weight_lb: 45,
  plate_sides: null,
};

// Hack squat as I log it: plates only, on both sides.
const HACK_SQUAT = {
  equipment: "plate_machine",
  base_weight_lb: null,
  plate_sides: 2,
};

// Incline leg press, counting its 118 lb sled.
const LEG_PRESS = {
  equipment: "plate_machine",
  base_weight_lb: 118,
  plate_sides: 2,
};

// A landmine row: plates go on one end only.
const LANDMINE_ROW = {
  equipment: "plate_machine",
  base_weight_lb: null,
  plate_sides: 1,
};

// Cable row on a weight stack.
const CABLE_ROW = {
  equipment: "stack",
  base_weight_lb: null,
  plate_sides: null,
};

// Dumbbell shoulder press.
const DB_PRESS = {
  equipment: "dumbbells",
  base_weight_lb: null,
  plate_sides: null,
};

// Dips.
const DIPS = {
  equipment: "bodyweight",
  base_weight_lb: null,
  plate_sides: null,
};

describe("isValidPounds", () => {
  test("accepts a weight above 0 with up to 2 decimal places", () => {
    assert.equal(isValidPounds(45), true);
    assert.equal(isValidPounds(46.25), true);
    assert.equal(isValidPounds(9999.99), true);
  });

  test("rejects 0, negatives, NaN, 10,000 and extra decimals", () => {
    for (const value of [0, -5, NaN, 10000, 45.255]) {
      assert.equal(isValidPounds(value), false, String(value));
    }
  });
});

describe("usesPlates", () => {
  test("barbells and plate machines use plates", () => {
    assert.equal(usesPlates(SQUAT), true);
    assert.equal(usesPlates(HACK_SQUAT), true);
  });

  test("stacks, dumbbells and bodyweight don't", () => {
    assert.equal(usesPlates(CABLE_ROW), false);
    assert.equal(usesPlates(DB_PRESS), false);
    assert.equal(usesPlates(DIPS), false);
  });
});

describe("weightLimits", () => {
  test("a barbell: the bar is the floor, steps of two of the lightest plate", () => {
    assert.deepEqual(weightLimits(SQUAT, STARTING_PLATES), {
      lowest_lb: 45,
      allows_empty: false,
      step_lb: 5,
    });
  });

  test("a counted sled is the floor", () => {
    assert.deepEqual(weightLimits(LEG_PRESS, STARTING_PLATES), {
      lowest_lb: 118,
      allows_empty: false,
      step_lb: 5,
    });
  });

  test("plates only: no floor, and no plates is a valid target", () => {
    assert.deepEqual(weightLimits(HACK_SQUAT, STARTING_PLATES), {
      lowest_lb: null,
      allows_empty: true,
      step_lb: 5,
    });
  });

  test("plates on one side step by the lightest plate", () => {
    assert.equal(weightLimits(LANDMINE_ROW, STARTING_PLATES).step_lb, 2.5);
  });

  test("1.25 lb plates make 2.5 lb steps on a barbell", () => {
    const withSmallPlates = [45, 25, 10, 5, 2.5, 1.25];
    assert.equal(weightLimits(SQUAT, withSmallPlates).step_lb, 2.5);
  });

  test("the plates can come in any order", () => {
    assert.equal(weightLimits(SQUAT, [2.5, 45, 10]).step_lb, 5);
  });

  test("with no plates, steps are 2.5 lb", () => {
    assert.equal(weightLimits(SQUAT, []).step_lb, 2.5);
    assert.equal(weightLimits(SQUAT).step_lb, 2.5);
  });

  test("stacks and dumbbells: above 0, never empty, 2.5 lb steps", () => {
    const aboveZero = { lowest_lb: null, allows_empty: false, step_lb: 2.5 };
    assert.deepEqual(weightLimits(CABLE_ROW, STARTING_PLATES), aboveZero);
    assert.deepEqual(weightLimits(DB_PRESS, STARTING_PLATES), aboveZero);
  });

  test("bodyweight: no weight is a valid target, 2.5 lb steps", () => {
    assert.deepEqual(weightLimits(DIPS, STARTING_PLATES), {
      lowest_lb: null,
      allows_empty: true,
      step_lb: 2.5,
    });
  });

  test("throws for an exercise with no equipment", () => {
    const plank = { equipment: null, base_weight_lb: null, plate_sides: null };
    assert.throws(() => weightLimits(plank, STARTING_PLATES));
  });
});

describe("platesFor: what to load", () => {
  test("135 on a barbell is a 45 a side", () => {
    assert.deepEqual(platesFor(135, SQUAT, STARTING_PLATES), {
      status: "exact",
      per_side: [45],
      weight_lb: 135,
    });
  });

  test("loads heaviest first: 165 is 45 + 10 + 5, not 35 + 25", () => {
    assert.deepEqual(
      platesFor(165, SQUAT, STARTING_PLATES).per_side,
      [45, 10, 5],
    );
  });

  test("repeats a plate: 315 is three 45s a side", () => {
    assert.deepEqual(
      platesFor(315, SQUAT, STARTING_PLATES).per_side,
      [45, 45, 45],
    );
  });

  test("uses small plates", () => {
    assert.deepEqual(platesFor(185, SQUAT, STARTING_PLATES).per_side, [45, 25]);
    assert.deepEqual(
      platesFor(100, SQUAT, STARTING_PLATES).per_side,
      [25, 2.5],
    );
  });

  test("plates only: 100 on the hack squat is 45 + 5 a side", () => {
    assert.deepEqual(platesFor(100, HACK_SQUAT, STARTING_PLATES), {
      status: "exact",
      per_side: [45, 5],
      weight_lb: 100,
    });
  });

  test("takes off the counted sled first", () => {
    // 218 on a 118 lb sled leaves 100: 45 + 5 a side.
    assert.deepEqual(platesFor(218, LEG_PRESS, STARTING_PLATES), {
      status: "exact",
      per_side: [45, 5],
      weight_lb: 218,
    });
  });

  test("one side gets the whole weight", () => {
    assert.deepEqual(
      platesFor(70, LANDMINE_ROW, STARTING_PLATES).per_side,
      [45, 25],
    );
  });

  test("finds a mix the heaviest plate can't start", () => {
    // Only 45s and 35s: 70 a side is two 35s, though a 45 fits first.
    assert.deepEqual(platesFor(70, LANDMINE_ROW, [45, 35]), {
      status: "exact",
      per_side: [35, 35],
      weight_lb: 70,
    });
  });
});

describe("platesFor: weights that can't be made exactly", () => {
  test("92.5 on a 45 lb bar needs 23.75 a side: closest is 90", () => {
    assert.deepEqual(platesFor(92.5, SQUAT, STARTING_PLATES), {
      status: "closest",
      per_side: [10, 10, 2.5],
      weight_lb: 90,
    });
  });

  test("an odd hundredth can't split evenly between two sides", () => {
    // 45.02 leaves 0.01 a side: nothing can be loaded.
    assert.deepEqual(platesFor(45.02, SQUAT, [45, 1.25]), {
      status: "closest",
      per_side: [],
      weight_lb: 45,
    });
  });

  test("odd decimals add up with no rounding error", () => {
    // 2.5 + 1.25 = 3.75 a side, on a 45 lb bar.
    assert.deepEqual(platesFor(52.5, SQUAT, [45, 2.5, 1.25]), {
      status: "exact",
      per_side: [2.5, 1.25],
      weight_lb: 52.5,
    });
  });
});

describe("platesFor: nothing to load", () => {
  test("the bar alone", () => {
    assert.deepEqual(platesFor(45, SQUAT, STARTING_PLATES), {
      status: "base",
      per_side: [],
      weight_lb: 45,
    });
  });

  test("the empty sled", () => {
    assert.equal(platesFor(118, LEG_PRESS, STARTING_PLATES).status, "base");
  });

  test("no weight on a plates-only machine is No plates", () => {
    assert.deepEqual(platesFor(null, HACK_SQUAT, STARTING_PLATES), {
      status: "none",
      per_side: [],
      weight_lb: null,
    });
  });

  test("lighter than the bar shows nothing", () => {
    // A logged set isn't held to the floor (009).
    assert.deepEqual(platesFor(40, SQUAT, STARTING_PLATES), {
      status: "below_base",
      per_side: [],
      weight_lb: 40,
    });
  });

  test("stacks, dumbbells and bodyweight have no plates", () => {
    assert.equal(platesFor(100, CABLE_ROW, STARTING_PLATES), null);
    assert.equal(platesFor(50, DB_PRESS, STARTING_PLATES), null);
    assert.equal(platesFor(25, DIPS, STARTING_PLATES), null);
  });
});

describe("baseShift", () => {
  test("turning the sled count on adds the sled", () => {
    assert.equal(
      baseShift(HACK_SQUAT, { ...HACK_SQUAT, base_weight_lb: 118 }),
      118,
    );
  });

  test("turning it off takes the sled away", () => {
    assert.equal(
      baseShift(LEG_PRESS, { ...LEG_PRESS, base_weight_lb: null }),
      -118,
    );
  });

  test("a lighter bar moves everything down by the difference", () => {
    // Use case: the bar was set to 45, but it's a 35 lb bar.
    assert.equal(baseShift(SQUAT, { ...SQUAT, base_weight_lb: 35 }), -10);
  });

  test("no change, no shift", () => {
    assert.equal(baseShift(SQUAT, SQUAT), 0);
    assert.equal(baseShift(CABLE_ROW, CABLE_ROW), 0);
  });

  test("a change of equipment shifts nothing", () => {
    // Only possible before the exercise is logged (req 3).
    assert.equal(baseShift(SQUAT, DB_PRESS), 0);
  });
});

describe("shiftWeight", () => {
  test("adds the shift", () => {
    assert.equal(shiftWeight(100, 118), 218);
  });

  test("no plates becomes the sled", () => {
    assert.equal(shiftWeight(null, 118), 118);
  });

  test("the sled alone becomes no plates", () => {
    assert.equal(shiftWeight(118, -118), null);
  });

  test("anything below 0 becomes no weight", () => {
    // A set logged under the sled's weight before the count was turned off.
    assert.equal(shiftWeight(100, -118), null);
  });

  test("a shift of 0 leaves no weight as no weight", () => {
    assert.equal(shiftWeight(null, 0), null);
    assert.equal(shiftWeight(135, 0), 135);
  });

  test("rounds away floating point drift", () => {
    assert.equal(shiftWeight(46.25, -10.1), 36.15);
  });
});
