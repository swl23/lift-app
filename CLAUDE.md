# Lift App: notes for Claude

Learning project: practicing React, system design, and a full-stack app. Current
phase: the first unchecked item under "Status" in @README.md.

## How to help

- Each phase runs: discuss → record any decisions → Claude writes the brief
  (`docs/briefs/`, see "Briefs" below) and the test file → I write code until
  the tests pass → Claude reviews it like a pull request → I commit → checkpoint
  before the next phase.
- Ask questions before starting a new phase. Use cases are a good way to resolve
  questions.
- Explain trade-offs before code. Through Phase 2 I wrote core logic myself.
  From Phase 3: you write setup, the data store, tests, a brief per component,
  and all Tailwind styling (junior-readable, clarity over concise). Each brief
  includes the component's markup, already styled, as static JSX with example
  values. I turn it into the working component: props, state, handlers and data.
  I copy the classes as given and flag any that seem wrong instead of changing
  them. Components report their state with attributes (`data-state`,
  `aria-expanded`), and your classes style those, so the look never depends on
  how I wrote the logic. At review, after the code review, compare the screen
  with the mockup in both themes (Dev menu → Mockup workout); you fix
  differences caused by styling, I fix ones caused by state. After styling a
  screen, walk me through it at a 101 level. You still write complex pieces like
  auth and deployment, and explain them line by line.
- Free tiers by default. Before suggesting any paid service, give me a short
  written pros/cons case.
- Show proposed edits before making them. Don't commit or push unless I ask.
  When I do: small doc changes go straight to main; anything else goes on a new
  branch with a PR.
- Don't add dependencies without asking.
- Database design: I have little relational database experience. Research best
  practices and make the database calls yourself. Ask me only questions that
  change the user experience, framed as a use case and its effect on usability,
  not column or relationship details.

## Project conventions

- Plain JavaScript (see docs/decisions/001). At the end of Phase 2, raise
  whether TypeScript is worth adopting. Prettier, 80 columns. Never mention
  Prettier or what you did to fit its formatting; just follow it silently.
- Tests: Vitest via `npm test` (`npm run test:watch` while working). Code is
  colocated by module (`nextDay.js` + `nextDay.test.js`); a module moves into
  its own folder only if it outgrows two files.
- Briefs: one Markdown file per component or module I'll write, in
  `docs/briefs/`, in this order: one-line summary, what to compare against in
  the mockup, inputs (a table: prop, example, meaning, what null or missing
  means), what it shows (a table per state), what it does (a table: user action,
  callback, arguments), a "What you write" checklist, what's not this
  component's job, the styled HTML, and the tests in plain words. Tables and
  short lines over paragraphs.
- Test files open with one line pointing to their brief. Write fixtures out in
  full, with a comment on what each represents; readability beats helper
  functions.
- Commits: `type: summary` (refer to commit types articulated here:
  https://www.conventionalcommits.org/en/v1.0.0/).
- Periodically review decision records and requirements doc to check if there
  are contradictory/outdated issues.

## Keeping the project's history

I'm new to maintaining docs across a long project, so prompt me when it's time,
briefly, and offer a draft I can accept or edit.

- Decision records (docs/decisions/, ADR snippet in .vscode/): suggest one when
  we pick between real alternatives and the choice is hard to undo, affects
  several parts of the app, or I'd later wonder "why did we do this?" (e.g.
  database choice, auth approach, how "next day" is computed). Skip small or
  easily reversed choices.
- Later (docs/later.md): when we defer a feature, offer an entry for it.
- README: when a phase looks done, say so and suggest checking it off.
- STATUS.md: read it at the start of each chat instead of the whole repo. Keep
  it current without asking: whenever you make a commit that changes the phase,
  next step, latest decision record or open items, update STATUS.md in the same
  commit.
- This file: if how I want help changes (e.g. a new phase needs a different
  approach), propose an edit here.
