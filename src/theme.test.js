/*
 * Light and dark theme. docs/style.md "Themes".
 *
 * Where it fits: the theme icon on the main screen (ThemeToggle) calls these.
 * index.html applies a saved choice before the first paint, using the same
 * storage key.
 *
 * savedTheme() -> "light" | "dark" | null
 *   The user's saved choice. null when nothing is saved, the saved value is
 *   anything else, or storage is blocked.
 *
 * systemTheme() -> "light" | "dark"
 *   The phone's setting, from prefers-color-scheme.
 *
 * currentTheme() -> "light" | "dark"
 *   The saved choice if there is one, otherwise the phone's setting.
 *
 * toggleTheme() -> "light" | "dark"
 *   Flips the theme on screen, saves the new one, and puts it on <html> as
 *   the only theme class. Returns the new theme.
 *
 * Choices:
 *   - Once saved, the phone's setting is ignored; there's no way back to
 *     "follow the phone" in v1.
 *   - If storage is blocked, toggling still switches for this visit.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  STORAGE_KEY,
  savedTheme,
  systemTheme,
  currentTheme,
  toggleTheme,
} from "./theme.js";

// jsdom has no matchMedia, so each test says what the phone is set to.
function phoneIs(theme) {
  window.matchMedia = (query) => ({
    matches: query === "(prefers-color-scheme: light)" && theme === "light",
    addEventListener() {},
    removeEventListener() {},
  });
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("savedTheme", () => {
  test("null when nothing is saved", () => {
    expect(savedTheme()).toBe(null);
  });

  test("returns a saved light or dark", () => {
    localStorage.setItem(STORAGE_KEY, "light");
    expect(savedTheme()).toBe("light");
    localStorage.setItem(STORAGE_KEY, "dark");
    expect(savedTheme()).toBe("dark");
  });

  test("ignores any other saved value", () => {
    localStorage.setItem(STORAGE_KEY, "sepia");
    expect(savedTheme()).toBe(null);
  });

  test("null when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(savedTheme()).toBe(null);
  });
});

describe("systemTheme", () => {
  test("follows the phone", () => {
    phoneIs("light");
    expect(systemTheme()).toBe("light");
    phoneIs("dark");
    expect(systemTheme()).toBe("dark");
  });
});

describe("currentTheme", () => {
  test("follows the phone when nothing is saved", () => {
    phoneIs("light");
    expect(currentTheme()).toBe("light");
  });

  test("a saved choice wins over the phone", () => {
    phoneIs("light");
    localStorage.setItem(STORAGE_KEY, "dark");
    expect(currentTheme()).toBe("dark");
  });
});

describe("toggleTheme", () => {
  test("first tap flips the phone's theme and saves it", () => {
    phoneIs("dark");
    expect(toggleTheme()).toBe("light");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("light");
    expect(document.documentElement.className).toBe("light");
  });

  test("each tap after that flips again", () => {
    phoneIs("dark");
    toggleTheme();
    expect(toggleTheme()).toBe("dark");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.className).toBe("dark");
  });

  test("a saved choice keeps ignoring the phone", () => {
    phoneIs("light");
    localStorage.setItem(STORAGE_KEY, "dark");
    expect(toggleTheme()).toBe("light");
    phoneIs("dark");
    expect(currentTheme()).toBe("light");
  });

  test("keeps other classes on <html>", () => {
    phoneIs("dark");
    document.documentElement.classList.add("dark", "other");
    toggleTheme();
    expect([...document.documentElement.classList].sort()).toEqual([
      "light",
      "other",
    ]);
  });

  test("still switches when storage is blocked", () => {
    phoneIs("dark");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(toggleTheme()).toBe("light");
    expect(document.documentElement.className).toBe("light");
  });
});
