// Parcours 12 (refonte console, lot 0) — la sous-navigation commune des pages apporteurs.
//
// Depuis la liste, on clique CHAQUE lien de la sous-navigation (sections puis sous-liens) et on
// vérifie le titre `h1` de la page d'arrivée, l'`aria-current` de l'onglet actif et l'absence de
// bleu sur l'anneau de focus. Aucun bouton destructif n'est touché : ce sont des liens.
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

interface Etape {
  lien: string;
  /** Section (onglet de premier niveau) censée être active à l'arrivée. */
  section: string;
  titre: RegExp;
}

const SECTIONS: Etape[] = [
  {
    lien: "Entreprises présentées",
    section: "Entreprises présentées",
    titre: /Entreprises présentées/,
  },
  { lien: "Commissions", section: "Commissions", titre: /Commissions apporteurs/ },
  { lien: "Relevés", section: "Relevés", titre: /Relevés mensuels/ },
  { lien: "Challenges", section: "Challenges", titre: /Challenges des apporteurs/ },
  {
    lien: "Comptes bancaires",
    section: "Comptes bancaires",
    titre: /Changements de compte bancaire/,
  },
  {
    lien: "Modèles d'e-mails",
    section: "Modèles d'e-mails",
    titre: /E-mails envoyés aux apporteurs/,
  },
  { lien: "Registre", section: "Registre", titre: /Contrôle du registre/ },
  { lien: "Apporteurs", section: "Apporteurs", titre: /Apporteurs/ },
];

/** Les liens de la sous-navigation, qui sont dans le `<nav>` dédié (pas dans le menu latéral). */
function sousNav(page: Page) {
  return page.getByRole("navigation", { name: "Sections des apporteurs d'affaires" });
}

test.describe("12 · console des apporteurs : sous-navigation", () => {
  test.beforeEach(async ({ page }) => {
    // `describe.configure` ne vaut que pour les tests : le crochet garde sinon le budget par défaut.
    test.setTimeout(300_000);
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs`, { waitUntil: "domcontentloaded" });
    await expect(sousNav(page)).toBeVisible();
  });

  test("12.1 chaque section mène à sa page, avec l'onglet actif", async ({ page }) => {
    for (const e of SECTIONS) {
      await sousNav(page).getByRole("link", { name: e.lien, exact: true }).first().click();
      await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(e.titre);
      await expect(sousNav(page)).toBeVisible();
      await expect(sousNav(page).locator('a[aria-current="page"]').first()).toHaveText(
        new RegExp(e.section),
      );
    }
  });

  test("12.2 les sous-liens des entreprises et des commissions sont atteignables", async ({
    page,
  }) => {
    await sousNav(page).getByRole("link", { name: "Entreprises présentées", exact: true }).click();
    await sousNav(page).getByRole("link", { name: "File d'attente", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(/File d'attente/);
    await sousNav(page).getByRole("link", { name: "Annulations", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(
      /annulés à qualifier/,
    );
    await sousNav(page).getByRole("link", { name: "Commissions", exact: true }).first().click();
    await sousNav(page).getByRole("link", { name: "Journal des autofactures" }).click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(
      /Journal des autofactures/,
    );
  });

  test("12.3 l'anneau de focus n'est plus bleu", async ({ page }) => {
    const bleu = await page
      .locator(".admin-ton-apporteurs")
      .first()
      .evaluate((el) => getComputedStyle(el).getPropertyValue("--color-admin-ring").trim());
    expect(bleu.toLowerCase()).not.toBe("#1a4dd9"); // hex-ok: absence vérifiée
    expect(bleu).not.toBe("");
  });
});

test.describe("12 · menu latéral : entrée « Visibilité »", () => {
  test("12.3 « Visibilité » est au premier niveau du menu et ouvre son écran", async ({ page }) => {
    test.setTimeout(300_000);
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs`, { waitUntil: "domcontentloaded" });
    // La barre latérale est un accordéon : le groupe de 1er niveau est un bouton, replié tant que la
    // page courante n'en fait pas partie. On l'ouvre, puis on suit le lien qu'il contient.
    const groupe = page.getByRole("button", { name: "Visibilité", exact: true });
    await expect(groupe).toBeVisible();
    if ((await groupe.getAttribute("aria-expanded")) === "false") await groupe.click();
    const lien = page.getByRole("link", { name: "Visibilité", exact: true }).first();
    await expect(lien).toBeVisible();
    await lien.click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText("Visibilité");
    // Fil d'Ariane : Console › Visibilité.
    // Le layout de `content-gen` porte son propre bandeau « Fil d'ariane du générateur de contenus » :
    // on vise le fil d'Ariane de la page par son nom exact.
    await expect(page.getByRole("navigation", { name: "Fil d'Ariane", exact: true })).toContainText(
      /Console.*Visibilité/s,
    );
  });
});
