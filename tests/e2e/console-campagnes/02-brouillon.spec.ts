import {
  bloc,
  capture,
  carte,
  connecter,
  debordement,
  expect,
  LISTE,
  noter,
  sauterHorsBac,
  test,
  viderLimites,
  alertes,
} from "./aides";
import { clesFile, nbTravaux, prisma, viderMonde } from "./monde";

sauterHorsBac();
test.beforeEach(async ({ page }) => {
  await viderMonde();
  await viderLimites();
  await connecter(page);
});

test("créer un brouillon court et le retrouver dans Brouillons", async ({ page }) => {
  await page.goto(LISTE);
  await page.getByRole("link", { name: "+ Nouvelle campagne" }).first().click();
  await page.getByLabel("Thème (obligatoire)").selectOption({ index: 2 });
  await page.locator("#nv-nombre").fill("3");
  await page.getByRole("button", { name: /récapitulatif/i }).click();
  await expect(page.getByRole("heading", { name: "Récapitulatif" })).toBeVisible();
  await capture(page, "02-recapitulatif");
  noter("02.recap", (await page.locator(".cc-nv-recap").innerText()).slice(0, 900));
  noter("02.debordement-recap", await debordement(page));
  await page.getByRole("button", { name: "Garder en brouillon" }).click();
  await page.waitForURL(/fait=|erreur=/, { timeout: 180_000 });
  noter("02.messages", await alertes(page));
  const c = await prisma.coverageCampaign.findMany();
  expect(c.length).toBe(1);
  expect(c[0]!.status).toBe("draft");
  expect(c[0]!.totalTargetCount).toBe(3);
  await expect(carte(page, c[0]!.name)).toHaveCount(1);
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Brouillons" }) })
      .getByRole("heading", { name: c[0]!.name }),
  ).toBeVisible();
  await capture(page, "02-brouillon-dans-la-liste");
  expect(await nbTravaux()).toBe(0);
  expect(await clesFile()).toEqual([]);
  expect(await bloc(page).count()).toBe(0);
});
