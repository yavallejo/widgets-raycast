import { describe, expect, it } from "vitest";

import {
  apiHost,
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

describe("isValidSite (bare subdomain or full hostname)", () => {
  it("accepts a bare subdomain", () => {
    expect(isValidSite("frontporchsolutions")).toBe(true);
    expect(isValidSite("foo")).toBe(true);
    expect(isValidSite("my-company1")).toBe(true);
  });

  it("accepts a full custom-domain host pasted from the app URL", () => {
    expect(
      isValidSite(
        normalizeSite(
          "https://desk.frontporchsolutions.com/app/tasks/49499477",
        ),
      ),
    ).toBe(true);
  });

  it("rejects empty and malformed hosts", () => {
    expect(isValidSite("")).toBe(false);
    expect(isValidSite(".foo.com")).toBe(false);
    expect(isValidSite("foo.com.")).toBe(false);
    expect(isValidSite("foo..com")).toBe(false);
    expect(isValidSite("-foo.com")).toBe(false);
  });
});

describe("apiHost", () => {
  it("bare subdomain gets the teamwork.com suffix", () => {
    expect(apiHost("foo")).toBe("foo.teamwork.com");
  });

  it("dotted host is used as-is (custom domain)", () => {
    expect(apiHost("desk.frontporchsolutions.com")).toBe(
      "desk.frontporchsolutions.com",
    );
    expect(apiHost("foo.teamwork.com")).toBe("foo.teamwork.com");
  });
});

describe("normalizeSite custom host", () => {
  it("strips port from pasted URL", () => {
    expect(normalizeSite("https://desk.frontporchsolutions.com:443/app")).toBe(
      "desk.frontporchsolutions.com",
    );
  });
});
