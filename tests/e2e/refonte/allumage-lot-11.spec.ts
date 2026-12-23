import { test, expect } from "@playwright/test";

import { axeSansErreur, exigerForme, feuilleAppliquee, pageAllumee, pageStable } from "./outils";

/**
 * Allumage du lot 11 : la porte de l'espace apporteur, telle que le PUBLIC la reçoit (aucun cookie d'aperçu, aucune
 * session). Réponse 200, un seul `<h1>`, un seul `<main>`, feuille appliquée, jamais indexée, aucune erreur en console,
 * rien qui déborde à 390 et 1440 px. `ils-parlent-de-nous` reste éteinte (aucun passage réel) : 404, jamais de page vide.
 */
test.describe.configure({ timeout: 90_000 });

const PORTE = "/apporteur/dossier/retrouver";
const FEUILLE = "landings-portes.css";

for (const largeur of [390, 1440]) {
  for (const deconnecte of [false, true]) {
    test(`porte apporteur${deconnecte ? " après déconnexion" : ""} : page 2027 servie au public à ${largeur} px`, async ({
      page,
    }) => {
      expect(pageAllumee("porte-apporteur")).toBe(true);
      await page.setViewportSize({ width: largeur, height: 900 });
      const erreurs: string[] = [];
      page.on("pageerror", (e) => erreurs.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text()))
          erreurs.push(m.text());
      });
      const r = await page.goto(`${PORTE}${deconnecte ? "?deconnecte=1" : ""}`);
      expect(r?.status()).toBe(200);
      await expect(page.locator('[data-refonte="2027"][data-page="porte-apporteur"]')).toHaveCount(
        1,
      );
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveText(
        deconnecte ? "Recevoir mon lien de connexion" : "Retrouver mon espace",
      );
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator('main [role="status"]')).toHaveCount(deconnecte ? 1 : 0);
      expect((await page.title()).match(/Axion-IA/g)).toHaveLength(1);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.locator('header a[href="/fr"] img')).toBeVisible();
      expect(await feuilleAppliquee(page, FEUILLE)).toBe(true);
      await page.waitForLoadState("load");
      expect(erreurs).toEqual([]);
      await pageStable(page, FEUILLE);
      await exigerForme(page);
      await axeSansErreur(page);
    });
  }
}

test("porte apporteur : une adresse inconnue reçoit la réponse neutre, puis « Pas de message ? »", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(PORTE);
  await page.waitForLoadState("load");
  await page.getByLabel("Votre adresse e-mail").fill("inconnue-lot11@exemple.invalid");
  await page.getByRole("button", { name: "Recevoir mon lien" }).click();
  await expect(page.locator('main [role="status"]')).toContainText(
    "Si cette adresse est celle d'un apporteur du réseau",
    { timeout: 20_000 },
  );
  await page.getByText("Pas de message ?").click();
  await expect(page.getByRole("link", { name: "Renvoyer le lien" })).toHaveAttribute("href", PORTE);
  await exigerForme(page);
  await axeSansErreur(page);
});

test("porte apporteur : une adresse mal formée est signalée, le formulaire reste là", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(PORTE);
  await page.waitForLoadState("load");
  // Acceptée par le navigateur (type « email »), refusée par le serveur.
  await page.getByLabel("Votre adresse e-mail").fill("sans-domaine@exemple");
  await page.getByRole("button", { name: "Recevoir mon lien" }).click();
  await expect(page.locator('main form [role="alert"]')).toHaveText(
    "Cette adresse e-mail ne semble pas valide.",
    { timeout: 20_000 },
  );
  await expect(page.getByRole("button", { name: "Recevoir mon lien" })).toBeEnabled();
  await exigerForme(page);
  await axeSansErreur(page);
});

test("« Ils parlent de nous » (clé éteinte, aucun passage réel) : 404, jamais de page vide", async ({
  request,
}) => {
  expect(pageAllumee("ils-parlent-de-nous")).toBe(false);
  expect((await request.get("/fr/ils-parlent-de-nous")).status()).toBe(404);
});
