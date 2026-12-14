/** Signed session cookie: base64url(payload).HMAC-SHA256. WebCrypto only, so the proxy can use it. */
import type { Role } from "@/shared/domain";

export const COOKIE_NAME = "lde_session";
export const MAX_AGE_SEC = 24 * 60 * 60;

export type CookiePayload = { userId: string; role: Role; exp: number };

const encoder = new TextEncoder();

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return "lde-local-development-only";
}

const toBase64Url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const fromBase64Url = (text: string) => new Uint8Array(Buffer.from(text, "base64url"));

const key = () =>
  crypto.subtle.importKey("raw", encoder.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);

/** Keyed hash for ids that must not reveal what they name. */
export async function opaqueId(value: string): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await key(), encoder.encode(`id:${value}`));
  return toBase64Url(new Uint8Array(signature)).slice(0, 22);
}

export async function signSession(userId: string, role: Role, now = Date.now()): Promise<string> {
  const payload: CookiePayload = { userId, role, exp: Math.floor(now / 1000) + MAX_AGE_SEC };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await key(), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySession(cookie: string | undefined, now = Date.now()): Promise<CookiePayload | null> {
  const [body, signature, extra] = (cookie ?? "").split(".");
  if (!body || !signature || extra !== undefined) return null;
  const ok = await crypto.subtle.verify("HMAC", await key(), fromBase64Url(signature), encoder.encode(body));
  if (!ok) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as CookiePayload;
    return payload.exp * 1000 > now ? payload : null;
  } catch {
    return null;
  }
}
