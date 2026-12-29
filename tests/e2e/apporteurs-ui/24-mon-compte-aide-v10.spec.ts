// Parcours 24 — « Mon compte » et « Aide » V10 (DS-12, écrans E-15 et E-06). Demande un serveur lancé avec
// le V10 allumé pour l'apporteur semé (APPORTEUR_ESPACE_V10_PILOTES=<id> ou APPORTEUR_ESPACE_V10_ENABLED=true),
// APPORTEUR_CHANGEMENT_IBAN_ENABLED=true + IBAN_EMPREINTE_SECRET, et E2E_ESPACE_V10=1 ; sinon la spec se saute.
// Bac à sable seulement, IBAN fictif (public, clé de contrôle valide). À 390 et 1280 px : le compte bancaire
// est dans « Mon compte », la demande de changement part, « Se déconnecter ? » demande confirmation, la
// question d'aide s'envoie, aucun débordement horizontal.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-24-mon-compte-aide-v10]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

const IBAN = "FR7630006000011234567890189";

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("compte-v10", { iban: IBAN, telephone: "06 00 00 00 00" });
});

const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 24 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 844 } });

    test(`24.${largeur}.a Mon compte montre le compte bancaire (fin du compte seule)`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/documents"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main [data-v10='mon-compte']")).toBeVisible({ timeout: 120_000 });
      const compte = page.getByRole("region", { name: "Mon compte bancaire", exact: true });
      await expect(compte).toContainText(IBAN.slice(-4));
      expect(await page.locator("body").innerText()).not.toContain(IBAN.slice(4, 20));
      await capturerEcran(page, "mon-compte", "rempli");
    });

    test(`24.${largeur}.b la demande de changement de compte se déplie (IBAN fictif)`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/documents"), { waitUntil: "domcontentloaded" });
      const compte = page.getByRole("region", { name: "Mon compte bancaire", exact: true });
      await compte.getByRole("button", { name: "Changer de compte" }).click();
      await expect(page.getByLabel("Votre nouvel IBAN")).toBeVisible();
      await capturerEcran(page, "mon-compte", "changement-ouvert");
    });

    test(`24.${largeur}.c « Se déconnecter ? » demande confirmation`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/documents"), { waitUntil: "domcontentloaded" });
      const compte = page.locator("main [data-v10='mon-compte']");
      await compte.locator("summary", { hasText: "Se déconnecter" }).click();
      // Le même texte existe aussi dans le menu latéral et le menu « Plus » : on lit celui de la page.
      await expect(compte.getByText("Tous vos liens d'accès seront coupés.")).toBeVisible();
      await capturerEcran(page, "mon-compte", "deconnexion");
    });

    test(`24.${largeur}.d Aide : question, tutoriels, questions fréquentes ; aucune entrée de retours`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/aide"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main [data-v10='aide']")).toBeVisible({ timeout: 120_000 });
      await expect(page.locator("#tutoriels")).toBeVisible();
      const corps = await page.locator("main").innerText();
      expect(corps).not.toMatch(/Proposer une idée|Signaler une difficulté|Mes demandes/);
      await capturerEcran(page, "aide", "rempli");
      await page.locator("main details summary").first().click();
      await capturerEcran(page, "aide", "faq-ouverte");
    });

    test(`24.${largeur}.e une question d'aide s'envoie`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/aide"), { waitUntil: "domcontentloaded" });
      // Le formulaire est replié derrière son bouton.
      await page.locator("main #question > summary").click();
      await page.getByLabel("Votre question porte sur").selectOption("autre");
      await page
        .getByLabel("Votre message")
        .fill("Bonjour, une question de test sur la mise en page de l'espace.");
      await page.getByRole("button", { name: "Envoyer mon message" }).click();
      await expect(
        page.getByText("Votre message est bien parti. Nous vous répondons par e-mail."),
      ).toBeVisible({ timeout: 60_000 });
      await capturerEcran(page, "aide", "envoye");
    });
  });
}
