import { useEffect, useState } from "react";
import { currentTheme, savedTheme, toggleTheme } from "../theme.js";

/*
 * The sun or moon button on the main screen. It shows where a tap takes you:
 * a sun in dark mode (tap for light), a moon in light mode.
 */
function ThemeToggle() {
  const [theme, setTheme] = useState(currentTheme);

  // Until the user picks a theme, follow the phone if it switches while the
  // app is open (for example, automatic dark mode at sunset).
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: light)");
    function handleChange() {
      if (savedTheme() === null) {
        setTheme(currentTheme());
      }
    }
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(toggleTheme())}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      // A 44px circle with a thin outline (docs/style.md "Buttons": Icon).
      // active:scale-92 shrinks it a little while pressed.
      className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink transition-transform duration-150 ease-out-soft active:scale-92"
    >
      {isDark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

function SunIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  );
}

export default ThemeToggle;
