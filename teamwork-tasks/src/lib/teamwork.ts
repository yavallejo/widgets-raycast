import { apiHost } from "./format";
import type { TeamworkTask } from "./grouping";

export interface TeamworkUser {
  id: number;
  firstName: string;
  lastName: string;
  avatarUrl: string;
}

export class TeamworkAuthError extends Error {
  constructor(message = "Teamwork rejected the API token (401)") {
    super(message);
    this.name = "TeamworkAuthError";
  }
}

/**
 * Basic base64("{apiToken}:{suffix}"). The official guide words the
 * suffix as literal "password"; live testing (2026-12-11) got a 401
 * with it, so callers retry once with "x" (classic Teamwork examples).
 */
export function basicAuthHeader(token: string, suffix = "password"): string {
  return `Basic ${Buffer.from(`${token}:${suffix}`, "utf8").toString("base64")}`;
}

export function meUrl(site: string): string {
  return `https://${apiHost(site)}/projects/api/v3/me.json`;
}

export function buildTasksUrl(site: string, meId: number): string {
  const params = new URLSearchParams({
    responsiblePartyIds: String(meId),
    orderBy: "duedate",
    orderMode: "asc",
    include: "users",
    includeTasksWithoutDueDates: "true",
    pageSize: "50",
    page: "1",
    "fields[tasks]":
      "id,name,dueDate,status,completedAt,completedOn,assigneeUserIds,parentTaskId",
    "fields[users]": "id,firstName,lastName,avatarUrl",
  });
  return `https://${apiHost(site)}/projects/api/v3/tasks.json?${params.toString()}`;
}

/**
 * Task deep link on the app path route, observed live
 * (https://desk.frontporchsolutions.com/app/tasks/{id}); the legacy
 * /#tasks/{id} hash guess superseded.
 */
export function taskUrl(site: string, taskId: number): string {
  return `https://${apiHost(site)}/app/tasks/${taskId}`;
}

/** Site root — overflow path for tasks hidden by the 12-item card cap. */
export function siteUrl(site: string): string {
  return `https://${apiHost(site)}/`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function numArray(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (x): x is number => typeof x === "number" && Number.isFinite(x),
  );
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/**
 * Defensively map a tasks.json response ({tasks, included.users}) to
 * typed data. usersById is a plain record, NOT a Map: useCachedPromise
 * serializes cached results to JSON between widget runs, and a Map
 * loses .get() after restore (live Widget Error 2026-12-14).
 */
export function mapTasksResponse(payload: unknown): {
  tasks: TeamworkTask[];
  usersById: Record<number, TeamworkUser>;
} {
  const usersById: Record<number, TeamworkUser> = {};
  if (
    isRecord(payload) &&
    isRecord(payload.included) &&
    isRecord(payload.included.users)
  ) {
    for (const value of Object.values(payload.included.users)) {
      if (!isRecord(value) || typeof value.id !== "number") continue;
      usersById[value.id] = {
        id: value.id,
        firstName: typeof value.firstName === "string" ? value.firstName : "",
        lastName: typeof value.lastName === "string" ? value.lastName : "",
        avatarUrl: typeof value.avatarUrl === "string" ? value.avatarUrl : "",
      };
    }
  }

  const rawTasks =
    isRecord(payload) && Array.isArray(payload.tasks) ? payload.tasks : [];
  const tasks: TeamworkTask[] = [];
  for (const raw of rawTasks) {
    if (!isRecord(raw) || typeof raw.id !== "number") continue;
    tasks.push({
      id: raw.id,
      name: typeof raw.name === "string" ? raw.name : "",
      dueDate: strOrNull(raw.dueDate),
      status: strOrNull(raw.status),
      completedAt: strOrNull(raw.completedAt),
      completedOn: strOrNull(raw.completedOn),
      assigneeUserIds: numArray(raw.assigneeUserIds),
      parentTaskId:
        typeof raw.parentTaskId === "number" ? raw.parentTaskId : null,
    });
  }
  return { tasks, usersById };
}

async function fetchJson(url: string, authHeader: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Authorization: authHeader },
  });
  if (res.status === 401) throw new TeamworkAuthError();
  if (!res.ok)
    throw new Error(
      `Teamwork request failed (${res.status} ${url.split("?")[0]})`,
    );
  return res.json();
}

/** Resolve me, then fetch my tasks. Sequential, well under the 30s widget budget. */
export async function fetchMyTasks(input: {
  site: string;
  token: string;
}): Promise<{
  tasks: TeamworkTask[];
  usersById: Record<number, TeamworkUser>;
  meId: number;
}> {
  // Auth suffix ambiguity (guide ":password" vs classic ":x"): try the
  // guide format on /me, retry once with ":x" on 401, reuse the winner.
  let authHeader: string | null = null;
  let mePayload: unknown;
  let lastAuthError: TeamworkAuthError | null = null;
  for (const suffix of ["password", "x"]) {
    const header = basicAuthHeader(input.token, suffix);
    try {
      mePayload = await fetchJson(meUrl(input.site), header);
      authHeader = header;
      break;
    } catch (e) {
      if (!(e instanceof TeamworkAuthError)) throw e;
      lastAuthError = e;
    }
  }
  if (authHeader === null) throw lastAuthError ?? new TeamworkAuthError();

  const person = isRecord(mePayload) ? mePayload.person : undefined;
  const meId =
    isRecord(person) && typeof person.id === "number" ? person.id : null;
  if (meId === null)
    throw new Error("Unexpected Teamwork /me response (no person.id)");

  const tasksPayload = await fetchJson(
    buildTasksUrl(input.site, meId),
    authHeader,
  );
  const { tasks, usersById } = mapTasksResponse(tasksPayload);
  return { tasks, usersById, meId };
}
