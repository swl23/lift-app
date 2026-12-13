import { useState } from "react";
import {
  emptyData,
  failNextSave,
  getDelay,
  isFailNextArmed,
  loadMockupWorkout,
  resetData,
  setDelay,
} from "../data/store.js";

const DELAYS = [0, 400, 2000];

/*
 * Development-only tools for the fake store (016). App shows it only when
 * import.meta.env.DEV is true, so it's never in a production build.
 *
 * A small "Dev" pill in the bottom-left corner opens a panel with:
 *   - Delay: how long every store call waits (0, 400 or 2000 ms).
 *   - Fail next save: the next write fails, to try the retry path. The
 *     label is read from the store each time the panel opens, so it resets
 *     once the failure has happened.
 *   - Reset to my split / Empty data / Mockup workout: replace the data,
 *     then reload. If that fails, the panel says why and the buttons work
 *     again. Mockup workout opens the style mockup's Lower 1 workout, part
 *     logged, to compare a screen with the mockup (docs/style.md).
 */
function DevMenu() {
  const [open, setOpen] = useState(false);
  const [delay, setDelayState] = useState(getDelay);
  const [failArmed, setFailArmed] = useState(isFailNextArmed);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  function toggleOpen() {
    if (!open) {
      // The armed failure may have happened since the panel last opened.
      setFailArmed(isFailNextArmed());
    }
    setOpen(!open);
  }

  function chooseDelay(ms) {
    setDelay(ms);
    setDelayState(ms);
  }

  function armFailure() {
    failNextSave();
    setFailArmed(true);
  }

  async function replaceData(action) {
    setBusy(true);
    setProblem(null);
    try {
      await action();
      // Reload so every screen reads the new data from scratch.
      window.location.reload();
    } catch (error) {
      setProblem(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Small, quiet buttons: this is a tool, not part of the design.
  const button =
    "rounded-full border border-line px-3 py-1.5 text-[13px] font-medium text-ink disabled:opacity-50";

  return (
    <div className="fixed bottom-[max(env(safe-area-inset-bottom),0.75rem)] left-3 z-50">
      {open && (
        <div
          role="dialog"
          aria-label="Dev tools"
          className="mb-2 flex w-64 flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-[13px] shadow-lg"
        >
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 font-medium text-muted">Delay</legend>
            <div className="flex gap-2">
              {DELAYS.map((ms) => (
                <button
                  key={ms}
                  type="button"
                  aria-pressed={delay === ms}
                  onClick={() => chooseDelay(ms)}
                  className={`${button} aria-pressed:bg-ink aria-pressed:text-bg`}
                >
                  {ms} ms
                </button>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            onClick={armFailure}
            disabled={failArmed}
            className={button}
          >
            {failArmed ? "Next save will fail" : "Fail next save"}
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => replaceData(resetData)}
              disabled={busy}
              className={button}
            >
              Reset to my split
            </button>
            <button
              type="button"
              onClick={() => replaceData(emptyData)}
              disabled={busy}
              className={button}
            >
              Empty data
            </button>
            <button
              type="button"
              onClick={() => replaceData(loadMockupWorkout)}
              disabled={busy}
              className={button}
            >
              Mockup workout
            </button>
          </div>

          {problem && (
            <p role="alert" className="text-ink">
              {problem}
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        aria-expanded={open}
        onClick={toggleOpen}
        className="rounded-full border border-line bg-surf px-3 py-1 text-[12px] font-medium text-muted"
      >
        Dev
      </button>
    </div>
  );
}

export default DevMenu;
