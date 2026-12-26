// Parcours 26 — « Mes entreprises » dans le nouveau design (DS-6) : cartes groupées et feuille « Déclarer ».
// Même prérequis que le parcours 25 (serveur avec le V10 allumé pour l'apporteur semé, E2E_ESPACE_V10=1).
// Bac à sable seulement ; se saute sinon.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-26-entreprises-cartes-v10]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

const PROTEGEE = "Cliente Protégée Fictive";
const A_SUIVRE = "Cliente À Suivre Fictive";
let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("cartes-v10");
  // Deux états, donc deux groupes : une entreprise protégée et une déclaration encore à l'étude.
  monde("commande", { apporteurId: ap.id, denomination: PROTEGEE });
  monde("declaration-ancienne", {
    apporteurId: ap.id,
    denomination: A_SUIVRE,
    personneNom: "Dupont Fictif",
  });
});
const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 26 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 740 } });

    test(`26.${largeur}.a déclarer depuis la feuille, champ visible`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/entreprises"), { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "Déclarer une entreprise" }).click();
      const feuille = page.getByRole("dialog", { name: "Déclarer une entreprise" });
      await expect(feuille).toBeVisible();
      const champ = feuille.getByLabel(/Numéro SIRET/);
      await champ.focus();
      await expect(champ).toBeInViewport();
      const d = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(d).toBeLessThanOrEqual(0);
      await capturerEcran(page, "entreprises", "feuille-ouverte");
    });

    test(`26.${largeur}.c « #declarer » montre le formulaire sans clic`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/entreprises#declarer"), { waitUntil: "domcontentloaded" });
      await expect(page.getByLabel(/Numéro SIRET/)).toBeVisible();
      await capturerEcran(page, "entreprises", "ancre-declarer");
    });

    test(`26.${largeur}.b cartes groupées par état, aucune cause d'indisponibilité`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/entreprises"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("Mes entreprises", { timeout: 120_000 });
      const groupe = (cle: string) => page.locator(`section[data-groupe="${cle}"]`);
      for (const [cle, titre, dedans, dehors] of [
        ["suivre", /À suivre/, A_SUIVRE, PROTEGEE],
        // « Réservées » : nouveau nom du groupe dans le lot 2-A (PR #5097).
        ["protegees", /Protégées|Réservées/, PROTEGEE, A_SUIVRE],
      ] as const) {
        await expect(groupe(cle).getByRole("heading", { level: 2 })).toHaveText(titre);
        await expect(groupe(cle).locator("[data-carte]")).toHaveCount(1);
        await expect(groupe(cle)).toContainText(dedans);
        await expect(groupe(cle)).not.toContainText(dehors);
      }
      await expect(page.getByText(/encore \d|jours restants/i)).toHaveCount(0);
      await capturerEcran(page, "entreprises", "groupes");
    });
  });
}
