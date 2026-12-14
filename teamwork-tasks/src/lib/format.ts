import { parseDueDate, type BucketKind } from "./grouping";

/**
 * Accepts "foo", "https://foo.teamwork.com/", "foo.teamwork.com/path",
 * or a full custom-domain URL -> bare subdomain or full hostname.
 */
export function normalizeSite(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .split(":")[0]
    .replace(/\.teamwork\.com$/, "");
}

/**
 * A usable site is a bare subdomain OR a full hostname. Installations
 * served from a custom domain (e.g. desk.frontporchsolutions.com, which
 * serves the Teamwork.com app) have no usable bare subdomain, so a
 * dotted host that survived normalization must be accepted as-is —
 * rejecting it would point the API at some other tenant.
 */
export function isValidSite(site: string): boolean {
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(
    site,
  );
}

/** Bare subdomain -> "{sub}.teamwork.com"; dotted host used as-is. */
export function apiHost(site: string): string {
  return site.includes(".") ? site : `${site}.teamwork.com`;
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
