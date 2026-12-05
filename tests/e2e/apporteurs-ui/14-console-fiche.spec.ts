// Lot 2 de la refonte de la console des apporteurs — la fiche en six onglets.
// Parcourt les six onglets d'une fiche signée et d'une fiche « dossier en cours », ouvre le PDF du
// contrat (200) et vérifie que le lien « Résilier le contrat » ouvre l'onglet « Fin de contrat ».
// Aucun bouton destructif n'est cliqué. Données fictives, bac à sable : APPORTEUR_BAC_A_SABLE=1.
// Limite connue : `monde.ts` ne sait pas semer un dossier « à vérifier » ; ce statut (décision,
// « Demander les pièces ») est couvert en composant par `onglets-fiche.spec.tsx`.
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, capturer, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const ONGLETS = [
  ["dossier", "Dossier et pièces"],
  ["contrat", "Contrat"],
  ["activite", "Activité"],
  ["echanges", "Échanges"],
  ["reseau", "Réseau"],
  ["fin", "Fin de contrat"],
] as const;

let signe: ApporteurMonde;
let enCours: ApporteurMonde;

async function ouvrir(page: Page, a: ApporteurMonde, onglet?: string): Promise<void> {
  await loginAsAdmin(page);
  const suite = onglet ? `?onglet=${onglet}` : "";
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}${suite}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test.describe.serial("@apporteur lot 2 — fiche à onglets", () => {
  test.beforeAll(() => {
    signe = apporteurMonde("lot2-signe");
    enCours = apporteurMonde("lot2-encours", { statut: "dossier_en_cours" });
  });

  test("14.1 fiche signée : s'ouvre sur « Activité », six onglets, parcours complet", async ({
    page,
  }) => {
    await ouvrir(page, signe);
    await expect(page.getByRole("link", { name: "Activité" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("link", { name: "← Apporteurs" })).toBeVisible();
    for (const [valeur, libelle] of ONGLETS) {
      await page.getByRole("link", { name: libelle, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`onglet=${valeur}`));
      await expect(page.getByRole("link", { name: libelle, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await capturer(page, `p14-01-${valeur}`);
    }
  });

  test("14.2 fiche signée : l'action principale « Voir les commissions » mène à l'activité", async ({
    page,
  }) => {
    await ouvrir(page, signe, "reseau");
    await page.getByRole("link", { name: "Voir les commissions" }).click();
    await expect(page).toHaveURL(/onglet=activite/);
    await expect(page.locator("#commissions")).toBeVisible();
  });

  test("14.3 le PDF du contrat signé s'ouvre (200)", async ({ page }) => {
    await ouvrir(page, signe, "contrat");
    const lien = page.getByRole("link", { name: /^Contrat signé/ }).first();
    if ((await lien.count()) === 0) test.skip(true, "pas de PDF de contrat sur ce dossier");
    const href = await lien.getAttribute("href");
    const r = await page.request.get(href!);
    expect(r.status()).toBe(200);
  });

  test("14.4 « Résilier le contrat » : le lien de la zone « Place dans le réseau » ouvre l'onglet fin", async ({
    page,
  }) => {
    await ouvrir(page, signe, "fin");
    await expect(page.locator("#resiliation")).toHaveCount(1);
    // Le lien (D2) mène à l'onglet qui porte la résiliation.
    const lien = page.getByRole("link", { name: /Résilier le contrat/ });
    await expect(lien).toHaveAttribute("href", /onglet=fin#resiliation/);
    await lien.click();
    await expect(page).toHaveURL(/onglet=fin/);
  });

  test("14.5 ancienne adresse ?onglet=resiliation : redirigée vers « fin »", async ({ page }) => {
    await ouvrir(page, signe, "resiliation");
    await expect(page).toHaveURL(/onglet=fin/);
  });

  test("14.6 dossier en cours : « Envoyer le lien du dossier » mène à l'onglet contrat", async ({
    page,
  }) => {
    await ouvrir(page, enCours);
    await expect(page.getByRole("link", { name: "Dossier et pièces" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.getByRole("link", { name: "Envoyer le lien du dossier" }).click();
    await expect(page).toHaveURL(/onglet=contrat/);
    await capturer(page, "p14-06-contrat-en-cours");
  });
});
