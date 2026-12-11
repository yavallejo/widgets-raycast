import { describe, expect, it } from "vitest";

import {
  basicAuthHeader,
  buildTasksUrl,
  mapTasksResponse,
  meUrl,
  siteUrl,
  taskUrl,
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

  it("taskUrl uses the web-app hash route", () => {
    expect(taskUrl("foo", 7)).toBe("https://foo.teamwork.com/#tasks/7");
  });

  it("siteUrl is the site root (overflow path)", () => {
    expect(siteUrl("foo")).toBe("https://foo.teamwork.com/");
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
    expect(usersById.get(5)?.firstName).toBe("Ana");
    expect(usersById.get(6)?.lastName).toBe("Lee");
  });

  it("defaults missing assignees and tolerates empty payload", () => {
    const { tasks, usersById } = mapTasksResponse({
      tasks: [{ id: 1, name: "Bare" }],
    });
    expect(tasks[0].assigneeUserIds).toEqual([]);
    expect(tasks[0].dueDate).toBeNull();
    expect(usersById.size).toBe(0);
    expect(mapTasksResponse({}).tasks).toEqual([]);
    expect(mapTasksResponse(null).tasks).toEqual([]);
  });
});
