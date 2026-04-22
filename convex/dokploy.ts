import { ConvexError, v } from "convex/values";
import { action, query } from "./_generated/server";
import {
  loadDokployTargets,
  listDokployTargetSummaries,
  type DokployTarget,
  type DokployTargetSummary,
} from "../lib/config/dokployTargets";

/**
 * Thin read-only client for the Dokploy REST API. Ported from presas's
 * Go `dokploy/client.go` — only the read methods cc needs for
 * populating the environments dropdown.
 *
 * Only the fields cc actually uses are declared on the response types.
 * Dokploy returns additional fields (per-engine database listings,
 * timestamps, status flags, etc.) — they're ignored rather than
 * typed so the port stays small. See presas's client.go for the full
 * shape.
 */

export type DokployApplication = {
  applicationId: string;
  name: string;
  sourceType?: string;
};

export type DokployProject = {
  projectId: string;
  name: string;
  description?: string;
};

export type DokployEnvironment = {
  environmentId: string;
  name: string;
  projectId: string;
  applications: DokployApplication[];
};

// Truncate long error bodies so Convex logs don't drown in HTML 502 pages.
const MAX_ERROR_BODY_CHARS = 500;

export class DokployAPIError extends Error {
  readonly method: string;
  readonly path: string;
  readonly statusCode: number;
  readonly body: string;

  constructor(
    method: string,
    path: string,
    statusCode: number,
    body: string,
  ) {
    super(`${method} ${path}: Dokploy API returned ${statusCode}: ${body}`);
    this.name = "DokployAPIError";
    this.method = method;
    this.path = path;
    this.statusCode = statusCode;
    this.body = body;
  }
}

export class DokployClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(target: DokployTarget) {
    this.baseUrl = target.url.replace(/\/+$/, "");
    this.token = target.token;
  }

  private async getJson(path: string): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "GET",
      headers: {
        "x-api-key": this.token,
        Accept: "application/json",
      },
    });

    const rawBody = await res.text();

    if (!res.ok) {
      const truncated =
        rawBody.length > MAX_ERROR_BODY_CHARS
          ? `${rawBody.slice(0, MAX_ERROR_BODY_CHARS)}…`
          : rawBody;
      throw new DokployAPIError("GET", path, res.status, truncated);
    }

    if (rawBody === "") return null;
    try {
      return JSON.parse(rawBody);
    } catch (err) {
      throw new ConvexError({
        code: "DOKPLOY_PARSE_ERROR",
        path,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async listProjects(): Promise<DokployProject[]> {
    return assertArray<DokployProject>(
      "/api/project.all",
      await this.getJson("/api/project.all"),
    );
  }

  async getEnvironmentsByProject(
    projectId: string,
  ): Promise<DokployEnvironment[]> {
    const path = `/api/environment.byProjectId?projectId=${encodeURIComponent(projectId)}`;
    return assertArray<DokployEnvironment>(path, await this.getJson(path));
  }

  async getEnvironment(environmentId: string): Promise<DokployEnvironment> {
    const path = `/api/environment.one?environmentId=${encodeURIComponent(environmentId)}`;
    return assertObject<DokployEnvironment>(path, await this.getJson(path));
  }
}

function assertArray<T>(path: string, body: unknown): T[] {
  if (!Array.isArray(body)) {
    throw new ConvexError({ code: "DOKPLOY_BAD_RESPONSE", path });
  }
  return body as T[];
}

function assertObject<T>(path: string, body: unknown): T {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ConvexError({ code: "DOKPLOY_BAD_RESPONSE", path });
  }
  return body as T;
}

/**
 * Resolve a target name to full credentials. Throws an error naming the
 * valid targets so UI breakage caused by a bad name is diagnosable
 * without SSH access.
 */
function resolveTarget(name: string): DokployTarget {
  const targets = loadDokployTargets();
  const match = targets.find((t) => t.name === name);
  if (match) return match;

  throw new ConvexError({
    code: "UNKNOWN_DOKPLOY_TARGET",
    name,
    known: targets.map((t) => t.name),
  });
}

/**
 * Expose the configured targets (name + url only, no tokens) so the UI
 * can render a target dropdown.
 */
export const listTargets = action({
  args: {},
  returns: v.array(v.object({ name: v.string(), url: v.string() })),
  handler: async (): Promise<DokployTargetSummary[]> => {
    return listDokployTargetSummaries();
  },
});

/**
 * Query form of the target summaries. Prefer this over the action
 * when called from `useQuery` on the client — cheaper and reactive.
 */
export const listDokployTargets = query({
  args: {},
  returns: v.array(v.object({ name: v.string(), url: v.string() })),
  handler: async (): Promise<DokployTargetSummary[]> => {
    return listDokployTargetSummaries();
  },
});

/**
 * Re-throw `DokployAPIError` as a `ConvexError` so the client keeps
 * structured access to statusCode/path/body — Convex strips `Error`
 * messages in production.
 */
async function withDokployErrorBoundary<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof DokployAPIError) {
      throw new ConvexError({
        code: "DOKPLOY_API_ERROR",
        method: err.method,
        path: err.path,
        statusCode: err.statusCode,
        body: err.body,
      });
    }
    throw err;
  }
}

export const listProjects = action({
  args: { target: v.string() },
  returns: v.array(
    v.object({
      projectId: v.string(),
      name: v.string(),
      description: v.optional(v.string()),
    }),
  ),
  handler: async (_ctx, { target }): Promise<DokployProject[]> =>
    withDokployErrorBoundary(async () => {
      const client = new DokployClient(resolveTarget(target));
      const projects = await client.listProjects();
      return projects.map((p) => ({
        projectId: p.projectId,
        name: p.name,
        description: p.description,
      }));
    }),
});

export const listEnvironmentsForProject = action({
  args: { target: v.string(), projectId: v.string() },
  returns: v.array(
    v.object({
      environmentId: v.string(),
      name: v.string(),
      applications: v.array(
        v.object({
          applicationId: v.string(),
          name: v.string(),
          sourceType: v.optional(v.string()),
        }),
      ),
    }),
  ),
  handler: async (
    _ctx,
    { target, projectId },
  ): Promise<
    Array<{
      environmentId: string;
      name: string;
      applications: DokployApplication[];
    }>
  > =>
    withDokployErrorBoundary(async () => {
      const client = new DokployClient(resolveTarget(target));
      const envs = await client.getEnvironmentsByProject(projectId);
      return envs.map((e) => ({
        environmentId: e.environmentId,
        name: e.name,
        applications: (e.applications ?? []).map((a) => ({
          applicationId: a.applicationId,
          name: a.name,
          sourceType: a.sourceType,
        })),
      }));
    }),
});
