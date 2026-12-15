import { expect, test } from "@playwright/test";
import { answerCurrent, confirm, recordEvents, signIn } from "./helpers";

// Needs a seeded database (`pnpm seed` with the same LDE_DB as the dev server).
test.describe.configure({ mode: "serial" });

const EVENT_TYPES = [
  "session_start",
  "session_end",
  "question_shown",
  "option_selected",
  "answer_submitted",
  "focus_lost",
  "focus_regained",
  "help_opened",
  "question_skipped",
  "question_revisited",
];

test("author sees the question bank and the exam", async ({ page }) => {
  await signIn(page, "Penyusun soal");
  await expect(page.getByRole("heading", { name: "Bank soal" })).toBeVisible();
  await page.getByRole("link", { name: "Paket ujian" }).click();
  await expect(page.getByRole("heading", { name: "Susunan soal" })).toBeVisible();
});

test("student session emits all ten event types and ends with feedback", async ({ page }) => {
  const events = recordEvents(page);
  await signIn(page, "Siswa");
  await page.getByRole("button", { name: /^(Ulangi|Mulai) / }).first().click();
  await expect(page).toHaveURL(/\/student\/session\//);
  await expect(page.getByTestId("event-log")).toContainText("question_shown");

  await answerCurrent(page);
  await page.getByRole("button", { name: "Soal berikutnya" }).click();
  await page.getByRole("button", { name: "Buka petunjuk" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByRole("button", { name: "Lewati" }).click();
  await page.getByRole("button", { name: "Kembali ke soal 2" }).click();
  await answerCurrent(page);

  await page.getByRole("button", { name: "Selesai", exact: true }).click();
  await confirm(page, "Akhiri");
  await expect(page).toHaveURL(/\/student\/sessions\//);
  await expect(page.getByTestId("feedback")).toBeVisible();

  expect([...new Set(events.map((e) => e.type))].sort()).toEqual([...EVENT_TYPES].sort());
  const seqs = [...new Set(events.map((e) => e.seq))];
  expect(seqs).toEqual(seqs.map((_, i) => i + 1));
});

for (const beacon of ["delivered", "failed"]) {
  test(`reload continues the session and keeps answers from both sides (beacon ${beacon})`, async ({ page }) => {
    if (beacon === "failed") await page.addInitScript(() => void (navigator.sendBeacon = () => false));
    await signIn(page, "Siswa");
    await page.getByRole("button", { name: /^(Ulangi|Mulai) / }).first().click();
    await expect(page).toHaveURL(/\/student\/session\//);
    const id = page.url().split("/").pop();
    await answerCurrent(page);
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/student/session/${id}`));
    await expect(page.getByText("Soal 2 dari")).toBeVisible();
    await expect(page.getByRole("button", { name: "Kirim jawaban" })).toBeDisabled();
    await expect(page.getByTestId("event-log")).toContainText("focus_regained");
    await page.getByRole("button", { name: "Lewati" }).click();
    await expect(page.getByText("Soal 3 dari")).toBeVisible();
    await answerCurrent(page);
    await page.getByRole("button", { name: "Selesai", exact: true }).click();
    await confirm(page, "Akhiri");
    await expect(page).toHaveURL(new RegExp(`/student/sessions/${id}`));
    await expect(page.getByTestId("feedback")).toBeVisible();
    await expect(page.getByTestId("end-reason")).toHaveCount(0);
    await expect(page.getByRole("img", { name: /^(benar|salah)$/ })).toHaveCount(2);
  });
}

test("feedback says when the session was left before finishing", async ({ page }) => {
  await signIn(page, "Siswa");
  await page.getByRole("button", { name: /^(Ulangi|Mulai) / }).first().click();
  await expect(page).toHaveURL(/\/student\/session\//);
  const id = page.url().split("/").pop();
  await answerCurrent(page);
  await page.getByRole("button", { name: "Keluar sesi" }).click();
  await expect(page).toHaveURL(/\/student$/);
  await page.goto(`/student/sessions/${id}`);
  await expect(page.getByTestId("end-reason")).toContainText("Sesi ditinggalkan sebelum selesai");
});

test("mentor decides on a signal and can undo it", async ({ page }) => {
  await signIn(page, "Mentor");
  const card = page.getByTestId("signal-card").first();
  await expect(card).toContainText("Cara cek");
  await card.getByRole("button", { name: "Setuju", exact: true }).click();
  const decided = page.getByTestId("signal-card").filter({ hasText: "Kamu setuju" }).first();
  await expect(decided).toBeVisible();
  await decided.getByRole("button", { name: "Batalkan" }).click();
  await expect(page.getByTestId("signal-card").filter({ hasText: "Kamu setuju" })).toHaveCount(0);
  await page.getByRole("link", { name: "Kenapa?" }).first().click();
  await expect(page.getByRole("heading", { name: "Kenapa?" })).toBeVisible();
});

test("family summary is approved and read on a phone", async ({ page, browser }) => {
  await signIn(page, "Mentor");
  await page.goto("/mentor/family/stu_raka");
  const draft = page.getByLabel("Draf ringkasan", { exact: true });
  const original = await draft.inputValue();
  await draft.fill(`${original} peringkat`);
  await expect(page.getByRole("button", { name: "Setujui dan buat tautan" })).toBeDisabled();
  await draft.fill(original);
  await page.getByRole("button", { name: "Setujui dan buat tautan" }).click();
  const url = await page.getByTestId("family-link").getAttribute("href");

  const family = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await family.newPage();
  await phone.goto(url!);
  await expect(phone.getByRole("heading", { level: 1 })).toContainText("Kabar belajar");
  await phone.getByRole("button", { name: "Tandai sudah dibaca" }).click();
  await expect(phone.getByText("sudah ditandai dibaca")).toBeVisible();
  await family.close();
});

test("admin previews a threshold change and recomputes", async ({ page }) => {
  await signIn(page, "Manajemen");
  await page.goto("/admin/rules");
  await page.getByRole("slider", { name: "D4 ulangan tag minimum" }).press("ArrowRight");
  await expect(page.getByTestId("preview-status")).toHaveText("Pratinjau terbaru");
  await page.getByLabel("Catatan perubahan").fill("uji ambang D4");
  await page.getByRole("button", { name: "Simpan versi baru" }).click();
  await expect(page.getByText(/tersimpan\. Tekan Hitung ulang/)).toBeVisible();
  await page.getByRole("button", { name: "Hitung ulang" }).last().click();
  await confirm(page, "Ya, hitung");
  await expect(page.getByText(/dihitung ulang dari log event/)).toBeVisible();
});

test("guest starts the demo exam on a phone", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/try");
  await page.getByRole("button", { name: "Mulai mengerjakan" }).click();
  await expect(page).toHaveURL(/\/student\/session\//);
  await answerCurrent(page);
  await context.close();
});
