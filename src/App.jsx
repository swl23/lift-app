import ThemeToggle from "./components/ThemeToggle.jsx";
import DevMenu from "./components/DevMenu.jsx";

/*
 * Placeholder until the first screen is built. It checks the setup on a
 * phone: both fonts, the theme colors, the theme icon, and the safe areas
 * around the notch and home bar.
 */
function App() {
  return (
    // pt/pb keep content clear of the notch and home bar; px is the screen
    // edge padding.
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <header className="flex items-center justify-between">
        <h1 className="font-heading text-[28px] font-[650] tracking-tight">
          Lift
        </h1>
        <ThemeToggle />
      </header>

      <section className="flex flex-col gap-2 rounded-3xl bg-surf p-5">
        <p className="font-heading text-[26px] font-[650]">Hack squat</p>
        <p className="text-[15px] text-muted">3 × 8 · 100 lb</p>
        <p className="text-[13px] font-medium text-dim">
          Setup check: Mona Sans above, Inter here.
        </p>
      </section>

      <div className="flex gap-3" aria-hidden="true">
        {["bg-ink", "bg-muted", "bg-line", "bg-a0", "bg-a1", "bg-miss"].map(
          (color) => (
            <span key={color} className={`size-10 rounded-full ${color}`} />
          ),
        )}
      </div>

      {/* Dev tools for the fake store; left out of production builds. */}
      {import.meta.env.DEV && <DevMenu />}
    </main>
  );
}

export default App;
