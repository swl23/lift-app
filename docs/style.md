# Style

Status: direction agreed 2026-12-05, font picked the same day. The look and feel
of the Phase 3 screens. Claude styles every screen from this file (015); change
it here first when the direction changes.

Mockup (private canvas, interactive):
https://claude.ai/artifact/3usmYgRUoMjKViVnZiLu2D. It has the workout screen
(layout C) with the edit sheet and Finish summary, and a palette board.

**The mockup is the visual reference:** screens should look basically identical
to it. Where the mockup and this file disagree, "Mockup differences" below says
which one wins.

## Direction

- **Mostly monochrome.** Black and white with greys do almost all the work, like
  MacroFactor. Color is rare and deliberate, like Wealthfront's gradients:
  outlines, a shimmer, a glow, a status dot. Never a big filled area.
- **Calm screens.** Nothing cluttered, as in the NYT Games app. Each screen has
  one job and shows only what that job needs.
- **Things are shapes.** A set is a circle, an exercise is a row that opens into
  a card, a workout is a stack of those. You can read a workout before reading
  any words, as in StrongLifts, but without its colors and fonts.
- **Here and now.** The workout screen shows today only: no rest timer, no
  history (both in `docs/later.md`).
- **Motion matters as much as color.** Animation makes the app feel lively and
  confirms every tap; color makes it feel sleek. iPhone web apps can't vibrate,
  so motion is the only tap feedback.
- **One hand, glancing between sets.** Everything important reads at arm's
  length, and the main actions sit low, within thumb reach.

## Themes

- Dark is designed first; light is the same design by day.
- The app follows the phone's setting until the user taps the sun or moon icon.
  From then on the icon flips between light and dark, and the app remembers the
  choice on that device. There's no way back to "follow the phone" in v1, and no
  settings page: the icon sits on the main screen.
- Every color is a CSS variable (`--bg`, `--ink`, ...) set once per theme, and
  Tailwind's color names point at those variables. Screens never name a hex
  value, so switching theme means changing one class on `<html>`.

## Color

### Greys (both themes)

| Role       | Variable  | Dark      | Light     | Used for                            |
| ---------- | --------- | --------- | --------- | ----------------------------------- |
| Background | `--bg`    | `#0A0A0B` | `#F7F7F5` | Screen background                   |
| Card       | `--surf`  | `#151517` | `#FFFFFF` | Open exercise card, sheets, notices |
| Raised     | `--surf2` | `#1E1E21` | `#EEEEEC` | Stepper buttons, focused inputs     |
| Line       | `--line`  | `#2A2A2E` | `#DEDEDB` | Dividers, outlines of later sets    |
| Faint      | `--dim`   | `#5A5A61` | `#A9A9A4` | Hints only, never needed text       |
| Muted      | `--muted` | `#9C9CA4` | `#5E5E64` | Secondary text, labels              |
| Ink        | `--ink`   | `#F4F4F5` | `#0B0B0C` | Main text, logged sets, solid fills |

Muted and Ink pass 4.5:1 contrast on Background and Card. Faint doesn't, so it
only repeats something shown elsewhere (the target reps inside a later set's
circle, also shown in the "next set" line).

### Accent: Aurora

| Variable | Dark                  | Light     | What it is                |
| -------- | --------------------- | --------- | ------------------------- |
| `--a0`   | `#6EF2C8`             | `#0FA97A` | Gradient start (mint)     |
| `--a1`   | `#7AA7FF`             | `#3B6FE0` | Gradient end (blue)       |
| `--miss` | `#FFB45C`             | `#A85E00` | Short of the plan (amber) |
| `--glow` | `--a0` at 40% opacity | same      | Tap ring around a set     |

Light versions are deeper so outlines and small amber text still read on white.
Ember (coral to gold) and Violet (violet to pink) were tried and are kept on the
palette board for reference.

**The accent is allowed only in these places:**

