// Parcours 25 — « Mes entreprises » et « Demandes reçues » dans le nouveau design (DS-5, E-04 et E-04b).
// Demande un serveur lancé avec le V10 allumé pour l'apporteur semé (APPORTEUR_ESPACE_V10_PILOTES=<id> ou
// APPORTEUR_ESPACE_V10_ENABLED=true) et E2E_ESPACE_V10=1 ; sinon la spec se saute. Bac à sable seulement.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { allumerInterrupteurs, demandeAvecFenetre } from "./outillage/aides-demandes";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-25-entreprises-v10]";
// `default` : les essais du fichier se suivent sur un seul worker, l'interrupteur posé reste donc le temps de tous.
test.describe.configure({ mode: "default", timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

let ap: ApporteurMonde;
let demande: { entreprise: string };
let remettre: (() => Promise<void>) | undefined;
test.beforeAll(async () => {
  test.setTimeout(1_740_000); // attente du verrou des interrupteurs comprise
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("entreprises-v10");
  // Une entreprise protégée : sans elle, la page n'affiche ni tuiles ni filtres.
  monde("commande", { apporteurId: ap.id });
  // Une demande de rappel avec son heure limite : sans elle, l'écran des demandes est vide.
  demande = demandeAvecFenetre(ap.id);
  // « Demandes reçues » n'existe que si la fenêtre de rappel est allumée (ou s'il reste une offre).
  remettre = await allumerInterrupteurs({ fenetre_rappel: true });
});
test.afterAll(async () => {
  await remettre?.();
});
const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;

for (const largeur of [390, 1280] as const) {
  test.describe(`@apporteur parcours 25 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 740 } });

    test(`25.${largeur}.a onglets et bande de résumé, sans débordement`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/entreprises"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("Mes entreprises", { timeout: 120_000 });
      const onglets = page.getByRole("navigation", { name: "Dans cette rubrique" });
      await expect(onglets.getByRole("link", { name: "Vos déclarations" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      const resume = page.getByRole("group", { name: "Résumé de mes entreprises" });
      await expect(resume.getByRole("link")).toHaveCount(3);
      await expect(resume.locator('a[href$="?etat=protegees"]')).toContainText("1");
      for (const absent of ["Trouver", "Ma liste", "Mes échanges"])
        await expect(onglets.getByText(absent)).toHaveCount(0);
      const d = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(d).toBeLessThanOrEqual(0);
      await capturerEcran(page, "entreprises", "rempli");
    });

    test(`25.${largeur}.b une tuile filtre la liste (lien GET, sans JavaScript)`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/entreprises"), { waitUntil: "domcontentloaded" });
      await page.getByRole("link", { name: /Réservées/ }).click();
      await expect(page).toHaveURL(/\?etat=protegees$/);
      await expect(page.getByRole("link", { name: "Voir toutes mes entreprises" })).toBeVisible();
      await capturerEcran(page, "entreprises", "filtre");
    });

    test(`25.${largeur}.c demandes de rappel : heure limite, jamais de décompte`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse("/demandes"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toHaveText("Demandes reçues", { timeout: 120_000 });
      const carte = page.locator("li[id^='demande-']").filter({ hasText: demande.entreprise });
      await expect(carte).toBeVisible();
      // L'heure limite (« avant … 14 h 05 »), pas seulement l'heure de réception.
      await expect(carte.getByText(/avant .*\d{1,2}\s?h(\s?\d{2})?/i)).toBeVisible();
      await expect(
        page.getByText(/encore \d|il reste|\d+ (minutes|heures) restantes/i),
      ).toHaveCount(0);
      await capturerEcran(page, "demandes", "rempli");
    });
  });
}
