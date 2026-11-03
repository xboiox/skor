import { expect, test } from "@playwright/test";
import { joinAs, newDevice, openReady, startedTournament } from "./helpers";

test("the host adds a late player: preview, shuffle again, confirm", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);
  await admin.getByRole("link", { name: "Add player" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Add a player" })).toBeVisible();

  await admin.getByLabel("New player's name").fill("Joko");
  await admin.getByRole("button", { name: "Preview change" }).click();
  const preview = admin.getByRole("status").filter({ hasText: "joins from" });
  await expect(preview).toContainText("Joko joins from round 1.");
  await expect(preview).toContainText("Rounds left: 7 →");

  await admin.getByRole("button", { name: "Shuffle again" }).click();
  await expect(preview).toContainText("Joko joins from round 1.");
  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin$/);
  await expect(admin.getByText(/Joko/).first()).toBeVisible();

  const player = await (await newDevice(browser)).newPage();
  await openReady(player, created.links.player);
  await expect(player.getByRole("button", { name: "I am Joko" })).toBeVisible();
});

test("the host removes a player, who keeps a Left label on the leaderboard", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin/remove`);

  await admin.getByRole("button", { name: "Andi", exact: true }).click();
  await admin.getByRole("button", { name: "Preview change" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "leaves from" })).toContainText(
    "Andi leaves from round 1.",
  );
  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin$/);

  await openReady(admin, created.links.public);
  await expect(admin.getByText("Left").first()).toBeVisible();
});

test("each running round links to Change player, and results use Score", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);
  await expect(admin.getByRole("button", { name: "Score", exact: true }).first()).toBeVisible();
  await expect(admin.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);

  await admin.getByRole("link", { name: "Change player" }).first().click();
  await admin.waitForURL(/\/admin\/replace\?round=1$/);
  await expect(admin.getByRole("heading", { level: 1, name: "Replace a player" })).toBeVisible();
  const choice = admin.locator("section", {
    has: admin.getByRole("heading", { name: "1. Who can't play in round 1?" }),
  });
  await expect(choice.getByRole("button")).toHaveCount(8);
});

test("players see 'Schedule updated' when the host reshuffles", async ({ browser, baseURL }) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const player = await joinAs(browser, created, "Budi");
  await expect(player.getByText("Live", { exact: true })).toBeVisible();

  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin/shuffle`);
  await admin.getByRole("button", { name: "Shuffle", exact: true }).click();
  await expect(admin.getByRole("list", { name: "Upcoming rounds" })).toBeVisible();
  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin$/);

  await expect(player.getByText("Schedule updated")).toBeVisible();
});