- The outline of the Finish button and of a changed target's chip on the summary
  (a 1.5px gradient border).
- The shimmer that sweeps through a set circle when it's tapped, and the ring
  that spreads from it.
- The glow behind the edit sheet.
- The changed-weight dot on a set.
- The focus outline of a typed field.
- The done screen's ring after Submit.

**Amber (`--miss`) always means "short of the plan":** the missed-reps dot, the
unfinished tag on the summary, and the "N exercises unfinished" line that
matches it. Red isn't used anywhere: a miss still counts (req 15), so it's
information, not a scolding.

## Type

- **Headings: Mona Sans at 112% width.** Exercise names, screen titles, and the
  numbers inside set circles and steppers. The extra width makes a name read as
  a shape without more weight or color.
- **Body: Inter.** Everything else: targets, labels, status lines, chips, tags,
  buttons and typed fields.
- Both are free Google Fonts (SIL Open Font License), used as variable fonts, so
  in-between weights like 550 and 650 work. Picked from five pairs on the
  comparison canvas: https://claude.ai/artifact/FsXCgotBP4joueFnqxZ1PT.
- **Self-hosted:** the variable woff2 files live in `public/fonts/`, declared
  with `@font-face` in our own CSS. No npm package and no Google Fonts link, so
  phones never contact Google and the installed app (003) can cache them.
- Fallbacks: `"Mona Sans", system-ui, sans-serif` and
  `Inter, system-ui, sans-serif`. The 112% width needs Mona Sans's width axis,
  so its `@font-face` declares `font-stretch: 75% 125%`.
- Every number uses tabular figures (`font-variant-numeric: tabular-nums`) so
  digits don't shift as values change.
- Weight is always "lb", never "lbs". Times are `m:ss`.
- Sentence case everywhere, including buttons.

| Size | Weight | Font      | Used for                                    |
| ---- | ------ | --------- | ------------------------------------------- |
| 12px | 500    | Inter     | Weight note under a set, tags               |
| 13px | 500    | Inter     | Labels, a closed row's target, summary chip |
| 15px | 400    | Inter     | Secondary text (targets, status)            |
| 15px | 550    | Inter     | Small button labels (Finish)                |
| 17px | 550    | Mona Sans | A closed exercise's name, header title      |
| 17px | 600    | Inter     | Main button labels (Submit, Save set)       |
| 19px | 600    | Inter     | The "next set" line on the open card        |
| 24px | 650    | Mona Sans | Values in steppers                          |
| 26px | 650    | Mona Sans | The open exercise's name, set-circle labels |
| 28px | 650    | Mona Sans | Done screen title                           |

## Space and shape

- **Screen:** designed at 390 × 844 (iPhone 13 Pro). Leave room for the notch
  and home bar with `env(safe-area-inset-*)`: about 58px above the header and
  40px below the last button.
- **Padding:** 16–20px at the screen edges, 16–20px inside cards.
- **Corners:** set circles are full circles; cards 24px; the edit sheet 28px;
  big buttons 18px; small buttons, chips and tags are pills.
- **Touch targets:** at least 44 × 44px; main buttons 56px tall. Set circles are
  72px with up to 3 sets, 62px with 4, 52px with 5 or more.
- **Thumb reach:** Submit, Save set and Clear set sit at the bottom. The header
  holds only the theme icon and Finish.
- Set circles turn off text selection, the iOS long-press menu and double-tap
  zoom (`touch-action: manipulation`), so fast taps and long presses work.

## Shared pieces

### Set circle

| State  | Look                              | Label inside        |
| ------ | --------------------------------- | ------------------- |
| Later  | Line-colored outline, faint label | Target reps or time |
| Next   | Ink outline, ink label            | Target reps or time |
| Logged | Solid ink fill, background label  | Actual reps or time |

An AMRAP set not yet logged shows "+". A timed set with no target shows "max".

**Status dot** (top right, one at most; a weight change wins):

