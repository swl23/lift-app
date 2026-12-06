// Runs before every test file.
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
// Adds matchers like expect(button).toBeInTheDocument().
import "@testing-library/jest-dom/vitest";

// Remove whatever the last test rendered, so tests don't see each other.
afterEach(() => {
  cleanup();
});
