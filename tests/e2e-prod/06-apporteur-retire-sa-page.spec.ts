// PERSONA 6 — Apporteur qui retire sa page publiée, depuis son espace. Dossier d'essai n° 6 (page PUBLIÉE,
// ESSAI_6_SLUG fourni). Le retrait est définitif pour l'adresse : il ne se joue qu'avec
// E2E_PROD_ECRITURE=1 ET ESSAI_6_RETRAIT_CONFIRME=1.
import { expect, test } from "@playwright/test";

import { exigerDossier, exigerEcriture } from "./dossiers-essai";

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "mobile", "Persona sur téléphone.");
});

test("page en ligne : l'espace propose le retrait et le QR code", async ({ page }) => {
  const d = exigerDossier(6);
  test.skip(d.slug === null, "ESSAI_6_SLUG non fourni.");
  expect((await page.request.get(`/fr/equipe/${d.slug}`)).status()).toBe(200);
  await page.goto(d.maPage);
  await expect(page.getByText("Votre page web est en ligne.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Retirer ma page" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Télécharger le QR code/ }).first()).toBeVisible();
  await page.getByRole("link", { name: "Retirer ma page" }).click();
  await expect(page.getByRole("heading", { name: "Retirer ma page web ?" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Non, garder ma page" })).toBeVisible();
});

test("retrait confirmé : renvoi 307 en moins d'une minute, absente des plans et du llms", async ({
  page,
  request,
}) => {
  test.setTimeout(420_000);
  exigerEcriture();
  test.skip(process.env["ESSAI_6_RETRAIT_CONFIRME"] !== "1", "ESSAI_6_RETRAIT_CONFIRME=1 requis.");
  const d = exigerDossier(6);
  test.skip(d.slug === null, "ESSAI_6_SLUG non fourni.");
  // Photo publique avant retrait (pour vérifier qu'elle disparaît).
  await page.goto(`/fr/equipe/${d.slug}`);
  const photo = await page
    .locator('main img[src*="/equipe/photo/"]')
    .first()
    .getAttribute("src")
    .catch(() => null);

  await page.goto(`${d.maPage}/retirer`);
  await page.getByRole("button", { name: /Oui, retirer ma (page|demande)/ }).click();
  await expect(page.getByText("Votre page web est retirée.")).toBeVisible();

  // Décision du 22/12 : une adresse qui a été en ligne garde un renvoi direct (307) vers le formulaire d'Axion-IA.com.
  await expect(async () => {
    const r = await request.get(`/fr/equipe/${d.slug}`, { maxRedirects: 0 });
    expect(r.status(), "renvoi 307 attendu").toBe(307);
    expect(r.headers()["location"] ?? "").toMatch(/\/fr\/contact\?depuis=relais-equipe/);
  }).toPass({ timeout: 60_000, intervals: [10_000] });
  await expect(async () => {
    const xml = await (await request.get("/sitemaps/equipe.xml")).text();
    expect(xml).not.toContain(`/equipe/${d.slug}<`);
  }).toPass({ timeout: 120_000, intervals: [15_000] });
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).not.toContain(`/equipe/${d.slug}`);
  if (photo) {
    await expect(async () => {
      expect((await request.get(photo)).status()).toBe(404);
    }).toPass({ timeout: 360_000, intervals: [30_000] });
  }
  expect((await request.get(`/api/og/equipe/${d.slug}`)).status()).toBe(404);
});