- **Changed weight:** accent gradient dot, and the set's weight in small text
  under the circle ("90 lb"). Heavier or lighter than planned.
- **Missed:** amber dot. The planned weight, but fewer reps (or less time) than
  the target. AMRAP and timed sets with no target never get one.

### Progress dots

Small dots beside a closed exercise's name, one per set: empty outline means not
logged, full means done as planned (or heavier), half-filled means logged but
short of the plan.

### Exercise row and card (layout C)

The workout screen is one list. Exactly one exercise is open as a card (name
large, target, set circles, "2 of 3 done · 1 left", and the next set's target in
bold); the rest are rows with their name, target and progress dots. Tapping a
row opens it and closes the last one. Layouts A (every exercise open) and B (one
exercise per screen) were tried and dropped.

### Edit sheet

Opens from the bottom on a long press. Title "Set 3 · Hack squat" with the plan
under it, Cancel at the top right, then steppers (weight and reps, or minutes
and seconds) with − and + buttons and typed values, then Clear set and Save set.

### Finish summary

- A notice at the top when anything is unfinished: amber dot and "2 exercises
  unfinished", then "Unlogged sets count as skipped."
- A "Next time" list, one row per exercise. Each row has the name, then either a
  status ("All sets hit", "Missed reps", "AMRAP") or an amber outlined tag
  ("Unfinished · 1 of 3").
- On the right, a chip: "Stay" in muted text, or the new values with their
  change, one per line ("180 lb (+5)" over "10 reps (reset)"), with a gradient
  outline that glows once. "reset" means reps went back to the bottom of the
  range because the weight went up.
- Tapping a lift's row opens its steppers in place. Timed rows don't open.
- Submit workout at the bottom, full width.

### Buttons

| Kind           | Look                              | Used for          |
| -------------- | --------------------------------- | ----------------- |
| Solid          | Ink fill, background-colored text | Submit, Save set  |
| Ghost          | Line outline, no fill             | Clear set, Cancel |
| Accent outline | Gradient border, background fill  | Finish            |
| Icon           | 44px circle, line outline         | Theme, back       |

### Still to design

The "saved" mark and save error on a set (req 22), loading states for the fake
store's delay (015), empty states, the other screens, and the app icon. Each
gets designed with its screen.

## Mockup differences

Settled once, before the first component. (To be filled in at setup, for
example: the mockup uses Inter everywhere, but names and numbers use Mona Sans
as described under Type.)

## Motion

Plain CSS transitions and keyframes, no animation library (ask before adding
one). Every tap gets a visible answer within a tenth of a second.

- **Timing:** 150–450ms. The standard curve is `cubic-bezier(.2, .8, .2, 1)`
  (fast out, gentle stop); things that pop in use a slight overshoot,
  `cubic-bezier(.2, .9, .3, 1.25)`.
- **Press:** a set circle shrinks to 92% while pressed.
- **Log a set:** a gradient shimmer sweeps through the circle (700ms) and a soft
  accent ring spreads out from it (600ms). A new status dot pops in.
- **Open and close an exercise:** the old card shrinks back into a row while the
  new one grows open (420ms); its name grows, its progress dots fade out, and
  its set circles pop in one after another, 50ms apart. Uses
  `grid-template-rows` transitions, which need iOS 17.4 or newer. On older
  phones the card snaps open instantly; nothing else changes.
- **Edit sheet:** the backdrop fades in (200ms) and the sheet slides up with a
  slight overshoot (340ms).
- **Screens:** the Finish summary slides in from the right (450ms) and back out.
- **Summary chips:** a changed target's chip glows once, half a second after the
  screen opens.
- **Done:** a ring pops in and a check draws itself after Submit.
- **Theme switch:** background and text colors fade over 300ms.
- **Reduced motion:** if the phone asks for less motion
  (`prefers-reduced-motion`), every animation and transition is turned off.
