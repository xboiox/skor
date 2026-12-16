import { expect, test } from "@playwright/test";
import { PLAYERS, openReady, startedTournament } from "./helpers";

test.beforeEach(async ({ context }) => {
  const octet = () => Math.floor(Math.random() * 250) + 1;
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` });
});

const genderButton = (page: import("@playwright/test").Page, name: string, label: string) =>
  page
    .getByRole("group", { name: `Gender for ${name}` })
    .getByRole("button", { name: label, exact: true });

test("crowns set on the Players step survive a reload and reach the leaderboard", async ({
  page,
}) => {
  await openReady(page, "/tournaments/new");
  await page.getByLabel("Tournament name").fill("Crowns");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Paste a list" }).click();
  await page.getByLabel("Paste names (one per line)").fill(PLAYERS.slice(0, 4).join("\n"));
  await page.getByRole("button", { name: "Add all" }).click();

  await genderButton(page, "Andi", "Man").click();
  await genderButton(page, "Citra", "Woman").click();
  await genderButton(page, "Budi", "Man").click();
  await genderButton(page, "Budi", "Man").click(); // tapped again: cleared
  await expect(genderButton(page, "Andi", "Man")).toHaveAttribute("aria-pressed", "true");
  await expect(genderButton(page, "Budi", "Man")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("1 man · 1 woman · 2 not set")).toBeVisible();

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(genderButton(page, "Citra", "Woman")).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Create tournament" }).click();
  await page.getByRole("link", { name: "Open tournament" }).click();
  await page.waitForURL(/\/t\/[2-9a-z]{6}\/admin$/);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start tournament" }).click();
  await page.getByRole("button", { name: "Yes, start" }).click();
  await expect(page.getByRole("link", { name: "Edit players" })).toBeVisible();

  // A fresh tab: the admin page refreshes after Start, which can cut a navigation short (WebKit).
  const viewer = await page.context().newPage();
  await openReady(viewer, page.url().replace(/\/admin$/, ""));
  await expect(viewer.getByRole("button", { name: /Andi, man,/ })).toBeVisible();
  await expect(viewer.getByRole("button", { name: /Citra, woman,/ })).toBeVisible();
  await expect(viewer.getByRole("button", { name: /Budi, played/ })).toBeVisible();
  await expect(viewer.getByText("Info only, not a rank")).toBeVisible();
});

test("the host changes a gender in Edit players and gives one to a late player", async ({
  browser,
  baseURL,
}) => {
  const players = PLAYERS.map((name, i) => ({ name, gender: i === 0 ? "m" : null }));
  const { created, host } = await startedTournament(browser, baseURL!, { players });
  const admin = await host.newPage();
  await openReady(admin, `/t/${created.slug}/admin/players`);
  await expect(admin.getByRole("link", { name: /man, Andi/ })).toBeVisible();

  await admin.getByRole("link", { name: /Budi/ }).click();
  await genderButton(admin, "Budi", "Woman").click();
  await expect(admin.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(genderButton(admin, "Budi", "Woman")).toHaveAttribute("aria-pressed", "true");
  await expect(admin.getByRole("heading", { level: 1 })).toContainText("woman");

  await openReady(admin, `/t/${created.slug}/admin/players/new`);
  await admin.getByLabel("New player's name").fill("Joko");
  await admin.getByRole("button", { name: "Man", exact: true }).click();
  await admin.getByRole("button", { name: "Preview change" }).click();
  await admin.getByRole("button", { name: "Confirm" }).click();
  await admin.waitForURL(/\/admin\/players$/);
  await expect(admin.getByRole("link", { name: /woman, Budi/ })).toBeVisible();
  await expect(admin.getByRole("link", { name: /man, Joko/ })).toContainText("Late");

  await openReady(admin, created.links.public);
  await expect(admin.getByRole("button", { name: /Budi, woman,/ })).toBeVisible();
});
