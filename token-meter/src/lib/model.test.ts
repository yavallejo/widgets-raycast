import { describe, expect, it } from "vitest";

import { expandTilde, formatReset, formatTokens, pctLeft, severityFor } from "./model";

describe("formatTokens", () => {
  it("compacta millones con un decimal", () => {
    expect(formatTokens(12_400_000)).toBe("12.4M");
  });
  it("compacta miles con un decimal", () => {
    expect(formatTokens(984_000)).toBe("984K");
  });
  it("sin sufijo por debajo de mil", () => {
    expect(formatTokens(420)).toBe("420");
  });
  it("elimina decimales .0", () => {
    expect(formatTokens(12_000_000)).toBe("12M");
  });
});

describe("severityFor", () => {
  it("rojo al 95% usado", () => {
    expect(severityFor(95)).toBe("red");
  });
  it("naranja al 72% usado", () => {
    expect(severityFor(72)).toBe("orange");
  });
  it("verde al 39% usado", () => {
    expect(severityFor(39)).toBe("green");
  });
});

describe("pctLeft", () => {
  it("invierte la utilización", () => {
    expect(pctLeft(39)).toBe(61);
  });
  it("no pasa de 0 ni 100", () => {
    expect(pctLeft(130)).toBe(0);
    expect(pctLeft(-5)).toBe(100);
  });
});

describe("formatReset", () => {
  it("hora local 12h con minuto", () => {
    expect(formatReset("2026-12-12T01:00:00Z", new Date("2026-12-11T00:00:00Z"), "UTC")).toContain("1:00");
  });
  it("null cuando no hay reset", () => {
    expect(formatReset(null, new Date("2026-12-11T00:00:00Z"), "UTC")).toBeNull();
  });
});

describe("expandTilde", () => {
  it("expande ~ con home", () => {
    expect(expandTilde("~/.claude-yan", "/Users/yan")).toBe("/Users/yan/.claude-yan");
  });
  it("deja rutas absolutas intactas", () => {
    expect(expandTilde("/tmp/x", "/Users/yan")).toBe("/tmp/x");
  });
});
