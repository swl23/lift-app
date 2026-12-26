/*
 * DevMenu: development-only tools for the fake store (016).
 *
 * Closed, it's one "Dev" button. Tapping it opens a "Dev tools" panel with:
 *   - Delay: 0, 400 and 2000 ms buttons. The current delay is pressed
 *     (aria-pressed). Tapping one calls setDelay.
 *   - "Fail next save": arms failNextSave and then reads "Next save will
 *     fail" (disabled). Opening the panel again after the failure has
 *     happened shows "Fail next save" again (isFailNextArmed).
 *   - "Reset to my split", "Empty data" and "Mockup workout": replace the
 *     data, then reload the page so screens read it fresh. If that fails, the error message
 *     shows in the panel (role "alert"), nothing reloads, and the buttons
 *     work again.
 * App only renders it in development (import.meta.env.DEV).
 */

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DevMenu from "./DevMenu.jsx";
import {
  createExercise,
  failNextSave,
  getDelay,
  listExercises,
  setDelay,
} from "../data/store.js";

const reload = vi.fn();

beforeEach(() => {
  localStorage.clear();
  reload.mockClear();
  vi.stubGlobal("location", { ...window.location, reload });
});

afterEach(() => {
  vi.restoreAllMocks(); // first: setDelay saves to localStorage
  vi.unstubAllGlobals();
  setDelay(0);
  failNextSave(false);
});

async function openMenu() {
  const user = userEvent.setup();
  render(<DevMenu />);
  await user.click(screen.getByRole("button", { name: "Dev" }));
  return user;
}

describe("DevMenu", () => {
  test("starts closed", () => {
    render(<DevMenu />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("shows the current delay and changes it", async () => {
    const user = await openMenu();
    expect(screen.getByRole("button", { name: "0 ms" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "2000 ms" }));
    expect(getDelay()).toBe(2000);
    expect(screen.getByRole("button", { name: "2000 ms" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("arms a failed save", async () => {
    const user = await openMenu();
    await user.click(screen.getByRole("button", { name: "Fail next save" }));
    expect(
      screen.getByRole("button", { name: "Next save will fail" }),
    ).toBeDisabled();
  });

  test("after the failure happens, reopening offers it again", async () => {
    const user = await openMenu();
    await user.click(screen.getByRole("button", { name: "Fail next save" }));
    await user.click(screen.getByRole("button", { name: "Dev" })); // close

    // A screen saves, and the armed failure happens.
    await createExercise({
      name: "Goblet squat",
      measurement_type: "reps",
      equipment: "dumbbells",
      base_weight_lb: null,
      plate_sides: null,
    }).catch(() => {});

    await user.click(screen.getByRole("button", { name: "Dev" })); // open
    expect(
      screen.getByRole("button", { name: "Fail next save" }),
    ).toBeEnabled();
  });

  test("a failed reset says why and leaves the buttons usable", async () => {
    // The browser refuses every save, as when storage is full.
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const user = await openMenu();
    await user.click(screen.getByRole("button", { name: "Reset to my split" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save");
    expect(reload).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Reset to my split" }),
    ).toBeEnabled();
  });

  test("empty data empties the store and reloads", async () => {
    const user = await openMenu();
    await user.click(screen.getByRole("button", { name: "Empty data" }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(await listExercises()).toEqual([]);
  });

  test("reset brings the split back and reloads", async () => {
    const user = await openMenu();
    await user.click(screen.getByRole("button", { name: "Reset to my split" }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(await listExercises()).toHaveLength(21);
  });

  test("mockup workout loads the mockup's data and reloads", async () => {
    const user = await openMenu();
    await user.click(screen.getByRole("button", { name: "Mockup workout" }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    // The split's 21 lifts plus the mockup's Dead hang and Plank.
    expect(await listExercises()).toHaveLength(23);
  });
});
