// @vitest-environment node
import { describe, expect, it } from "vitest";
import config from "../../playwright.actual-mock.config";

const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;

describe("actual-mock Playwright web server", () => {
  it("starts the worktree's own Vite without machine-specific absolute paths", () => {
    expect(webServer).toBeDefined();
    const command = webServer!.command;

    expect(command).not.toMatch(/(^|\s)(\/|[A-Za-z]:\\)/);
    expect(command).toBe("npx --no-install vite --host 127.0.0.1 --port 5173 --strictPort");
  });

  it("waits on the same origin the tests use", () => {
    expect(webServer!.url).toBe(config.use?.baseURL);
  });
});
