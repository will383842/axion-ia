// PERSONA 8 — Administrateur, console d'examen. LECTURE SEULE : publier, dépublier, effacer restent des
// gestes de Will dans Chrome (plan § E). La connexion (mot de passe + 2FA) n'est jamais automatisée :
// le pilote enregistre sa session une fois (voir scripts/e2e-prod/lancer.sh session-admin) et la passe par
// E2E_PROD_ADMIN_SESSION=<fichier storageState> ; ADMIN_URL_PREFIX = préfixe de la console.
import { existsSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { listeSlugs } from "./dossiers-essai";

const SESSION = process.env["E2E_PROD_ADMIN_SESSION"];
const PREFIXE = process.env["ADMIN_URL_PREFIX"];
const PRENOMS = (process.env["ESSAI_PRENOMS"] ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

test.use({ storageState: SESSION && existsSync(SESSION) ? SESSION : { cookies: [], origins: [] } });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "ordinateur", "Console sur ordinateur.");
  test.skip(
    !SESSION || !existsSync(SESSION) || !PREFIXE,
    "E2E_PROD_ADMIN_SESSION et ADMIN_URL_PREFIX requis.",
  );
});

test("listes « Collaborateurs » et « Fiches à valider » : les dossiers d'essai y sont", async ({
  page,
}) => {
  const r = await page.goto(`/fr/${PREFIXE}/collaborateurs`);
  expect(r?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Collaborateurs" }).first()).toBeVisible();
  await page.goto(`/fr/${PREFIXE}/collaborateurs/a-valider`);
  await expect(page.getByRole("heading", { name: "Fiches à valider" })).toBeVisible();
  for (const p of PRENOMS) await expect(page.getByText(p).first(), p).toBeVisible();
  await page.screenshot({ path: "test-results-prod/captures/p8-a-valider.png", fullPage: true });
});

test("fiche à valider : examen rendu, boutons attendus présents", async ({ page }) => {
  await page.goto(`/fr/${PREFIXE}/collaborateurs/a-valider`);
  const premiere = page
    .locator(`a[href*="/collaborateurs/"]`)
    .filter({ hasText: PRENOMS[0] ?? "" })
    .first();
  test.skip((await premiere.count()) === 0, "Aucune fiche d'essai à valider.");
  await premiere.click();
  await expect(page.getByText("Examen avant mise en ligne")).toBeVisible();
  await expect(page.getByText(/Examen en cours…|À refaire|Bon|À vérifier/).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Photo validée|Photo à refaire/ }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Valider et mettre en ligne" })).toBeVisible();
  await page.screenshot({ path: "test-results-prod/captures/p8-fiche.png", fullPage: true });
});

test("demandes des pages : la demande d'essai est rattachée", async ({ page }) => {
  const slug = process.env["ESSAI_CONTACT_SLUG"];
  test.skip(!slug || listeSlugs("ESSAI_SLUGS_PUBLIES").length === 0, "Pas de demande d'essai.");
  await page.goto(`/fr/${PREFIXE}/collaborateurs/demandes`);
  await expect(page.getByRole("heading", { name: "Demandes des pages" })).toBeVisible();
  await expect(page.getByText(/ESSAI/).first()).toBeVisible();
});
