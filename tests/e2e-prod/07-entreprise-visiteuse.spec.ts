// PERSONA 7 — Entreprise qui cherche un collaborateur près de chez elle, lit sa page et lui écrit.
// Lecture : hub, carte, fiche d'essai, hubs par type, page de Williams, Rejoindre.
// Écriture : formulaire de contact de la page D'ESSAI seulement (ESSAI_CONTACT_SLUG), adresse <ADRESSE_ESSAI_ENTREPRISE>.
// Limite du site : 3 envois par 10 min et par adresse IP.
import { expect, test } from "@playwright/test";

import { adresseEssai, exigerEcriture, listeSlugs } from "./dossiers-essai";
import { textesSous18px, verifierSansDebordement, verifierVocabulaire } from "./regles";

const PUBLIES = listeSlugs("ESSAI_SLUGS_PUBLIES");

test("le hub /fr/equipe se lit, sans défaut de vocabulaire ni débordement", async ({ page }) => {
  const r = await page.goto("/fr/equipe");
  expect(r?.status()).toBe(200);
  await verifierSansDebordement(page);
  await verifierVocabulaire(page);
  expect.soft(await textesSous18px(page), "Textes sous 18 px").toEqual([]);
  for (const slug of PUBLIES) {
    await expect(
      page.locator(`a[href$="/equipe/${slug}"]`).first(),
      `lien vers ${slug}`,
    ).toBeAttached();
  }
  await page.screenshot({
    path: `test-results-prod/captures/p7-hub-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("page de Williams et page Rejoindre", async ({ page }) => {
  const w = await page.goto("/fr/equipe/williams");
  expect(w?.status()).toBe(200);
  await verifierVocabulaire(page);
  await verifierSansDebordement(page);
  const j = await page.goto("/fr/devenir-commercial-ia");
  expect(j?.status()).toBe(200);
  // « indépendant » permis ici seulement (décision n° 63).
  await verifierVocabulaire(page, { independantPermis: true, apporteurPermis: true });
  await verifierSansDebordement(page);
});

test("chaque page d'essai publiée : lisible, prénom seul, bouton d'écriture", async ({ page }) => {
  test.skip(PUBLIES.length === 0, "ESSAI_SLUGS_PUBLIES non fourni.");
  for (const slug of PUBLIES) {
    const r = await page.goto(`/fr/equipe/${slug}`);
    expect(r?.status(), slug).toBe(200);
    await expect(page).toHaveTitle(/Axion-IA\.com/);
    await verifierVocabulaire(page);
    await verifierSansDebordement(page);
    expect.soft(await textesSous18px(page), `Textes sous 18 px (${slug})`).toEqual([]);
    const img = page.locator("main img").first();
    if ((await img.count()) > 0) {
      const ok = await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0);
      expect(ok, "photo chargée").toBe(true);
    }
    await page.screenshot({
      path: `test-results-prod/captures/p7-${slug}-${test.info().project.name}.png`,
      fullPage: true,
    });
  }
});

test("formulaire de contact de la page d'essai : envoi et accusé", async ({ page }, info) => {
  test.skip(info.project.name !== "ordinateur", "Un seul envoi.");
  exigerEcriture();
  const slug = process.env["ESSAI_CONTACT_SLUG"];
  test.skip(
    !slug || !PUBLIES.includes(slug),
    "ESSAI_CONTACT_SLUG doit être une des pages d'essai publiées.",
  );
  const email = adresseEssai("ADRESSE_ESSAI_ENTREPRISE");
  test.skip(email === null, "ADRESSE_ESSAI_ENTREPRISE non fournie.");
  const r = await page.goto(`/fr/equipe/${slug}/contact`);
  expect(r?.status()).toBe(200);
  const robots = (await page.locator('meta[name="robots"]').first().getAttribute("content")) ?? "";
  expect(robots).toContain("noindex");
  await expect(page.getByRole("heading", { name: /^Écrire à / })).toBeVisible();
  await verifierVocabulaire(page);
  await page
    .getByLabel(/Prénom/)
    .first()
    .fill("Essai");
  await page.getByLabel(/^Nom/).first().fill("ESSAI");
  await page.getByLabel(/Email professionnel/).fill(email as string);
  await page.getByLabel(/Société/).fill("Entreprise ESSAI recette 10-12");
  const tel = page.getByLabel(/Téléphone/);
  if ((await tel.count()) > 0) await tel.first().fill("0600000000");
  await page
    .getByLabel(/Votre message/)
    .fill(
      "Message d'essai de la recette du 10/12. Merci de ne pas y donner suite : il sera archivé.",
    );
  const rappel = page.getByLabel(/être rappelé par/);
  if ((await rappel.count()) > 0) await rappel.check();
  for (const c of await page.locator('input[type="checkbox"][required]').all()) await c.check();
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByText("Message bien reçu.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Axion-IA\.com a bien reçu votre message/)).toBeVisible();
});
