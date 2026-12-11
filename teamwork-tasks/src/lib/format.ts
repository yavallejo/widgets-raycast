import { parseDueDate, type BucketKind } from "./grouping";

/** Accepts "foo", "https://foo.teamwork.com/", "foo.teamwork.com/path" -> "foo". */
export function normalizeSite(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/\.teamwork\.com$/, "");
}

/**
 * A usable site is a bare subdomain. Anything still containing a dot
 * after normalization (e.g. the Desk host `desk.frontporchsolutions.com`)
 * would produce a nonsense API host — reject it up front instead.
 */
export function isValidSite(site: string): boolean {
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(site);
}

export interface PersonName {
  firstName: string;
  lastName: string;
}

function fullName(p: PersonName): string {
  return `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim();
}

/** 0 -> "", 1 -> "Ana Ruiz", >=2 -> "Ana Ruiz +2" (first in assignee order). */
export function peopleLabel(users: PersonName[] | undefined): string {
  if (!users || users.length === 0) return "";
  const named = users.map(fullName).filter(Boolean);
  if (named.length === 0) return "";
  if (users.length === 1) return named[0];
  return `${named[0]} +${users.length - 1}`;
}

/** Short accessory at line end: "Today" / "No date" / "Dec 25". */
export function dueAccessoryLabel(
  dueDate: string | null,
  bucket: BucketKind,
  now: Date,
): string {
  void now; // bucket already encodes the today comparison
  if (bucket === "today") return "Today";
  const due = parseDueDate(dueDate);
  if (!due) return "No date";
  return due.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
