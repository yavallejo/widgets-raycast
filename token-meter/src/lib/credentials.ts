import { createHash } from "node:crypto";
import { execFile } from "node:child_process";

export class KeychainAccessError extends Error {
  constructor() {
    super("Keychain access denied or missing — Open claude once to renew");
    this.name = "KeychainAccessError";
  }
}

export interface ClaudeCredentials {
  accessToken: string;
  expiresAtMs?: number;
}

/** Keychain service for a CLAUDE_CONFIG_DIR: sha256(absPath)[0:8], verified against real vectors. */
export function keychainServiceFor(configDirAbs: string): string {
  const hex = createHash("sha256")
    .update(configDirAbs)
    .digest("hex")
    .slice(0, 8);
  return `Claude Code-credentials-${hex}`;
}

/** Extract accessToken from a Claude Code Keychain JSON payload; errors never echo the input (tokens). */
export function parseClaudeCredentials(json: string): ClaudeCredentials {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("Keychain entry is not valid JSON");
  }
  const obj = (data ?? {}) as Record<string, unknown>;
  const oauth = (obj.claudeAiOauth ?? obj) as Record<string, unknown>;
  const token = typeof oauth.accessToken === "string" ? oauth.accessToken : "";
  if (!token) throw new Error("Keychain entry has no accessToken");
  const expires =
    typeof oauth.expiresAt === "number" ? oauth.expiresAt : undefined;
  return { accessToken: token, expiresAtMs: expires };
}

export interface CredentialExecDeps {
  execFile: (cmd: string, args: string[]) => Promise<string>;
}

const defaultDeps: CredentialExecDeps = {
  execFile: (cmd, args) =>
    new Promise((resolve, reject) => {
      // hard timeout: an unapproved Keychain ACL can block on a GUI prompt;
      // a background run must degrade to stale, never hang toward 30s
      execFile(
        cmd,
        args,
        { maxBuffer: 1 << 20, timeout: 8000 },
        (err, stdout) => (err ? reject(err) : resolve(stdout)),
      );
    }),
};

/** Read the Claude OAuth access token for a config dir from the macOS Keychain. */
export async function readClaudeToken(
  configDirAbs: string,
  deps: CredentialExecDeps = defaultDeps,
): Promise<string> {
  const service = keychainServiceFor(configDirAbs);
  try {
    const raw = await deps.execFile("security", [
      "find-generic-password",
      "-s",
      service,
      "-w",
    ]);
    return parseClaudeCredentials(raw).accessToken;
  } catch (e) {
    if (e instanceof KeychainAccessError) throw e;
    // security CLI prints only "item not found"-style text here, but be safe: never forward it.
    throw new KeychainAccessError();
  }
}
