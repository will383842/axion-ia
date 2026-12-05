// Lot 8 de la refonte — relevés et challenges : liens de retour uniformes, fiche d'un challenge
// → primes, aucun bleu. Lecture seule : aucun bouton destructif n'est déclenché
// (publier, archiver, envoyer à tous sont couverts en composant).
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const racine = `/fr/${ADMIN_PREFIX}/apporteurs`;

test("lot 8 — relevés : retour vers les apporteurs, période, retour vers les relevés", async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto(`${racine}/releves`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("link", { name: "← Apporteurs" })).toBeVisible();
  const periode = page.getByRole("link", { name: /20\d\d/ }).first();
  if ((await periode.count()) > 0) {
    await periode.click();
    await page.waitForURL(/\/apporteurs\/releves\/\d{4}-\d{2}/);
    await page.getByRole("link", { name: "← Relevés mensuels" }).click();
    await page.waitForURL(/\/apporteurs\/releves$/);
  }
  await page.getByRole("link", { name: "← Apporteurs" }).click();
  await page.waitForURL(/\/apporteurs$/);
});

test("lot 8 — challenges : liste, nouveau, retours uniformes, fiche → primes", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(`${racine}/challenges`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("link", { name: "← Apporteurs" })).toBeVisible();
  await page.getByRole("link", { name: "Nouveau challenge" }).click();
  await page.waitForURL(/\/challenges\/nouveau/);
  await page.getByRole("link", { name: "← Challenges" }).click();
  await page.waitForURL(/\/apporteurs\/challenges$/);
  // Une fiche de challenge publié (s'il en existe) porte le lien vers ses primes.
  const fiche = page
    .locator("main a[href*='/challenges/']")
    .filter({ hasNotText: "Nouveau" })
    .first();
  if ((await fiche.count()) > 0) {
    await fiche.click();
    await page.waitForURL(/\/challenges\/[0-9a-f-]{36}/);
    await expect(page.getByRole("link", { name: "← Challenges" })).toBeVisible();
    const primes = page.getByRole("link", { name: /^Primes/ });
    if ((await primes.count()) > 0) {
      await primes.click();
      await page.waitForURL(/\/primes$/);
      await page.getByRole("link", { name: "← Challenge" }).click();
      await page.waitForURL(/\/challenges\/[0-9a-f-]{36}$/);
    }
  }
});
