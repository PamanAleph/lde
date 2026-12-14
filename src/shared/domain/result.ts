import type { ActionResult } from "./index";

type Code = "forbidden" | "not_found" | "invalid" | "conflict";

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

export const fail = (code: Code, message: string, fields?: Record<string, string>): ActionResult<never> => ({
  ok: false,
  error: { code, message, ...(fields ? { fields } : {}) },
});

export const forbidden = () => fail("forbidden", "Kamu tidak punya akses untuk tindakan ini");
export const notFound = () => fail("not_found", "Data tidak ditemukan");

/** Zod issues to the ActionResult shape, keyed by dotted path. */
export function invalid(error: { issues: { path: PropertyKey[]; message: string }[] }): ActionResult<never> {
  const fields = Object.fromEntries(error.issues.map((i) => [i.path.map(String).join("."), i.message]));
  return fail("invalid", error.issues[0]?.message ?? "Masukan tidak valid", fields);
}
