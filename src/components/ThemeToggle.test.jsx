/*
 * ThemeToggle: the sun or moon button on the main screen. docs/style.md
 * "Themes".
 *
 * Renders one button. In dark mode it shows a sun and is labeled "Switch to
 * light mode"; in light mode a moon, "Switch to dark mode". Tapping it flips
 * the theme (toggleTheme in src/theme.js) and the icon with it.
 *
 * Until the user taps it, it follows the phone if the phone's setting
 * changes while the app is open. After a tap it ignores the phone.
 */

import { beforeEach, describe, expect, test } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeToggle from "./ThemeToggle.jsx";

// A fake phone setting that tests can change while the app is open.
let phoneTheme = "dark";
let listeners = [];
function setPhone(theme) {
  phoneTheme = theme;
  act(() => listeners.forEach((listener) => listener()));
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  phoneTheme = "dark";
  listeners = [];
  window.matchMedia = (query) => ({
    get matches() {
      return (
        query === "(prefers-color-scheme: light)" && phoneTheme === "light"
      );
    },
    addEventListener: (_, listener) => listeners.push(listener),
    removeEventListener: (_, listener) => {
      listeners = listeners.filter((each) => each !== listener);
    },
  });
});

describe("ThemeToggle", () => {
  test("in dark mode it offers light", () => {
    render(<ThemeToggle />);
    expect(
      screen.getByRole("button", { name: "Switch to light mode" }),
    ).toBeInTheDocument();
  });

  test("in light mode it offers dark", () => {
    phoneTheme = "light";
    render(<ThemeToggle />);
    expect(
      screen.getByRole("button", { name: "Switch to dark mode" }),
    ).toBeInTheDocument();
  });

  test("a tap switches the theme and the button", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole("button"));
    expect(document.documentElement.className).toBe("light");
    expect(screen.getByRole("button")).toHaveAccessibleName(
      "Switch to dark mode",
    );
  });

  test("follows the phone until tapped", () => {
    render(<ThemeToggle />);
    setPhone("light");
    expect(screen.getByRole("button")).toHaveAccessibleName(
      "Switch to dark mode",
    );
  });

  test("ignores the phone after a tap", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole("button")); // now light
    setPhone("dark");
    expect(screen.getByRole("button")).toHaveAccessibleName(
      "Switch to dark mode",
    );
  });
});
