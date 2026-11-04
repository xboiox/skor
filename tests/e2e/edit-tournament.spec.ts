import { expect, test, type Page } from "@playwright/test";
import { openReady, startedTournament } from "./helpers";

/** Scores every round in turn: only the round in play is open, so its Score is the first visible. */
async function scoreRounds(admin: Page, count: number) {
  for (let round = 1; round <= count; round += 1) {
    // Wait for the refresh after the previous result, or Score opens a stale match version.
    await expect(admin.getByText(`Round ${round} · now`)).toBeVisible();
    await admin.getByRole("button", { name: "Score", exact: true }).first().click();
    const sheet = admin.getByRole("dialog", { name: "Set result (host)" });
    await sheet.getByRole("spinbutton").first().fill("10");
    await sheet.getByRole("spinbutton").last().fill("6");
    await sheet.getByRole("button", { name: "Submit" }).click();
    await expect(sheet).toHaveCount(0);
  }
}

test("the host renames the tournament and plays on one court", async ({ browser, baseURL }) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);
  await admin.getByRole("link", { name: "Edit tournament" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Edit tournament" })).toBeVisible();

  await admin.getByLabel("Tournament name").fill("Sunday Americano");
  await admin.getByRole("button", { name: "Fewer courts" }).click();
  await admin.getByRole("button", { name: "Preview change" }).click();
  const preview = admin.getByRole("status").filter({ hasText: "1 court from round" });
  await expect(preview).toContainText("1 court from round 1.");
  await expect(preview.getByText("Court 2")).toHaveCount(0);

  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin$/);
  await expect(admin.getByRole("heading", { level: 1, name: "Sunday Americano" })).toBeVisible();
});

test("Repeat waits below the last round until every round is done", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!, {
    courts: 1,
    players: ["Andi", "Budi", "Citra", "Dewi"],
  });
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);
  await expect(admin.getByRole("button", { name: "Repeat (home/away)" })).toHaveCount(0);

  await scoreRounds(admin, 3);
  await expect(admin.getByText("All 3 rounds are done.")).toBeVisible();
  await admin.getByRole("button", { name: "Repeat (home/away)" }).click();
  await admin.getByRole("button", { name: "Yes" }).click();
  await expect(admin.getByText("Round 4 · now")).toBeVisible();
});
