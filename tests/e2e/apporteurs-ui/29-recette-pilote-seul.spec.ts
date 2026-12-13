// Recette V10 — parcours 29 : le nouveau design n'est allumé que pour UN dossier d'essai
// (APPORTEUR_ESPACE_V10_PILOTES). Le dossier pilote voit le cadre V10 ; un second dossier, hors liste, garde
// l'ancien espace. Lecture seule, données d'essai, bac à sable seulement.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde } from "./outillage/campagne";
import {
  dossierEssai,
  ecranEspace,
  exigerInterrupteurGeneralEteint,
  sauterSansRecetteV10,
  verifierCadreV10,
} from "./outillage/recette-v10";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
sauterSansRecetteV10();
test.use({ viewport: { width: 1280, height: 900 } });

test("29.a l'interrupteur général est éteint dans l'environnement de la recette", () => {
  exigerInterrupteurGeneralEteint();
});

test("29.b le dossier pilote voit le cadre V10", async ({ page }) => {
  const pilote = dossierEssai();
  await refuserCookies(page);
  await page.goto(ecranEspace(pilote), { waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
  await verifierCadreV10(page);
});

test("29.c un dossier hors liste garde l'ancien espace (aucun cadre V10)", async ({ page }) => {
  test.skip(
    Boolean(process.env["E2E_LIEN_PILOTE"]) && process.env["E2E_DOSSIER_TEMOIN"] !== "1",
    "dossier témoin créé en base locale seulement : sur un serveur préparé à l'avance, poser E2E_DOSSIER_TEMOIN=1",
  );
  const temoin = apporteurMonde("recette-temoin");
  await refuserCookies(page);
  await page.goto(ecranEspace(temoin), { waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("Mon travail", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Mes ressources", { exact: true })).toHaveCount(0);
});
