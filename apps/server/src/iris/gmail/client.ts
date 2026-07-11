import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../../config.ts";

/**
 * Minimal Gmail REST client (no googleapis dep). Auth = OAuth2 refresh token.
 * Refresh token comes from IRIS_GMAIL_REFRESH_TOKEN or the token file written
 * by the /iris/gmail/callback consent flow (secrets/, gitignored).
 */

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const TOKEN_FILE = path.join(serverRoot, "secrets", "iris-gmail-token.json");

export function storedRefreshToken(): string {
  if (config.iris.gmail.refreshToken) return config.iris.gmail.refreshToken;
  try {
    const data = JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8")) as { refresh_token?: string };
    return data.refresh_token ?? "";
  } catch {
    return "";
  }
}

export function gmailReady(): boolean {
  const g = config.iris.gmail;
  return g.clientId.length > 0 && g.clientSecret.length > 0 && storedRefreshToken().length > 0;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) return cachedToken.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.iris.gmail.clientId,
      client_secret: config.iris.gmail.clientSecret,
      refresh_token: storedRefreshToken(),
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Gmail token refresh -> ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cachedToken.token;
}

async function gmailFetch<T>(pathname: string, init?: RequestInit): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me${pathname}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
  });
  if (!res.ok) throw new Error(`Gmail ${pathname} -> ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

function base64url(s: string): string {
  return Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface SentMessage {
  id: string;
  threadId: string;
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
}): Promise<SentMessage> {
  const from = config.iris.gmail.address || "me";
  const headers = [
    `From: ${from}`,
    `To: ${opts.to}`,
    `Subject: ${opts.subject}`,
    ...(opts.inReplyTo ? [`In-Reply-To: ${opts.inReplyTo}`, `References: ${opts.inReplyTo}`] : []),
    `Content-Type: text/plain; charset="UTF-8"`,
  ];
  const raw = base64url(`${headers.join("\r\n")}\r\n\r\n${opts.body}`);
  return gmailFetch<SentMessage>("/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw, ...(opts.threadId ? { threadId: opts.threadId } : {}) }),
  });
}

export interface GmailMessageMeta {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  messageIdHeader: string;
  bodyText: string;
  internalDate: string;
}

interface MimePart {
  headers?: Array<{ name: string; value: string }>;
  mimeType?: string;
  body?: { data?: string };
  parts?: MimePart[];
}

interface RawMessage {
  id: string;
  threadId: string;
  internalDate?: string;
  payload?: MimePart;
}

function header(msg: RawMessage, name: string): string {
  return msg.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function decodeBody(payload: MimePart | undefined): string {
  if (!payload) return "";
  if (payload.body?.data && (payload.mimeType ?? "").startsWith("text/plain")) {
    return Buffer.from(payload.body.data, "base64").toString("utf8");
  }
  for (const part of payload.parts ?? []) {
    const text = decodeBody(part);
    if (text) return text;
  }
  if (payload.body?.data) return Buffer.from(payload.body.data, "base64").toString("utf8");
  return "";
}

export async function getMessage(id: string): Promise<GmailMessageMeta> {
  const msg = await gmailFetch<RawMessage>(`/messages/${id}?format=full`);
  return {
    id: msg.id,
    threadId: msg.threadId,
    from: header(msg, "From"),
    to: header(msg, "To"),
    subject: header(msg, "Subject"),
    messageIdHeader: header(msg, "Message-ID"),
    bodyText: decodeBody(msg.payload).slice(0, 20_000),
    internalDate: msg.internalDate
      ? new Date(Number(msg.internalDate)).toISOString()
      : new Date().toISOString(),
  };
}

/** Message ids in a thread (oldest first). */
export async function listThreadMessageIds(threadId: string): Promise<string[]> {
  const t = await gmailFetch<{ messages?: Array<{ id: string }> }>(`/threads/${threadId}?format=minimal`);
  return (t.messages ?? []).map((m) => m.id);
}
