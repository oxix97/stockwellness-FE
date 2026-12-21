import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const script = path.join(root, "scripts/check-api-drift.mjs");
const fixture = path.join(root, "scripts/__tests__/fixtures/drift-openapi.yaml");
// Each case spawns openapi-typescript; allow for a loaded CI runner.
const SPAWN_TIMEOUT_MS = 60_000;

function runCheck(source: string, target: string) {
  return spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, OPENAPI_SPEC_SOURCE: source, OPENAPI_SCHEMA_TARGET: target },
  });
}

function generate(source: string, target: string) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts/sync-api.mjs")], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, OPENAPI_SPEC_SOURCE: source, OPENAPI_SCHEMA_TARGET: target },
  });
  expect(result.status, result.stderr).toBe(0);
}

describe("backend OpenAPI drift check", { timeout: SPAWN_TIMEOUT_MS }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "api-drift-"));

  it("passes when the committed schema matches the backend spec", () => {
    const target = path.join(dir, "match.d.ts");
    generate(fixture, target);

    const result = runCheck(fixture, target);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("matches");
  });

  it("fails when the backend spec changed but the schema was not regenerated", () => {
    const target = path.join(dir, "stale.d.ts");
    generate(fixture, target);
    const changedSpec = path.join(dir, "changed.yaml");
    writeFileSync(changedSpec, readFileSync(fixture, "utf8").replace("type: number", "type: number\n                    nullable: true"));

    const result = runCheck(changedSpec, target);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("npm run sync-api");
    expect(result.stderr).toContain("number | null");
  });

  it("fails closed with a clear message when the spec cannot be read", () => {
    const result = runCheck(path.join(dir, "missing.yaml"), path.join(dir, "unused.d.ts"));

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("could not read the backend OpenAPI spec");
  });
});
