// ============================================================================
// loader.ts — case loading + the two load-bearing conventions from spec §4.
//
//  1. Any JSON key starting with "_" is a human annotation; strip it before
//     anything else touches the data, so notes can never break parsing.
//  2. Exactly one entry point (audioFile | segmentsFile | transcriptText) must
//     be present.
// ============================================================================
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import type { Case } from "./types.ts";
import { ConfigError } from "./errors.ts";

/** Directories that hold inputs for cases, not cases themselves. */
const SKIP_DIRS = new Set(["segments", "audio", "fixtures"]);

/** Recursively collect *.json case paths under a directory. */
function collectCasePaths(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir).sort();
  } catch {
    return out;
  }
  for (const name of entries) {
    const path = join(dir, name);
    let st;
    try { st = statSync(path); } catch { continue; }
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(name) || name.startsWith(".")) continue;
      collectCasePaths(path, out);
      continue;
    }
    if (!name.endsWith(".json") || name.startsWith(".")) continue;
    // Skip non-case JSON (e.g. a bare segments array dumped next to cases).
    try {
      const raw = JSON.parse(readFileSync(path, "utf8"));
      if (!raw || typeof raw !== "object" || Array.isArray(raw) || !raw.adapter || !raw.id) continue;
    } catch {
      continue;
    }
    out.push(path);
  }
  return out;
}

/** Recursively drop every key that starts with "_". */
export function stripUnderscores<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripUnderscores) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith("_")) continue;              // human annotation — ignored
      out[k] = stripUnderscores(v);
    }
    return out as T;
  }
  return value;
}

export function loadCaseFile(path: string): Case {
  const file = basename(path);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new ConfigError(`${file}: invalid JSON. Fix the syntax in ${path}.`);
  }
  const c = stripUnderscores(raw) as Case;

  const present = (["audioFile", "segmentsFile", "transcriptText"] as const).filter((k) => c[k] != null);
  if (present.length !== 1) {
    const which = present.length ? present.map((k) => `"${k}"`).join(" and ") : `"audioFile"`;
    const problem = present.length === 0 ? "is missing" : "is set more than once";
    throw new ConfigError(
      `${file}: field ${which} ${problem}. Set exactly one of audioFile, segmentsFile, or transcriptText.`,
    );
  }
  if (!c.id) throw new ConfigError(`${file}: field "id" is missing. Add "id": "<case-id>".`);
  if (!c.adapter) throw new ConfigError(`${file}: field "adapter" is missing. Add "adapter": "<name>".`);
  if (!c.provenance) c.provenance = { kind: "silver" };  // unmarked drafts are silver
  return c;
}

/** Load a glob-ish set: a directory (recursive), or a comma-separated list of files. */
export function loadCases(spec: string): Case[] {
  const paths: string[] = [];
  for (const part of spec.split(",").map((s) => s.trim())) {
    let st;
    try { st = statSync(part); } catch { st = null; }
    if (st?.isDirectory()) {
      paths.push(...collectCasePaths(part));
    } else {
      paths.push(part);                          // single file (validated by loadCaseFile)
    }
  }
  // Stable, de-duplicated order so --jobs and reports don't shuffle.
  const seen = new Set<string>();
  const unique = paths.filter((p) => (seen.has(p) ? false : (seen.add(p), true)));
  return unique.map(loadCaseFile);
}

// ---- minimal JSON-Schema validator (spec §3 groundTruthSchema) -------------
// Just enough of JSON Schema to catch real authoring bugs: type, required,
// properties, items, enum. Returns a list of human-readable errors.
export function validateSchema(data: unknown, schema: any, path = "$"): string[] {
  if (!schema) return [];
  const errs: string[] = [];
  const t = schema.type as string | undefined;

  if (t === "object") {
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return [`${path}: expected object`];
    }
    for (const req of schema.required ?? []) {
      if (!(req in (data as object))) errs.push(`${path}.${req}: required`);
    }
    for (const [k, sub] of Object.entries(schema.properties ?? {})) {
      if (k in (data as object)) {
        errs.push(...validateSchema((data as any)[k], sub, `${path}.${k}`));
      }
    }
  } else if (t === "array") {
    if (!Array.isArray(data)) return [`${path}: expected array`];
    if (schema.items) {
      data.forEach((el, i) => errs.push(...validateSchema(el, schema.items, `${path}[${i}]`)));
    }
  } else if (t === "number" || t === "integer") {
    if (typeof data !== "number") errs.push(`${path}: expected ${t}`);
  } else if (t === "string") {
    if (typeof data !== "string") errs.push(`${path}: expected string`);
  }

  if (schema.enum && !schema.enum.includes(data)) {
    errs.push(`${path}: must be one of ${JSON.stringify(schema.enum)}`);
  }
  return errs;
}
