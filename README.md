# Lift App

A lean, flexible, phone-friendly web app for running a lifting program. Design a
split, let the app track which day is next, tap off sets at the gym, and see
your progress over time.

## Why

Most lifting apps lock you into a program, whether it's StrongLifts 5x5 or
Starting Strength. The app exists only to support the program and, often, some
dogmatic philosophy of weightlifting or exercise to go along with it. These apps
limit your ability to do anything off-plan or create your own split. My app lets
you create your own program. It also makes it easy for you to log one-off lifts
without disrupting your current split.

I'm also using the process of building this app as an opportunity to practice
system design, React, and building a real multi-user app end to end.

## Status

Requirements, data model and core logic are done. Next up: React screens.

- [x] Phase 0: Repo setup
- [x] Phase 1: Requirements and data model
- [x] Phase 2: Core logic (plain JS functions with tests)
- [ ] Phase 3: React screens
- [ ] Phase 4: Database, accounts, backend
- [ ] Phase 5: Deploy as an installable web app (PWA)
- [ ] Phase 6: V2 features (see `docs/later.md`)

## Tech

- JavaScript
- React, built and served with Vite
- Styling: Tailwind CSS
- Tests: Vitest and React Testing Library
- Database: PostgreSQL 15+ (see decision 011); host not yet chosen
- Hosting: not yet chosen

## Running it

Needs Node 24.

```sh
npm install
npm run dev    # prints a Local and a Network address
npm test       # every test once (npm run test:watch to rerun on save)
```

To try it on a phone, join the same Wi-Fi and open the Network address.

## Project notes

- `docs/requirements.md`: what v1 must do
- `docs/data-model.md`: the tables, and which rules the database enforces
- `docs/decisions/`: records of key decisions and why they were made
- `docs/later.md`: ideas for future versions
