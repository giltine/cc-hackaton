/**
 * Loader for the `DOKPLOY_TARGETS` env var. Shape is identical to the
 * presas side (giltine/presas uses the same JSON array), so operators
 * can reuse the same value across both services.
 *
 * Example:
 *   DOKPLOY_TARGETS='[{"name":"giltine","url":"https://dokploy.giltine.com","token":"..."}]'
 */

export type DokployTarget = {
  name: string;
  url: string;
  token: string;
};

export type DokployTargetSummary = {
  name: string;
  url: string;
};

/**
 * Parses a `DOKPLOY_TARGETS` JSON string. Throws on malformed input,
 * missing fields, or duplicate names. Returns `[]` only when the input
 * is `undefined` / empty — callers decide whether that's fatal.
 */
export function parseDokployTargets(
  raw: string | undefined,
): DokployTarget[] {
  if (raw === undefined || raw.trim() === "") {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `DOKPLOY_TARGETS is not valid JSON: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  if (!Array.isArray(parsed)) {
    throw new Error("DOKPLOY_TARGETS must be a JSON array");
  }

  const targets: DokployTarget[] = [];
  const seenNames = new Set<string>();

  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error(
        `DOKPLOY_TARGETS[${i}] must be an object with name, url, token`,
      );
    }
    const obj = entry as Record<string, unknown>;
    const name = obj.name;
    const url = obj.url;
    const token = obj.token;

    if (typeof name !== "string" || name === "") {
      throw new Error(`DOKPLOY_TARGETS[${i}].name must be a non-empty string`);
    }
    if (typeof url !== "string" || url === "") {
      throw new Error(`DOKPLOY_TARGETS[${i}].url must be a non-empty string`);
    }
    if (typeof token !== "string" || token === "") {
      throw new Error(
        `DOKPLOY_TARGETS[${i}].token must be a non-empty string`,
      );
    }
    if (seenNames.has(name)) {
      throw new Error(`DOKPLOY_TARGETS contains duplicate name: ${name}`);
    }
    seenNames.add(name);

    targets.push({ name, url, token });
  }

  return targets;
}

// Cached across invocations — the env var is immutable for the lifetime
// of a Convex function instance, so reparsing the JSON on every action
// call is wasteful. Keyed by the raw string so a deploy with a changed
// env var picks up the new value without a cold start.
let cachedRaw: string | undefined;
let cachedTargets: DokployTarget[] = [];

/**
 * Loads targets with tokens from `process.env.DOKPLOY_TARGETS`. Use on
 * the server only — the returned value contains credentials.
 */
export function loadDokployTargets(): DokployTarget[] {
  const raw = process.env.DOKPLOY_TARGETS;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedTargets = parseDokployTargets(raw);
  }
  return cachedTargets;
}

/**
 * Public-safe view of the configured targets: no tokens. Intended to be
 * returned from a Convex function to populate UI dropdowns.
 */
export function listDokployTargetSummaries(): DokployTargetSummary[] {
  return loadDokployTargets().map(({ name, url }) => ({ name, url }));
}
