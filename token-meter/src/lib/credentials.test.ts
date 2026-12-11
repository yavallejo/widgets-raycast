import { describe, expect, it } from "vitest";

import { keychainServiceFor, parseClaudeCredentials } from "./credentials";

describe("keychainServiceFor", () => {
  it("suffix = first 8 hex of sha256(absolute path) — real yan vector", () => {
    expect(keychainServiceFor("/Users/yanvallejo/.claude-yan")).toBe(
      "Claude Code-credentials-be49f358",
    );
  });
  it("real fps vector", () => {
    expect(keychainServiceFor("/Users/yanvallejo/.claude-fps")).toBe(
      "Claude Code-credentials-92259805",
    );
  });
});

describe("parseClaudeCredentials", () => {
  const fixture = JSON.stringify({
    claudeAiOauth: {
      accessToken: "tok-123",
      refreshToken: "rtok-999",
      expiresAt: 1797000000000,
    },
  });
  it("extracts accessToken from claudeAiOauth", () => {
    expect(parseClaudeCredentials(fixture).accessToken).toBe("tok-123");
  });
  it("reports expiry in ms when present", () => {
    expect(parseClaudeCredentials(fixture).expiresAtMs).toBe(1797000000000);
  });
  it("supports the flat {accessToken} shape", () => {
    expect(
      parseClaudeCredentials(JSON.stringify({ accessToken: "t2" })).accessToken,
    ).toBe("t2");
  });
  it("scrubbed errors never contain the raw JSON", () => {
    const secret = JSON.stringify({
      claudeAiOauth: { accessToken: "SUPERTOKEN" },
    });
    const bad = JSON.stringify({ claudeAiOauth: { nope: 1 } });
    expect(() => parseClaudeCredentials(bad)).toThrow(/Keychain/);
    try {
      parseClaudeCredentials(bad);
    } catch (e) {
      expect(String(e)).not.toContain(secret);
    }
    let message = "";
    try {
      parseClaudeCredentials("not-json " + secret);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("Keychain");
    expect(message).not.toContain("SUPERTOKEN");
  });
});
