# 18. Equipment sets the weight rules, and the app shows plates

Date: 2026-12-20

## Context

I want the app to show which plates to load for plate-loaded lifts. To do that
it has to know what an exercise is lifted with: a barbell counts its bar, and a
plate machine may or may not count its sled. In my own log I count the bar but
not a machine's sled, and other lifters do it differently.

Separately, the lowest weight asked when creating a reps exercise (009) had no
clear answer for weight stacks and dumbbells. Their lightest weight varies from
machine to machine, so the question was guesswork.

## Decision

- **Equipment replaces lowest weight.** A reps exercise picks one: barbell,
  plate-loaded machine, weight stack or cable, dumbbells, or bodyweight. The
  lowest weight is worked out from it and never asked:

  | Equipment                   | Weight logged    | Lowest target |
  | --------------------------- | ---------------- | ------------- |
  | Barbell                     | Bar + plates     | The bar       |
  | Plate machine, sled counted | Sled + plates    | The sled      |
  | Plate machine, plates only  | Plates           | Empty         |
  | Weight stack or cable       | The stack number | Above 0       |
  | Dumbbells                   | One dumbbell     | Above 0       |
  | Bodyweight                  | Added weight     | Empty         |

  Empty means nothing added. It shows as "Bodyweight" or "No plates".

- **Follow-up questions.** A barbell asks for the bar's weight, pre-filled with
  45 lb. A plate machine asks whether to count the sled, its weight if so, and
  whether plates go on one side or both. The other kinds ask nothing more.
- **Plates are worked out, never stored.** Logged sets and targets stay totals.
  Each user keeps one list of the plates at their gym. The open exercise card
  shows the plates for one side, heaviest first. When a weight can't be made
  exactly from the list, the card says so and shows the closest one that can.
  Below the bar or sled, it shows no plates.
- **Steps follow the plates.** On barbell and plate machine lifts, − and + move
  by the smallest jump that can be loaded: the lightest plate, times two when
  plates go on both sides. Everything else keeps 2.5 lb. − never goes below the
  lowest target. Where empty is allowed, − from the lowest step goes to empty.
  On stacks and dumbbells, − stops above 0, and typing accepts any weight
  above 0.
- **Equipment locks once the exercise has a logged set**, like its measurement
  type (req 3, 017). A barbell squat that becomes a dumbbell squat is a new
  exercise.
- **Changing the counted bar or sled weight rewrites the history.** Every logged
  set, track and confirmed target of the exercise shifts by the difference, in
  one transaction, so the history stays continuous. Turning the sled count on
  adds the sled's weight. Turning it off subtracts it, and any result at or
  below 0 becomes empty.

## Alternatives considered

- **Keep asking for a lowest weight:** one question that means something
  different for each kind of equipment, and is guesswork for stacks.
- **Store plates on each set:** an exact record of what was loaded, but every
  weight change would need a plate breakdown, and progression only uses totals.
- **Plates per exercise or per program:** plates belong to the gym, not to a
  lift. A list per gym went to `later.md`.
- **Lock the sled choice once logged:** simpler, but fixing a setup mistake
  would mean a new exercise and a split history.

## Consequences

- Creating a stack, dumbbell or bodyweight exercise takes no extra question. The
  database can now tell "not chosen" apart from a choice, so it requires
  equipment on every reps exercise.
- A brand-new track for a stack, dumbbell or plates-only exercise has no lowest
  weight to pre-fill, so its starting weight is typed once (014, source 4). A
  barbell starts at the bar, and a counted sled at the sled.
- Amends 009 (lowest weight, and the 2.5 lb step) and 014 (pre-filling never
  goes below the lowest weight, now worked out from the equipment).
- Plate math needs care with decimals: 92.5 lb on a 45 lb bar is 23.75 a side.
  It works in hundredths of a pound to avoid rounding errors.
