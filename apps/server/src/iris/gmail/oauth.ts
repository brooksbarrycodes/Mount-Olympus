import fs from "node:fs";
import path from "node:path";
import { config } from "../../config.ts";
import { TOKEN_FILE } from "./client.ts";

/**
 * One-time OAuth consent flow (admin): GET /iris/gmail/connect returns the
 * consent URL; Google redirects to /iris/gmail/callback which stores the
 * refresh token in secrets/iris-gmail-token.json (gitignored).
 */

const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"];

export function redirectUri(): string {
  return `http://localhost:${config.port}/iris/gmail/callback`;
}

export function consentUrl(): string {
  const q = new URLSearchParams({
    client_id: config.iris.gmail.clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function exchangeCode(code: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.iris.gmail.clientId,
      client_secret: config.iris.gmail.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri(),
    }),
  });
  if (!res.ok) return { ok: false, error: `token exchange -> ${res.status}: ${await res.text()}` };
  const data = (await res.json()) as { refresh_token?: string };
  if (!data.refresh_token) return { ok: false, error: "no refresh_token in response (re-run with prompt=consent)" };
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, JSON.stringify({ refresh_token: data.refresh_token }, null, 2));
  return { ok: true };
}
