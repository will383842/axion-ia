// Parcours 26 — nouvel espace : aucun texte écrasé sur « Mes entreprises » ni « Mes commissions ». On MESURE les
// lignes rendues par le navigateur (un essai sur les noms de classes ne prouve rien), à huit largeurs, contrat en
// cours et contrat terminé. Mêmes prérequis que le parcours 25 (V10 allumé, E2E_ESPACE_V10=1). Le lien de
// réservation s'ajoute aux cartes quand le serveur l'allume. Données fictives, bac à sable seulement.
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";

const PREFIXE_E2E = "[e2e-26-textes-lisibles-v10]";
const LARGEURS = [320, 390, 768, 900, 1024, 1280, 1440, 1920] as const;
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

const NOMS = ["Transports Rivoire et Fils", "Société d'aménagement des Monts Fictifs"] as const;
let enCours: ApporteurMonde;
let termine: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  enCours = apporteurMonde("lisibles-cours");
  termine = apporteurMonde("lisibles-fin", { statut: "resilie" });
  for (const denomination of NOMS) {
    monde("commande", { apporteurId: enCours.id, denomination });
    monde("commission-due", { apporteurId: enCours.id, denomination: `${denomination} Est` });
    monde("commission-due", { apporteurId: termine.id, denomination });
  }
});

/** Les textes d'au moins 12 signes rendus sur trois lignes ou plus, à moins de 6 signes par ligne (le défaut visé en donnait un
 * ou deux ; un montant qui passe à la ligne sur un téléphone de 320 px n'en est pas un). */
const ecrases = (page: Page) =>
  page.evaluate(() => {
    for (const d of document.querySelectorAll("main details")) d.setAttribute("open", "");
    const fautes: string[] = [];
    const parcours = document.createTreeWalker(
      document.querySelector("main")!,
      NodeFilter.SHOW_TEXT,
    );
    for (let n = parcours.nextNode(); n; n = parcours.nextNode()) {
      const texte = (n.textContent ?? "").replace(/\s+/g, " ").trim();
      if (texte.length < 12 || n.parentElement!.closest(".sr-only")) continue;
      const plage = document.createRange();
      plage.selectNodeContents(n);
      const rectangles = [...plage.getClientRects()].filter((r) => r.height > 0);
      const lignes = new Set(rectangles.map((r) => Math.round(r.top))).size;
      if (lignes >= 3 && texte.length / lignes < 6) fautes.push(`${texte} (${lignes} lignes)`);
    }
    return fautes;
  });
const debordement = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [ecran, suite, qui] of [
  ["Mes entreprises", "/entreprises", () => enCours],
  ["Mes commissions, contrat en cours", "/mes-commissions", () => enCours],
  ["Mes commissions, contrat terminé", "/mes-commissions", () => termine],
] as const) {
  test(`@apporteur parcours 26 — ${ecran} : lisible de 320 à 1920 px`, async ({ page }) => {
    await refuserCookies(page);
    await page.goto(`${qui().lien.replace(/\/$/, "")}${suite}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toContainText(NOMS[0], { timeout: 120_000 });
    const fautes: string[] = [];
    for (const largeur of LARGEURS) {
      await page.setViewportSize({ width: largeur, height: 900 });
      fautes.push(...(await ecrases(page)).map((f) => `${largeur} px : ${f}`));
      const d = await debordement(page);
      if (d > 0) fautes.push(`${largeur} px : la page dépasse de ${d} px`);
    }
    expect(fautes).toEqual([]);
  });
}
