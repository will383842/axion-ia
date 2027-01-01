// Console « Visibilité », partie 2 (essai navigateur 497) : dépôts de fichiers refusés, droits de
// l'éditeur, réglages et arrêt d'urgence en français.
//
// Serveur principal de la suite seulement (interrupteur `CONTENT_PILOTAGE_SEO` éteint en CI) : rien ici
// ne démarre de second serveur, `visibilite-console.spec.ts` occupe déjà le port 3101. Aucun test
// n'écrit : les fichiers déposés sont refusés, et l'arrêt d'urgence n'est jamais activé.
import { expect, test, type Page } from "@playwright/test";

import { armerBacASable } from "./apporteurs-ui/outillage/bac-a-sable";
import { compteAdmin } from "./apporteurs-ui/outillage/campagne";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";

test.describe.configure({ timeout: 300_000 });

const CONSOLE = `/fr/${ADMIN_PREFIX}/content-gen`;
const IA_BING = `${CONSOLE}/pilotage?onglet=ia-bing`;

async function connecter(page: Page): Promise<void> {
  try {
    await loginAsAdmin(page);
  } catch (e) {
    if (baseSemeeAttendue()) throw e;
    test.skip(true, "Base non semée : connexion admin impossible.");
  }
}

const sansDebordement = async (page: Page): Promise<void> => {
  const depasse = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(depasse, "pas de défilement horizontal").toBeLessThanOrEqual(0);
};

const REFUS = [
  { cas: "fichier vide", nom: "vide.csv", contenu: "", message: "Fichier vide ou absent" },
  {
    cas: "PDF renommé",
    nom: "rapport.csv",
    contenu: "%PDF-1.4\n",
    message: "Format non reconnu",
  },
  {
    cas: "colonnes inconnues",
    nom: "autre.csv",
    contenu: "bonjour,monde\n1,2\n",
    message: "Colonnes non reconnues",
  },
] as const;

test.describe("Visibilité, partie 2 @visibilite", () => {
  test("dépôt Google : un mauvais fichier est refusé avec sa raison, au clavier, à 390 px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await connecter(page);
    for (const r of REFUS) {
      await page.goto(IA_BING, { waitUntil: "domcontentloaded" });
      const formulaire = page.locator("form:has(input[name='source'][value='google'])");
      await formulaire.locator("input[type='file']").setInputFiles({
        name: r.nom,
        mimeType: "text/csv",
        buffer: Buffer.from(r.contenu),
      });
      await formulaire.getByRole("button", { name: "Déposer le fichier" }).press("Enter");
      await expect(page.getByRole("status").filter({ hasText: r.message }), r.cas).toBeVisible();
      await expect(
        page.getByRole("status").filter({ hasText: "rien n'a été écrit" }),
      ).toBeVisible();
      await sansDebordement(page);
    }
  });

  test("dépôt trop lourd : refusé dans le navigateur, rien n'est envoyé", async ({ page }) => {
    await connecter(page);
    await page.goto(IA_BING, { waitUntil: "load" });
    const formulaire = page.locator("form:has(input[name='source'][value='bing'])");
    const champ = formulaire.locator("input[type='file']");
    // Le refus vient d'un composant client : on attend qu'il soit branché (hydratation).
    await expect(async () => {
      await champ.setInputFiles([]);
      await champ.setInputFiles({
        name: "enorme.csv",
        mimeType: "text/csv",
        buffer: Buffer.alloc(2_500_000, "a"),
      });
      await expect(formulaire.getByRole("alert")).toContainText("Fichier trop gros", {
        timeout: 2_000,
      });
    }).toPass({ timeout: 30_000 });
    await formulaire.getByRole("button", { name: "Déposer le fichier" }).click();
    await expect(page).toHaveURL(/onglet=ia-bing$/);
  });

  test("un éditeur lit l'onglet « IA et Bing » sans bouton de dépôt", async ({ page }) => {
    test.skip(
      !armerBacASable(),
      "Compte éditeur créé par le bac à sable : APPORTEUR_BAC_A_SABLE=1.",
    );
    const c = compteAdmin("editor");
    await loginAsAdmin(page, { email: c.email, password: c.motDePasse, sansCachePartage: true });
    await page.goto(IA_BING, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Le dépôt est réservé aux administrateurs.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Déposer le fichier" })).toHaveCount(0);
  });

  test("un éditeur voit l'état de l'équipe éditoriale, sans bouton de marche ni d'arrêt", async ({
    page,
  }) => {
    test.skip(
      !armerBacASable(),
      "Compte éditeur créé par le bac à sable : APPORTEUR_BAC_A_SABLE=1.",
    );
    const c = compteAdmin("editor");
    await loginAsAdmin(page, { email: c.email, password: c.motDePasse, sansCachePartage: true });
    await page.goto(`${CONSOLE}/equipe-editoriale`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1").first()).toHaveText("Équipe éditoriale");
    await expect(page.getByText("Réglage console")).toBeVisible();
    await expect(page.getByText("réservées aux administrateurs")).toBeVisible();
    await expect(page.getByRole("button", { name: /l'équipe/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Enregistrer les quotas" })).toBeEnabled();
  });

  test("arrêt d'urgence sans raison : refusé avant toute question", async ({ page }) => {
    await connecter(page);
    const questions: string[] = [];
    // Toute question est refusée : même en cas de régression, l'arrêt n'est jamais activé.
    page.on("dialog", (d) => {
      questions.push(d.message());
      void d.dismiss();
    });
    await page.goto(`${CONSOLE}/settings/kill-switch?ancien=1`, { waitUntil: "load" });
    const raison = page.locator("textarea[name='reason']");
    const bouton = page.getByRole("button", { name: "Arrêter les générations" });
    // Témoin d'hydratation : une vraie raison fait bien paraître la question.
    await expect(async () => {
      await raison.fill("essai sans suite");
      await bouton.click();
      expect(questions.length).toBeGreaterThan(0);
    }).toPass({ timeout: 30_000 });
    questions.length = 0;
    for (const vide of ["", "     "]) {
      await raison.fill(vide);
      await bouton.click();
      expect(await raison.evaluate((t: HTMLTextAreaElement) => t.validity.valid)).toBe(false);
    }
    expect(questions).toEqual([]);
  });

  test("réglages et arrêt d'urgence : en français, à 390 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await connecter(page);
    await page.goto(`${CONSOLE}/settings`, { waitUntil: "load" });
    await expect(page.locator("h1").first()).toHaveText("Réglages de la génération de contenu");
    await sansDebordement(page);
    const lien = page.getByRole("main").getByRole("link", { name: /Arrêt d'urgence/ });
    await lien.click();
    // L'ancien écran d'arrêt renvoie vers les réglages de la console contenus.
    await expect(page).toHaveURL(/\/contenus\/reglages$/, { timeout: 30_000 });
    await expect(page.locator("h1").first()).toHaveText("Les réglages");
    await expect(page.getByText(/Arrêt d’urgence/)).toBeVisible();
    // Le bouton d'arrêt : on le voit, on ne l'actionne jamais.
    await expect(page.locator("summary", { hasText: "Tout mettre en pause" })).toBeVisible();
    await sansDebordement(page);
    // L'ancien écran reste contrôlé.
    await page.goto(`${CONSOLE}/settings/kill-switch?ancien=1`, { waitUntil: "load" });
    await expect(page).toHaveURL(/\/settings\/kill-switch\?ancien=1$/);
    await expect(page.locator("h1").first()).toHaveText("Arrêt d'urgence");
    await expect(page.getByRole("button", { name: "Arrêter les générations" })).toBeVisible();
    await sansDebordement(page);
  });
});
