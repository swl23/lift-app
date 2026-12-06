// Vite builds and serves the app; Vitest (configured under `test`) runs
// every *.test.js / *.test.jsx file in src/.
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Listen on the local network too, so a phone on the same Wi-Fi can open
    // the address Vite prints ("Network: http://192.168.x.x:5173").
    host: true,
  },
  test: {
    // jsdom is a fake browser, so screen tests can render components.
    environment: "jsdom",
    include: ["src/**/*.test.{js,jsx}"],
    setupFiles: ["./src/test/setup.js"],
  },
});
