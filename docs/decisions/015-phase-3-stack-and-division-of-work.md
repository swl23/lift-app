# 15. Phase 3 stack and division of work

Date: 2026-12-05\

## Context

Phase 3 builds the React screens (004). Before it starts we need a build tool, a
test runner, a way to move between screens, a styling approach, and data to run
against before the database exists (Phase 4). Writing all of Phase 2's code
myself also cost momentum, so who writes what needed resetting.

## Decision

- **Build and tests:** Vite + React. Vitest + React Testing Library for screen
  tests; `src/core/` tests keep running.
- **Navigation:** a hand-rolled `useState` switch in `App`, no router.
- **Data before Phase 4:** an async fake store in `src/data/store.js`, kept in
  `localStorage` and seeded with example data. It has a simulated delay in
  development so loading states get built now. Phase 4 replaces only its
  insides.
- **Styling:** Tailwind, mostly wrapped inside shared components (`Button`,
  `NumberField`, `Stepper`, `Field`, `Screen`) so screen files stay readable.
- **Who writes what:** Claude writes setup, the store, the visual foundation,
  shared components, tests, a full component brief per screen, all styling and
  loading visuals. I write each screen's components, state, handlers and calls
  into `src/core/`.
- **Per screen:** discuss → Claude writes the test file and component brief → I
  build → Claude styles and walks me through it → Claude reviews my code → I
  check it on my phone → I commit.

## Alternatives considered

- **I write everything, styling included:** most practice, but slow, and styling
  isn't what I want to learn here.
- **CSS modules instead of Tailwind:** keeps styles out of my files entirely and
  adds no dependency, but I'd rather learn Tailwind, which is widely used.
- **React Router:** back-button support for free, but one more dependency for
  seven screens. Easy to adopt later.
- **No simulated delay:** simpler, but loading states would be missing until
  Phase 4.

## Consequences

- Adds dependencies: Vite, React, Vitest, React Testing Library, Tailwind.
- Screens call core functions synchronously and the store with `await`, so Phase
  4 doesn't change them.
- Full component briefs trade some practice at splitting components for
  momentum; we can switch to lighter briefs (I sketch, Claude corrects) later.
- Tailwind is written for readability over brevity, and each screen's styling
  comes with a 101-level walkthrough.
