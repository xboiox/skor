import { expect, test } from "@playwright/test";
import { newDevice, openReady, startedTournament } from "./helpers";

test("Share opens the public, player and admin pages with their QR", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin`);

  for (const [tile, heading, url] of [
    ["Follow live", "Public link", created.links.public],
    ["Enter scores", "Player link", created.links.player],
    ["Co-hosts", "Admin link", created.links.admin],
  ] as const) {
    await admin.getByRole("link").filter({ hasText: tile }).click();
    await expect(admin.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(admin.getByLabel(`${heading} URL`)).toHaveValue(url);
    await expect(admin.getByRole("img", { name: "QR code" }).first()).toBeVisible();
    await admin.getByRole("link", { name: "Done" }).click();
    await expect(admin.getByRole("heading", { name: "Share" })).toBeVisible();
  }
});

test("a player made co-host gets host controls as themselves, until unticked", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin/share/admin`);
  await admin.getByRole("checkbox", { name: "Budi" }).check();
  const link = admin.getByLabel("Budi's admin link URL");
  await expect(link).toBeVisible();
  const coHostUrl = await link.inputValue();

  const budi = await (await newDevice(browser)).newPage();
  await openReady(budi, coHostUrl);
  await expect(budi.getByRole("heading", { name: "Manage" })).toBeVisible();
  await openReady(budi, `/t/${created.slug}/admin/share/admin`);
  await expect(budi.getByRole("heading", { level: 1, name: "Admin link" })).toBeVisible();
  await expect(budi.getByRole("button", { name: "Reset link" })).toHaveCount(0);
  await openReady(budi, `/t/${created.slug}/play`);
  await expect(budi.getByText("You: Budi")).toBeVisible();

  await admin.getByRole("checkbox", { name: "Budi" }).uncheck();
  await expect(admin.getByLabel("Budi's admin link URL")).toHaveCount(0);
  await openReady(budi, `/t/${created.slug}/admin`);
  await expect(budi.getByRole("heading", { name: "Host only" })).toBeVisible();
  await openReady(budi, `/t/${created.slug}/play`);
  await expect(budi.getByText("You: Budi")).toBeVisible();
});

test("Reset link replaces the admin link and keeps this device signed in", async ({
  browser,
  baseURL,
}) => {
  const { created, host } = await startedTournament(browser, baseURL!);
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin/share/admin`);
  await admin.getByRole("button", { name: "Reset link" }).click();
  await admin.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(admin.getByLabel("Admin link URL")).not.toHaveValue(created.links.admin);

  const stranger = await (await newDevice(browser)).newPage();
  await stranger.goto(created.links.admin);
  await expect(stranger.getByRole("heading", { name: "This link is not valid" })).toBeVisible();

  await openReady(admin, `/t/${created.slug}/admin`);
  await expect(admin.getByRole("heading", { name: "Manage" })).toBeVisible();
});
