import { defineConfig } from "@playwright/test";

const port = 5173;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "actual-investment.mock.e2e.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  outputDir: "test-results/actual-investment-mock",
  use: { baseURL, browserName: "chromium", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile-360", use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
    { name: "mobile-390", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    // 저장소 루트의 로컬 Vite를 직접 실행한다. `npm run dev`의 predev(sync-api)는
    // OPENAPI_SPEC_SOURCE가 있으면 생성 타입을 덮어쓰므로 E2E 서버 기동에서는 거치지 않는다.
    // strictPort: 5173이 막혀 있으면 다른 포트로 옮겨 가지 않고 바로 실패한다.
    command: `npx --no-install vite --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
