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

/** Official guide format: Basic base64("{apiToken}:password"). */
export function basicAuthHeader(token: string): string {
  return `Basic ${Buffer.from(`${token}:password`, "utf8").toString("base64")}`;
}

export function meUrl(site: string): string {
  return `https://${site}.teamwork.com/projects/api/v3/me.json`;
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
  return `https://${site}.teamwork.com/projects/api/v3/tasks.json?${params.toString()}`;
}

/** Web-app hash route. Unverified until first live dev run (see skill). */
export function taskUrl(site: string, taskId: number): string {
  return `https://${site}.teamwork.com/#tasks/${taskId}`;
}

/** Site root — overflow path for tasks hidden by the 12-item card cap. */
export function siteUrl(site: string): string {
  return `https://${site}.teamwork.com/`;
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

/** Defensively map a tasks.json response ({tasks, included.users}) to typed data. */
export function mapTasksResponse(payload: unknown): {
  tasks: TeamworkTask[];
  usersById: Map<number, TeamworkUser>;
} {
  const usersById = new Map<number, TeamworkUser>();
  if (
    isRecord(payload) &&
    isRecord(payload.included) &&
    isRecord(payload.included.users)
  ) {
    for (const value of Object.values(payload.included.users)) {
      if (!isRecord(value) || typeof value.id !== "number") continue;
      usersById.set(value.id, {
        id: value.id,
        firstName: typeof value.firstName === "string" ? value.firstName : "",
        lastName: typeof value.lastName === "string" ? value.lastName : "",
        avatarUrl: typeof value.avatarUrl === "string" ? value.avatarUrl : "",
      });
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

async function fetchJson(url: string, token: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Authorization: basicAuthHeader(token) },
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
  usersById: Map<number, TeamworkUser>;
  meId: number;
}> {
  const mePayload = await fetchJson(meUrl(input.site), input.token);
  const person = isRecord(mePayload) ? mePayload.person : undefined;
  const meId =
    isRecord(person) && typeof person.id === "number" ? person.id : null;
  if (meId === null)
    throw new Error("Unexpected Teamwork /me response (no person.id)");

  const tasksPayload = await fetchJson(
    buildTasksUrl(input.site, meId),
    input.token,
  );
  const { tasks, usersById } = mapTasksResponse(tasksPayload);
  return { tasks, usersById, meId };
}
