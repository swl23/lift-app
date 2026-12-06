/*
 * Light and dark theme (docs/style.md "Themes").
 *
 * The app follows the phone's setting until the user taps the theme icon.
 * From then on each tap flips the theme, and the choice is saved in this
 * browser (localStorage). There's no way back to "follow the phone" in v1.
 *
 * The CSS does the following-the-phone part on its own (src/index.css), so
 * this file only has to save a choice and put it on <html> as a class.
 */

// Also read by the small script in index.html; change both together.
const STORAGE_KEY = "theme";

// "light" or "dark" if the user has picked one, otherwise null.
function savedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    // Storage can be blocked (some private modes); act as if nothing's saved.
    return null;
  }
}

// What the phone is set to right now.
function systemTheme() {
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

// The theme on screen: the saved choice, or else the phone's setting.
function currentTheme() {
  return savedTheme() ?? systemTheme();
}

// Flip the theme on screen, save it, and return the new one.
function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Not saved, but still switch for this visit.
  }
  document.documentElement.classList.remove("light", "dark");
  document.documentElement.classList.add(next);
  return next;
}

export { STORAGE_KEY, savedTheme, systemTheme, currentTheme, toggleTheme };
