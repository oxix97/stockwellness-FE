import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Fails when the checked-in OpenAPI types no longer match the backend spec.
 *
 * The backend repository is public, so CI reads the develop spec without a
 * token. Exit codes: 0 = in sync, 1 = drift (run `npm run sync-api`),
 * 2 = the spec or generator could not be read/run. A read failure is never
 * treated as "in sync", so the check fails closed; it runs as its own CI job
 * and is not part of `npm run build`, which stays offline.
 */
const DEFAULT_SOURCE =
  "https://raw.githubusercontent.com/oxix97/stockwellness/develop/stockwellness-api/src/main/resources/static/docs/openapi3.yaml";
const FETCH_ATTEMPTS = 3;
const MAX_REPORTED_LINES = 40;

const root = fileURLToPath(new URL("../", import.meta.url));
const source = process.env.OPENAPI_SPEC_SOURCE || DEFAULT_SOURCE;
const target = path.resolve(root, process.env.OPENAPI_SCHEMA_TARGET || "src/types/schema.d.ts");

async function readSpec(location) {
  if (!/^https?:\/\//.test(location)) return readFileSync(path.resolve(root, location), "utf8");

  let lastError;
  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(location, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < FETCH_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, attempt * 1_000));
    }
  }
  throw lastError;
}

function changedLines(expected, actual) {
  const expectedLines = new Set(expected.split("\n"));
  const actualLines = new Set(actual.split("\n"));
  const added = [...expectedLines].filter((line) => !actualLines.has(line)).map((line) => `+ ${line.trim()}`);
  const removed = [...actualLines].filter((line) => !expectedLines.has(line)).map((line) => `- ${line.trim()}`);
  return [...removed, ...added];
}

async function check(workDir) {
  let spec;
  try {
    spec = await readSpec(source);
  } catch (error) {
    console.error(
      `API drift check could not read the backend OpenAPI spec (${source}): ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return 2;
  }

  const specPath = path.join(workDir, "openapi3.yaml");
  const generatedPath = path.join(workDir, "schema.d.ts");
  writeFileSync(specPath, spec);

  const result = spawnSync(
    "npx",
    ["--no-install", "openapi-typescript", specPath, "-o", generatedPath],
    { cwd: root, encoding: "utf8", shell: process.platform === "win32" },
  );
  if (result.error || result.status !== 0) {
    console.error(`API drift check could not generate types: ${result.error?.message ?? result.stderr}`);
    return 2;
  }

  const expected = readFileSync(generatedPath, "utf8");
  let committed = "";
  try {
    committed = readFileSync(target, "utf8");
  } catch {
    // A missing artifact is drift, reported below.
  }

  if (expected === committed) {
    console.log(`API schema matches the backend spec (${source}).`);
    return 0;
  }

  const lines = changedLines(expected, committed);
  console.error(
    [
      `API schema drift: ${path.relative(root, target)} does not match the backend spec (${source}).`,
      "Regenerate it with: OPENAPI_SPEC_SOURCE=<backend openapi3.yaml> npm run sync-api",
      "Changed lines (- committed, + backend):",
      ...lines.slice(0, MAX_REPORTED_LINES),
      ...(lines.length > MAX_REPORTED_LINES ? [`... ${lines.length - MAX_REPORTED_LINES} more`] : []),
    ].join("\n"),
  );
  return 1;
}

const workDir = mkdtempSync(path.join(tmpdir(), "openapi-drift-"));
let exitCode = 2;
try {
  exitCode = await check(workDir);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
process.exit(exitCode);
