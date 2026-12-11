export interface TeamworkTask {
  id: number;
  name: string;
  dueDate: string | null;
  status: string | null;
  completedAt: string | null;
  completedOn: string | null;
  assigneeUserIds: number[];
  parentTaskId: number | null;
}

export type BucketKind = "late" | "today" | "later";

export interface CardItem {
  task: TeamworkTask;
  bucket: BucketKind;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse a Teamwork dueDate string defensively.
 * Date-only values become *local* midnight (never UTC-shifted);
 * datetimes go through Date parsing (naive = local, Z/offset = instant).
 * Null/empty/unparseable -> null (callers treat as no due date).
 */
export function parseDueDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const m = DATE_ONLY.exec(trimmed);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

function startOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Bucket by local calendar date: past -> late, today -> today, future/none -> later. */
export function bucketOf(task: TeamworkTask, now: Date): BucketKind {
  const due = parseDueDate(task.dueDate);
  if (!due) return "later";
  const dueDay = startOfLocalDay(due);
  const today = startOfLocalDay(now);
  if (dueDay < today) return "late";
  if (dueDay === today) return "today";
  return "later";
}

/** Pending = not completed. Subtasks assigned to me stay pending. */
export function isPending(task: TeamworkTask): boolean {
  if (task.completedAt?.trim()) return false;
  if (task.completedOn?.trim()) return false;
  if (task.status?.toLowerCase().includes("complet")) return false;
  return true;
}

const BUCKET_RANK: Record<BucketKind, number> = { late: 0, today: 1, later: 2 };

/**
 * Strict Late -> Today -> Later flattening, dueDate ascending inside a
 * bucket (no-date tasks at the Later tail), id ascending as tie-break.
 * Completed tasks dropped. First `limit` items win (default 12, the
 * Widget.List cap) — no quotas.
 */
export function selectForCard(
  tasks: TeamworkTask[],
  now: Date,
  limit = 12,
): CardItem[] {
  return tasks
    .filter(isPending)
    .map((task) => {
      const due = parseDueDate(task.dueDate);
      return {
        task,
        bucket: bucketOf(task, now),
        dueTs: due?.getTime() ?? null,
      };
    })
    .sort((a, b) => {
      const rank = BUCKET_RANK[a.bucket] - BUCKET_RANK[b.bucket];
      if (rank !== 0) return rank;
      if (a.dueTs === null && b.dueTs === null) return a.task.id - b.task.id;
      if (a.dueTs === null) return 1;
      if (b.dueTs === null) return -1;
      if (a.dueTs !== b.dueTs) return a.dueTs - b.dueTs;
      return a.task.id - b.task.id;
    })
    .slice(0, limit)
    .map(({ task, bucket }) => ({ task, bucket }));
}

/**
 * Items the card may render. On refresh error the cached tasks are
 * suppressed so the EmptyState (auth/generic) shows instead of a
 * frozen, fake-healthy list.
 */
export function visibleCardItems(
  tasks: TeamworkTask[],
  now: Date,
  hasError: boolean,
  limit = 12,
): CardItem[] {
  if (hasError) return [];
  return selectForCard(tasks, now, limit);
}
