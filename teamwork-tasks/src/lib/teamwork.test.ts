import { afterEach, describe, expect, it, vi } from "vitest";

import {
  basicAuthHeader,
  buildTasksUrl,
  fetchMyTasks,
  mapTasksResponse,
  meUrl,
  siteUrl,
  taskUrl,
  TeamworkAuthError,
} from "./teamwork";

describe("basicAuthHeader", () => {
  it("uses guide-literal Basic base64({token}:password)", () => {
    expect(basicAuthHeader("tok123")).toBe(
      `Basic ${Buffer.from("tok123:password", "utf8").toString("base64")}`,
    );
  });
});

describe("urls", () => {
  it("meUrl hits the v3 me endpoint", () => {
    expect(meUrl("foo")).toBe(
      "https://foo.teamwork.com/projects/api/v3/me.json",
    );
  });

  it("buildTasksUrl carries my-tasks filters and sparse fields", () => {
    const url = buildTasksUrl("foo", 42);
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe(
      "https://foo.teamwork.com/projects/api/v3/tasks.json",
    );
    expect(u.searchParams.get("responsiblePartyIds")).toBe("42");
    expect(u.searchParams.get("orderBy")).toBe("duedate");
    expect(u.searchParams.get("orderMode")).toBe("asc");
    expect(u.searchParams.get("include")).toBe("users");
    expect(u.searchParams.get("includeTasksWithoutDueDates")).toBe("true");
    expect(u.searchParams.get("fields[tasks]")).toContain("dueDate");
    expect(u.searchParams.get("fields[users]")).toContain("firstName");
  });

  it("taskUrl uses the app path route (observed live)", () => {
    expect(taskUrl("foo", 7)).toBe("https://foo.teamwork.com/app/tasks/7");
  });

  it("siteUrl is the site root (overflow path)", () => {
    expect(siteUrl("foo")).toBe("https://foo.teamwork.com/");
  });

  it("custom-domain host is used as-is for API and web URLs", () => {
    const host = "desk.frontporchsolutions.com";
    expect(meUrl(host)).toBe(`https://${host}/projects/api/v3/me.json`);
    expect(taskUrl(host, 49499477)).toBe(`https://${host}/app/tasks/49499477`);
    expect(siteUrl(host)).toBe(`https://${host}/`);
    expect(buildTasksUrl(host, 7)).toContain(
      `https://${host}/projects/api/v3/tasks.json?`,
    );
  });
});

describe("mapTasksResponse", () => {
  const payload = {
    tasks: [
      {
        id: 11,
        name: "Ship widget",
        dueDate: "2026-12-10",
        status: "active",
        completedAt: null,
        completedOn: null,
        assigneeUserIds: [5, 6],
        parentTaskId: null,
      },
      {
        id: 12,
        name: "Legacy task",
        dueDate: null,
        status: "completed",
        completedAt: "2026-12-01T00:00:00Z",
      },
    ],
    included: {
      users: {
        "5": {
          id: 5,
          firstName: "Ana",
          lastName: "Ruiz",
          avatarUrl: "https://a",
        },
        "6": { id: 6, firstName: "Bob", lastName: "Lee", avatarUrl: "" },
      },
    },
    meta: { page: { pageOffset: 0, pageSize: 50, count: 2, hasMore: false } },
  };

  it("maps tasks and users by id", () => {
    const { tasks, usersById } = mapTasksResponse(payload);
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({
      id: 11,
      name: "Ship widget",
      dueDate: "2026-12-10",
      assigneeUserIds: [5, 6],
    });
    expect(usersById[5]?.firstName).toBe("Ana");
    expect(usersById[6]?.lastName).toBe("Lee");
    // Regression (live Widget Error 2026-12-14): useCachedPromise cache
    // serializes to JSON between runs — a Map loses .get() after restore.
    expect(JSON.parse(JSON.stringify(usersById))[5].firstName).toBe("Ana");
  });

  it("defaults missing assignees and tolerates empty payload", () => {
    const { tasks, usersById } = mapTasksResponse({
      tasks: [{ id: 1, name: "Bare" }],
    });
    expect(tasks[0].assigneeUserIds).toEqual([]);
    expect(tasks[0].dueDate).toBeNull();
    expect(Object.keys(usersById)).toHaveLength(0);
    expect(mapTasksResponse({}).tasks).toEqual([]);
    expect(mapTasksResponse(null).tasks).toEqual([]);
  });
});

describe("fetchMyTasks auth suffix fallback (live-observed 401: :password rejected)", () => {
  const jsonRes = (status: number, body: unknown) =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }) as Response;

  const meOk = jsonRes(200, { person: { id: 7, firstName: "Yan" } });
  const tasksOk = jsonRes(200, {
    tasks: [{ id: 1, name: "T", dueDate: "2026-12-11", assigneeUserIds: [] }],
    included: { users: {} },
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const authOfCall = (fn: { mock: { calls: unknown[][] } }, i: number) =>
    (fn.mock.calls[i]?.[1] as { headers?: Record<string, string> } | undefined)
      ?.headers?.Authorization;

  it("succeeds first-try with :password without retrying", async () => {
    const fn = vi.fn<(...args: unknown[]) => Promise<Response>>(
      async () => meOk,
    );
    fn.mockResolvedValueOnce(meOk).mockResolvedValueOnce(tasksOk);
    vi.stubGlobal("fetch", fn);

    const out = await fetchMyTasks({ site: "foo", token: "tok" });
    expect(out.meId).toBe(7);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(authOfCall(fn, 0)).toBe(basicAuthHeader("tok"));
  });

  it("retries /me with :x after a 401 on :password, then reuses :x for tasks", async () => {
    const fn = vi.fn<(...args: unknown[]) => Promise<Response>>(
      async () => meOk,
    );
    fn.mockResolvedValueOnce(jsonRes(401, {}))
      .mockResolvedValueOnce(meOk)
      .mockResolvedValueOnce(tasksOk);
    vi.stubGlobal("fetch", fn);

    const out = await fetchMyTasks({ site: "foo", token: "tok" });
    expect(out.meId).toBe(7);
    expect(out.tasks).toHaveLength(1);
    expect(fn).toHaveBeenCalledTimes(3);
    expect(authOfCall(fn, 1)).toBe(basicAuthHeader("tok", "x"));
    expect(authOfCall(fn, 2)).toBe(basicAuthHeader("tok", "x"));
  });

  it("throws TeamworkAuthError when both suffixes are rejected", async () => {
    const fn = vi.fn(async () => jsonRes(401, {}));
    vi.stubGlobal("fetch", fn);

    await expect(
      fetchMyTasks({ site: "foo", token: "tok" }),
    ).rejects.toBeInstanceOf(TeamworkAuthError);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
