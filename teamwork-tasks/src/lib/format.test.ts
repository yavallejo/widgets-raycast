import { describe, expect, it } from "vitest";

import {
  dueAccessoryLabel,
  isValidSite,
  normalizeSite,
  peopleLabel,
} from "./format";
import type { BucketKind } from "./grouping";

const NOW = new Date(2026, 11, 11, 15, 0, 0);

describe("normalizeSite", () => {
  it("bare subdomain passes through", () => {
    expect(normalizeSite("yourcompany")).toBe("yourcompany");
  });

  it("full URL with trailing slash becomes subdomain", () => {
    expect(normalizeSite("https://YourCompany.Teamwork.com/")).toBe(
      "yourcompany",
    );
  });

  it("URL with path becomes subdomain", () => {
    expect(normalizeSite("https://foo.teamwork.com/projects")).toBe("foo");
  });

  it("trims whitespace", () => {
    expect(normalizeSite("  foo  ")).toBe("foo");
  });

  it("empty stays empty", () => {
    expect(normalizeSite("")).toBe("");
    expect(normalizeSite("https://")).toBe("");
  });
});

describe("peopleLabel", () => {
  it("no people is empty", () => {
    expect(peopleLabel([])).toBe("");
    expect(peopleLabel(undefined)).toBe("");
  });

  it("one person is the full name", () => {
    expect(peopleLabel([{ firstName: "Ana", lastName: "Ruiz" }])).toBe(
      "Ana Ruiz",
    );
  });

  it("three people collapse to first + count", () => {
    expect(
      peopleLabel([
        { firstName: "Ana", lastName: "Ruiz" },
        { firstName: "Bob", lastName: "Lee" },
        { firstName: "Cid", lastName: "Ray" },
      ]),
    ).toBe("Ana Ruiz +2");
  });

  it("missing last name still labels", () => {
    expect(peopleLabel([{ firstName: "Ana", lastName: "" }])).toBe("Ana");
  });
});

describe("dueAccessoryLabel", () => {
  const label = (dueDate: string | null, bucket: BucketKind) =>
    dueAccessoryLabel(dueDate, bucket, NOW);

  it("today bucket labels Today", () => {
    expect(label("2026-12-11", "today")).toBe("Today");
  });

  it("null due date labels No date", () => {
    expect(label(null, "later")).toBe("No date");
  });

  it("dated later uses short month/day", () => {
    expect(label("2026-12-25", "later")).toBe("Dec 25");
  });

  it("late uses short month/day", () => {
    expect(label("2026-12-09", "late")).toBe("Dec 9");
  });
});

describe("isValidSite (bare subdomain only)", () => {
  it("accepts a bare subdomain", () => {
    expect(isValidSite("frontporchsolutions")).toBe(true);
    expect(isValidSite("foo")).toBe(true);
    expect(isValidSite("my-company1")).toBe(true);
  });

  it("rejects the Desk host a user might paste", () => {
    expect(
      isValidSite(
        normalizeSite("https://desk.frontporchsolutions.com/app/home"),
      ),
    ).toBe(false);
  });

  it("rejects empty and dotted hosts", () => {
    expect(isValidSite("")).toBe(false);
    expect(isValidSite("foo.teamwork.com")).toBe(false);
  });
});
