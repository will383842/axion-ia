// Parcours 23 — le cadre V10 de l'espace (DS-2, écran E-01). Demande un serveur lancé avec le V10 allumé
// pour l'apporteur semé : APPORTEUR_ESPACE_V10_ENABLED=true et E2E_ESPACE_V10=1 ; sinon la spec se saute.
// (Pas de mode pilote par id : l'id de l'apporteur est créé dans beforeAll.) Bac à sable seulement,
// données fictives. À 320, 360, 390, 412, 768, 1280 et 1440 px : aucun débordement horizontal, cibles ≥ 48 px,
// barre du bas à 18 px, rien de masqué sous la barre. Captures 390 et 1280 de l'Accueil, de Mes commissions
// (sous-onglets) et du dialogue « Se déconnecter ? ».
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";
import { capturerEcran } from "./outillage/captures-v10";

const PREFIXE_E2E = "[e2e-23-cadre-v10]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_ESPACE_V10"] !== "1",
  "serveur sans le V10 allumé pour l'apporteur semé",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("cadre-v10");
});

const adresse = (suite = "") => `${ap.lien.replace(/\/$/, "")}${suite}`;

async function sansDebordement(page: Page) {
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(d, "défilement horizontal").toBeLessThanOrEqual(0);
}

for (const largeur of [320, 360, 390, 412, 768, 1280, 1440] as const) {
  test.describe(`@apporteur parcours 23 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur >= 768 ? 900 : 740 } });

    test(`23.${largeur}.a le cadre V10 : menu, cibles, barre du bas, rien de masqué`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(adresse(), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
      await sansDebordement(page);
      const ordinateur = largeur >= 900;
      if (ordinateur) {
        await expect(page.getByText("Mon travail")).toBeVisible();
        await expect(page.getByText("Mes ressources")).toBeVisible();
        const cibles = await page
          .locator("aside nav a, aside summary")
          .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        for (const h of cibles) expect(h).toBeGreaterThanOrEqual(47.5);
        // Libellés sur UNE ligne de 1024 à 1440 px.
        const lignes = await page
          .locator("aside nav a span.whitespace-nowrap")
          .evaluateAll((els) =>
            els.map(
              (e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight),
            ),
          );
        for (const n of lignes) expect(n).toBeLessThanOrEqual(1.5);
      } else {
        const barre = page.locator("nav.fixed");
        await expect(barre).toBeVisible();
        const tailles = await barre
          .locator("a span:last-child")
          .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
        for (const t of tailles) expect(t).toBe(18);
        // Les cases visibles de la barre, bouton « Plus » compris (ses liens sont mesurés plus bas, menu ouvert).
        // « Plus » est un <summary> dans le HTML du serveur et devient un <button> à l'hydratation : on attend le
        // bouton avant de compter, sinon le compte dépend de la vitesse de la machine.
        await expect(barre.getByRole("button", { name: "Plus" })).toBeVisible({ timeout: 30_000 });
        const cibles = await barre
          .locator("a:visible, button:visible")
          .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        expect(cibles.length).toBeGreaterThanOrEqual(4);
        for (const h of cibles) expect(h).toBeGreaterThanOrEqual(47.5);
        // Aucun texte masqué sous la barre : le dernier élément du contenu finit au-dessus d'elle.
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const bas = await page
          .locator("main > :last-child")
          .evaluate((e) => e.getBoundingClientRect().bottom);
        const haut = await barre.evaluate((e) => e.getBoundingClientRect().top);
        expect(bas).toBeLessThanOrEqual(haut + 1);
        await barre.getByRole("button", { name: "Plus" }).click();
        const menu = page.getByRole("dialog", { name: "Plus" });
        await expect(menu).toBeVisible();
        const dansPlus = await menu
          .locator("a:visible")
          .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        expect(dansPlus.length).toBeGreaterThan(0);
        for (const h of dansPlus) expect(h).toBeGreaterThanOrEqual(47.5);
        await sansDebordement(page);
      }
    });

    test(`23.${largeur}.b Mes commissions : sous-onglets sans débordement`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(adresse("/mes-commissions"), { waitUntil: "domcontentloaded" });
      await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
      await expect(page.getByRole("navigation", { name: "Dans cette rubrique" })).toBeVisible();
      await sansDebordement(page);
    });
  });
}

test("23.c « Se déconnecter ? » demande confirmation, puis coupe le lien", async ({ page }) => {
  // Son propre apporteur : la déconnexion coupe le lien, les autres essais gardent le leur.
  const seul = apporteurMonde("cadre-v10-deconnexion");
  await refuserCookies(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(seul.lien, { waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1")).toBeVisible({ timeout: 120_000 });
  await capturerEcran(page, "cadre", "accueil");
  await page.locator("aside summary", { hasText: "Se déconnecter" }).click();
  await expect(page.getByText("Se déconnecter ?").first()).toBeVisible();
  await expect(page.getByText("Tous vos liens d'accès seront coupés.").first()).toBeVisible();
  await capturerEcran(page, "cadre", "deconnexion");
  await page.getByRole("button", { name: "Me déconnecter" }).first().click();
  await expect(page).toHaveURL(/\/apporteur\/dossier\/retrouver\?deconnecte=1/);
  // L'ancien lien rouvert ne rend plus l'espace.
  await page.goto(seul.lien, { waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1, h1").first()).toBeVisible({ timeout: 120_000 });
  await expect(page.locator("aside summary", { hasText: "Se déconnecter" })).toHaveCount(0);
  await expect(page.locator("aside nav")).toHaveCount(0);
});
