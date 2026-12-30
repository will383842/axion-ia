// Y22 · G5 : au téléphone et sur tablette, aucun écran cité ne fait glisser la page de côté.
// Y22 · M1 : un identifiant mal formé donne « Page introuvable », pas une erreur.

import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";

const ECRANS = [
  "qualiopi/formateurs/interrupteurs",
  "coaching/formateurs",
  "planning/timeline",
  "qualiopi/formateurs",
  "salaries",
  "site-explorer",
  "documents-interventions/import",
  "contacts/candidatures",
  "contacts/appels",
  "infra",
  "alerts",
];

/** Fiches ouvertes depuis leur liste : le premier lien de ce motif. */
const FICHES = ["qualiopi/formateurs", "contacts/candidatures"];

const racine = `/fr/${ADMIN_PREFIX}`;

async function debordement(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.beforeEach(async ({ page }) => {
  try {
    await loginAsAdmin(page);
  } catch (erreur) {
    if (baseSemeeAttendue()) throw erreur;
    test.skip(true, "base locale non semée");
  }
});

for (const largeur of [390, 768]) {
  test(`aucun débordement de côté à ${largeur} px`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: largeur, height: 844 });
    const trop: string[] = [];
    const chemins = [...ECRANS];
    for (const liste of FICHES) {
      await page.goto(`${racine}/${liste}`);
      const href = await page
        .locator(`.admin-main a[href*="/${liste}/"]`)
        .evaluateAll((liens) =>
          liens
            .map((a) => a.getAttribute("href"))
            .find((h) => /[0-9a-f]{8}-[0-9a-f-]{27}/.test(h ?? "")),
        );
      if (href) chemins.push(href.slice(racine.length + 1));
    }
    for (const chemin of chemins) {
      await page.goto(`${racine}/${chemin}`);
      await expect(page.locator(".admin-main h1").first()).toBeVisible();
      const de = await debordement(page);
      if (de > 0) trop.push(`${chemin} : +${de} px`);
    }
    expect(trop).toEqual([]);
  });
}

test("un identifiant mal formé donne la page introuvable", async ({ page }) => {
  test.setTimeout(120_000);
  for (const chemin of ["qualiopi/sessions/xxx", "faq/xxx", "users/xxx", "contacts/messages/xxx"]) {
    await page.goto(`${racine}/${chemin}`);
    await expect(
      page
        .locator(".admin-main")
        .getByText(/introuvable/i)
        .first(),
    ).toBeVisible();
  }
});
