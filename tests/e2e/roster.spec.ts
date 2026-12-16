import { expect, test } from "@playwright/test";
import { joinAs, newDevice, openReady, startedTournament } from "./helpers";

test("the host adds a late player: preview, shuffle again, confirm", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);
  await admin.getByRole("link", { name: "Edit players" }).click();
  await admin.getByRole("link", { name: "+ Add player" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Add a player" })).toBeVisible();

  await admin.getByLabel("New player's name").fill("Joko");
  await admin.getByRole("button", { name: "Preview change" }).click();
  const preview = admin.getByRole("status").filter({ hasText: "joins from" });
  await expect(preview).toContainText("Joko joins from round 1.");
  await expect(preview).toContainText("Rounds left: 7 →");

  await admin.getByRole("button", { name: "Shuffle again" }).click();
  await expect(preview).toContainText("Joko joins from round 1.");
  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin\/players$/);
  await expect(admin.getByRole("link", { name: /Joko/ })).toContainText("Late");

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
  await openReady(admin, `/t/${created.slug}/admin/players`);

  await admin.getByRole("link", { name: "Andi" }).click();
  await admin.getByRole("radio", { name: /Leaves the event/ }).click();
  await admin.getByRole("radio", { name: /Nobody/ }).click();
  await admin.getByRole("button", { name: "Preview change" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "leaves from" })).toContainText(
    "Andi leaves from round 1.",
  );
  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin\/players$/);
  await expect(admin.getByRole("listitem").filter({ hasText: "Andi" })).toContainText("Left");
  await expect(admin.getByRole("link", { name: /Andi/ })).toHaveCount(0);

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
  await admin.waitForURL(/\/admin\/players\?round=1$/);
  await expect(
    admin.getByRole("heading", { level: 1, name: "Who can't play in round 1?" }),
  ).toBeVisible();
  await expect(admin.getByRole("link", { name: "+ Add player" })).toHaveCount(0);
  const players = admin.getByRole("main").getByRole("listitem");
  await expect(players).toHaveCount(8);

  await players.first().getByRole("link").click();
  await admin.waitForURL(/\/admin\/players\/[^/?]+\?round=1$/);
  await expect(admin.getByRole("radio", { name: /Misses one round/ })).toBeChecked();
  await expect(admin.getByRole("radio", { name: "1", exact: true })).toBeChecked();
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

test("old Replace / Add / Remove links open Edit players", async ({ browser, baseURL }) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin/replace?round=1`);
  await expect(admin).toHaveURL(/\/admin\/players\?round=1$/);
  await openReady(admin, `/t/${created.slug}/admin/add`);
  await expect(admin).toHaveURL(/\/admin\/players\/new$/);
  await openReady(admin, `/t/${created.slug}/admin/remove`);
  await expect(admin).toHaveURL(/\/admin\/players$/);
});

test("Leaves the event → Nobody waits until their match in a running round is settled", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);

  // Score court 1 so round 1 is in play; someone on court 2 still has a match to play there.
  await admin.getByRole("button", { name: "Score", exact: true }).first().click();
  const sheet = admin.getByRole("dialog", { name: "Set result (host)" });
  await sheet.getByRole("spinbutton").first().fill("10");
  await sheet.getByRole("spinbutton").last().fill("6");
  await sheet.getByRole("button", { name: "Submit" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(admin.getByText("Final · 10–6")).toBeVisible();
  const waiting = admin.getByRole("listitem").filter({ hasText: "Not started" }).first();
  const name = ((await waiting.textContent()) ?? "").split(" / ")[0]!.trim();

  // Navigate in-app: a page.goto can collide with the refresh that follows the new score.
  await admin.getByRole("link", { name: "Edit players" }).click();
  await admin.waitForURL(/\/admin\/players$/);
  await admin.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  await admin.getByRole("radio", { name: /Leaves the event/ }).click();
  await expect(admin.getByRole("radio", { name: /Nobody/ })).toBeDisabled();
  await expect(
    admin.getByText("Nobody: score or replace their round 1 match first."),
  ).toBeVisible();
});
