// Parcours 30 — avenant « option d'appel » (`option-appel-v1`), PAR L'INTERFACE (bac à sable local).
// La console propose l'avenant depuis la fiche (onglet Contrat) ; l'apporteur le lit sur un écran de 360 px (résumé
// d'abord, puis texte entier, deux cases non cochées) et l'accepte ; la console dit qu'il n'est pas encore en vigueur
// tant que l'e-mail de confirmation n'est pas parti. Interrupteur éteint : la page de l'espace est introuvable ; la fiche ne
// garde que la fin demandée et le renvoi de l'exemplaire (avenant accepté). Données fictives, aucun envoi réel (sans worker, l'e-mail reste dans la file du Redis local).
import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  creerCollab,
  lireInterrupteurs,
  poserInterrupteurs,
  restaurerInterrupteurs,
  type Collab,
} from "./outillage/aides-demandes";
import { capture } from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

const CASE_RESUME = "J'ai lu le résumé des changements, y compris ce qui m'est moins favorable.";
const CASE_ACCEPTE = "J'accepte l'avenant « Demandes reçues par votre page : option d'appel ».";

test.describe.serial("@apporteur parcours 30 — avenant de l'option d'appel", () => {
  let c: Collab;
  let admin: Page; // une seule connexion (limiteur de connexion admin)
  let interrupteursAvant: Record<string, unknown> = {};
  const fiche = () => `/fr/${ADMIN_PREFIX}/apporteurs/${c.id}?onglet=contrat`;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000); // au-dessus des 180 s de `loginAsAdmin` ; attend aussi 31 s le cache des interrupteurs
    interrupteursAvant = lireInterrupteurs(["avenant_appel"]);
    c = creerCollab({ court: "avenant-appel" });
    await poserInterrupteurs({ avenant_appel: true });
    admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await loginAsAdmin(admin);
  });

  test.afterAll(async () => {
    await admin?.close();
    restaurerInterrupteurs(interrupteursAvant);
  });

  test("(a) la console propose l'avenant", async () => {
    const page = admin;
    await page.goto(fiche(), { waitUntil: "networkidle" });
    const bloc = page.locator("[data-bloc-avenant-appel]");
    await expect(bloc).toBeVisible();
    await expect(bloc.locator("[data-etat-avenant-appel]")).toHaveText("non proposé");
    await bloc.getByRole("button", { name: "Proposer l'option d'appel" }).click();
    await expect(bloc.locator("[data-etat-avenant-appel]")).toContainText("proposé le", {
      timeout: 30_000,
    });
    await capture(page, "30a-console-propose");
  });

  test("(b) 360 px : résumé d'abord, deux cases non cochées, pas de défilement horizontal, acceptation visible", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(`${c.lien}/avenant-appel`, { waitUntil: "networkidle" });
    const resume = page.getByRole("heading", { name: "Ce qui change pour vous" });
    const texte = page.getByRole("heading", { name: "Le texte entier de l'avenant" });
    await expect(resume).toBeVisible();
    await expect(texte).toBeVisible();
    const yResume = (await resume.boundingBox())!.y;
    const yTexte = (await texte.boundingBox())!.y;
    expect(yResume).toBeLessThan(yTexte);
    const largeur = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      vue: document.documentElement.clientWidth,
    }));
    expect(largeur.page).toBeLessThanOrEqual(largeur.vue);

    const c1 = page.getByRole("checkbox", { name: CASE_RESUME });
    const c2 = page.getByRole("checkbox", { name: CASE_ACCEPTE });
    await expect(c1).not.toBeChecked();
    await expect(c2).not.toBeChecked();
    await expect(page.getByRole("button", { name: "Je refuse" })).toBeVisible();
    await capture(page, "30b-espace-360");

    // Sans les cases, le navigateur bloque l'envoi : rien n'est accepté.
    await page.getByRole("button", { name: "J'accepte" }).click();
    await expect(page.getByRole("heading", { name: "Le texte entier de l'avenant" })).toBeVisible();

    await c1.check();
    await c2.check();
    await page.getByRole("button", { name: "J'accepte" }).click();
    await expect(page.getByRole("heading", { name: "Vous avez accepté l'avenant" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/Il prendra effet quand nous vous aurons envoyé/)).toBeVisible();
    await capture(page, "30b-espace-accepte");
  });

  test("(c) la console : acceptée, pas encore en vigueur tant que l'e-mail n'est pas parti", async () => {
    const page = admin;
    await page.goto(fiche(), { waitUntil: "networkidle" });
    const bloc = page.locator("[data-bloc-avenant-appel]");
    await expect(bloc.locator("[data-etat-avenant-appel]")).toContainText("pas encore en vigueur");
    await expect(bloc.locator("[data-alerte-avenant-appel]")).toBeVisible();
    await expect(bloc.getByRole("button", { name: "Enregistrer la fin demandée" })).toBeVisible();
    await capture(page, "30c-console-acceptee");
  });

  test("(e) proposition refusée : le message s'affiche à côté du bouton", async () => {
    const sans = creerCollab({ court: "avenant-sans-contrat", sansEmpreinte: true });
    const page = admin;
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${sans.id}?onglet=contrat`, {
      waitUntil: "networkidle",
    });
    const bloc = page.locator("[data-bloc-avenant-appel]");
    await bloc.getByRole("button", { name: "Proposer l'option d'appel" }).click();
    const refus = bloc.getByRole("alert").filter({ hasText: "Rien n'a été proposé" });
    await expect(refus).toBeVisible({ timeout: 30_000 });
    await expect(refus).not.toContainText(/empreinte/i);
    await expect(bloc.locator("[data-etat-avenant-appel]")).toHaveText("non proposé");
    expect(page.url()).not.toContain("Rien");
    await capture(page, "30e-console-refus");
  });

  test("(d) interrupteur éteint : page de l'espace introuvable ; la fiche ne garde que la fin demandée et le renvoi", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await poserInterrupteurs({ avenant_appel: false }, page);
    const r = await page.goto(`${c.lien}/avenant-appel`);
    expect(r?.status()).toBe(404);
    await admin.goto(fiche(), { waitUntil: "networkidle" });
    // L'avenant est accepté (c) : la fin demandée par l'apporteur reste possible, interrupteur éteint ; « proposer » non.
    const bloc = admin.locator("[data-bloc-avenant-appel]");
    await expect(bloc.locator("[data-avenant-appel-eteint]")).toBeVisible();
    await expect(bloc.getByRole("button", { name: "Enregistrer la fin demandée" })).toBeVisible();
    await expect(bloc.getByRole("button", { name: "Proposer l'option d'appel" })).toHaveCount(0);
  });
});
