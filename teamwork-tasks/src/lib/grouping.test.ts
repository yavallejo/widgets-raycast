import { describe, expect, it } from "vitest";

import {
  bucketOf,
  isPending,
  selectForCard,
  visibleCardItems,
  type TeamworkTask,
} from "./grouping";

const NOW = new Date(2026, 11, 11, 15, 0, 0); // local Dec 11 2026, 15:00

function task(partial: Partial<TeamworkTask> & { id: number }): TeamworkTask {
  return {
    name: `Task ${partial.id}`,
    dueDate: null,
    status: null,
    completedAt: null,
    completedOn: null,
    assigneeUserIds: [],
    parentTaskId: null,
    ...partial,
  };
}

describe("bucketOf (local-date Late/Today/Later)", () => {
  it("past due date is late", () => {
    expect(bucketOf(task({ id: 1, dueDate: "2026-12-10" }), NOW)).toBe("late");
  });

  it("due today is today (date-only)", () => {
    expect(bucketOf(task({ id: 1, dueDate: "2026-12-11" }), NOW)).toBe("today");
  });

  it("due today is today (local datetime)", () => {
    expect(bucketOf(task({ id: 1, dueDate: "2026-12-11T09:00:00" }), NOW)).toBe(
      "today",
    );
  });

  it("future due date is later", () => {
    expect(bucketOf(task({ id: 1, dueDate: "2026-12-12" }), NOW)).toBe("later");
  });

  it("no due date is later", () => {
    expect(bucketOf(task({ id: 1, dueDate: null }), NOW)).toBe("later");
  });

  it("unparseable due date is later, never throws", () => {
    expect(bucketOf(task({ id: 1, dueDate: "garbage" }), NOW)).toBe("later");
  });
});

describe("isPending", () => {
  it("completedAt set is not pending", () => {
    expect(
      isPending(task({ id: 1, completedAt: "2026-12-10T10:00:00Z" })),
    ).toBe(false);
  });

  it("completedOn set is not pending", () => {
    expect(isPending(task({ id: 1, completedOn: "2026-12-10" }))).toBe(false);
  });

  it("status containing complet is not pending", () => {
    expect(isPending(task({ id: 1, status: "completed" }))).toBe(false);
  });

  it("ordinary pending task passes", () => {
    expect(isPending(task({ id: 1, status: "active" }))).toBe(true);
  });

  it("subtask assigned to me is kept", () => {
    expect(isPending(task({ id: 2, parentTaskId: 99 }))).toBe(true);
  });
});

describe("selectForCard (strict order, cap 12)", () => {
  it("orders late (oldest first, id tie-break) then today then later, no-date last", () => {
    const items = selectForCard(
      [
        task({ id: 5, dueDate: "2026-12-20" }),
        task({ id: 2, dueDate: "2026-12-10" }),
        task({ id: 1, dueDate: "2026-12-10" }),
        task({ id: 3, dueDate: "2026-12-09" }),
        task({ id: 4, dueDate: "2026-12-11" }),
        task({ id: 6, dueDate: null }),
      ],
      NOW,
    );
    expect(items.map((i) => i.task.id)).toEqual([3, 1, 2, 4, 5, 6]);
    expect(items.map((i) => i.bucket)).toEqual([
      "late",
      "late",
      "late",
      "today",
      "later",
      "later",
    ]);
  });

  it("drops completed tasks", () => {
    const items = selectForCard(
      [
        task({ id: 1, dueDate: "2026-12-01", completedAt: "2026-12-02" }),
        task({ id: 2, dueDate: "2026-12-11" }),
      ],
      NOW,
    );
    expect(items.map((i) => i.task.id)).toEqual([2]);
  });

  it("caps at 12 strict-order: 15 late fills the card, today/later hidden", () => {
    const many: TeamworkTask[] = [];
    for (let i = 1; i <= 15; i++)
      many.push(task({ id: i, dueDate: "2026-12-01" }));
    for (let i = 16; i <= 19; i++)
      many.push(task({ id: i, dueDate: "2026-12-11" }));
    for (let i = 20; i <= 25; i++)
      many.push(task({ id: i, dueDate: "2026-12-25" }));
    const items = selectForCard(many, NOW);
    expect(items).toHaveLength(12);
    expect(items.every((i) => i.bucket === "late")).toBe(true);
    expect(items.map((i) => i.task.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  it("respects explicit limit", () => {
    const items = selectForCard(
      [
        task({ id: 1, dueDate: "2026-12-11" }),
        task({ id: 2, dueDate: "2026-12-11" }),
      ],
      NOW,
      1,
    );
    expect(items).toHaveLength(1);
  });
});

describe("visibleCardItems (error masks stale warm-cache items)", () => {
  const some = [task({ id: 1, dueDate: "2026-12-01" })];

  it("returns items when there is no error", () => {
    expect(visibleCardItems(some, NOW, false).map((i) => i.task.id)).toEqual([
      1,
    ]);
  });

  it("returns [] on error even with cached tasks (no frozen fake-healthy card)", () => {
    expect(visibleCardItems(some, NOW, true)).toEqual([]);
  });
});
