import { expect, type Page } from "@playwright/test";

export type SentEvent = { type: string; seq: number; sessionId: string };

export async function signIn(page: Page, role: "Siswa" | "Mentor" | "Penyusun soal" | "Manajemen") {
  await page.goto("/demo");
  await page.getByRole("button", { name: `Masuk sebagai ${role}` }).click();
  await expect(page).not.toHaveURL(/\/demo/);
}

/** Collects every event posted by the tracker. */
export function recordEvents(page: Page) {
  const events: SentEvent[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/events") && request.method() === "POST") {
      events.push(...(request.postDataJSON() as { events: SentEvent[] }).events);
    }
  });
  return events;
}

export async function answerCurrent(page: Page) {
  const saved = page.getByTestId("saved");
  const before = await saved.textContent();
  await page.getByRole("radiogroup", { name: "Pilihan jawaban" }).getByRole("radio").first().click();
  await page.getByRole("button", { name: "Kirim jawaban" }).click();
  await expect(saved).not.toHaveText(before ?? "");
}

/** Arc ConfirmMorph ignores a press that lands while the question is still morphing in. */
export async function confirm(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true });
  await expect(button).toBeVisible();
  await page.waitForTimeout(700);
  await button.click();
}
