// Parcours Z1 (S-C01 à S-C10) par l'interface, contre le bac à sable local. LIEN_DOSSIER = chemin du dossier
// imprimé par amorcer.ts (« /apporteur/dossier/<id>/<jeton> »). Aucun e-mail : le worker d'e-mails n'est pas lancé.
import { expect, test } from "@playwright/test";

import "./outils";

const LIEN = process.env["LIEN_DOSSIER"] ?? "";

test.describe("Z1 : première page (bac à sable)", () => {
  test.skip(!LIEN, "LIEN_DOSSIER absent");

  test("S-C01 accueil « Ma page » : « nécessaire », jamais « obligatoire »", async ({ page }) => {
    await page.goto(`${LIEN}/ma-page`, { waitUntil: "networkidle" });
    const texte = await page.locator("main").innerText();
    expect(texte).not.toMatch(/obligatoire/i);
    const debordement = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(debordement).toBe(false);
  });

  test("S-C05 l'aperçu réel se rend (pas de « No intl context »)", async ({ page }) => {
    const rep = await page.goto(`${LIEN}/ma-page/apercu`, { waitUntil: "networkidle" });
    expect(rep?.status()).toBeLessThan(500);
    await expect(page.locator("body")).not.toContainText("Un souci est survenu");
  });
});
