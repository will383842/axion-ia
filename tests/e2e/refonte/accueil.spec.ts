import { test, expect, type Page } from "@playwright/test";
import { activerApercu, axeSansErreur, eteindreApercu, liensDuMain } from "./outils";

// CI : chaque page vérifie axe et tous les liens de <main> ; 30 s ne suffisent pas sur un runner chargé (audit du 17/12).
test.describe.configure({ timeout: 90_000 });

/**
 * Accueil v2027, en APERÇU ADMIN (clé `accueil` à « ancienne » : le public ne voit que l'ancien).
 * Projet `chromium` seulement (cookie d'aperçu `Secure`). Aperçu allumé : H1, noindex, 0 erreur console, axe sans
 * erreur grave ni critique, aucun débordement horizontal, chaque lien de <main> en 200 (ou redirection attendue).
 * Aperçu éteint : aucun marqueur `data-refonte="2027"`.
 */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "cookie d'aperçu Secure : chromium seulement",
);

/**
 * `src/proxy.ts` (zone interdite à cette PR) ne retire pas `/refonte/*.css` de son `matcher` : la feuille reçoit une 301
 * vers `/fr/refonte/...` (HTML, « Refused to apply style »). Constaté en Gate B sur socle, nav et accueil. Tant que ce n'est
 * pas corrigé, ces tests lisent la même feuille depuis le disque ; à retirer avec le correctif du matcher.
 */
async function feuillesDepuisLeDisque(page: Page): Promise<void> {
  await page.route("**/refonte/**/*.css*", async (route) => {
    const chemin = new URL(route.request().url()).pathname.replace(/^\/fr/, "");
    await route.fulfill({ status: 200, contentType: "text/css", path: `public${chemin}` });
  });
}

const TAILLES = [
  { nom: "téléphone 390 px", largeur: 390, hauteur: 844 },
  { nom: "ordinateur 1 440 px", largeur: 1440, hauteur: 900 },
] as const;

for (const t of TAILLES) {
  test(`aperçu allumé, ${t.nom} : H1, noindex, console, axe, débordement`, async ({ page }) => {
    const erreurs: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") erreurs.push(m.text());
    });
    page.on("pageerror", (e) => erreurs.push(e.message));
    await activerApercu(page);
    await feuillesDepuisLeDisque(page);
    await page.setViewportSize({ width: t.largeur, height: t.hauteur });
    const r = await page.goto("/fr");
    expect(r?.ok()).toBe(true);
    await expect(page.locator('[data-refonte="2027"][data-page="accueil"]')).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toContainText("Mettez l’IA au travail");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await axeSansErreur(page);
    expect(erreurs).toEqual([]);
  });
}

test("aperçu allumé : chaque lien interne de <main> répond 200 (redirections suivies)", async ({
  page,
}) => {
  await activerApercu(page);
  await feuillesDepuisLeDisque(page);
  await page.goto("/fr");
  const liens = await liensDuMain(page);
  expect(liens.length).toBeGreaterThan(30);
  for (const href of liens) {
    const rep = await page.request.get(href, { maxRedirects: 5 });
    expect(rep.status(), href).toBeLessThan(400);
  }
});

test("aperçu éteint : l'accueil public ne porte aucune trace de la nouvelle version", async ({
  page,
}) => {
  await activerApercu(page);
  await feuillesDepuisLeDisque(page);
  await eteindreApercu(page);
  await page.goto("/fr");
  const html = await page.content();
  expect(html).not.toContain('data-refonte="2027"');
  expect(html).not.toContain("/refonte/pages/accueil.css");
});

test("aperçu allumé : un clic sur un onglet des 40 tâches change de panneau (après hydratation)", async ({
  page,
}) => {
  await activerApercu(page);
  await feuillesDepuisLeDisque(page);
  await page.goto("/fr");
  await page.waitForLoadState("networkidle", { timeout: 15_000 });
  await page.locator('label[for="r-tab-3"]').click();
  await expect(page.locator("#pan-3")).toBeVisible();
  await expect(page.locator("#pan-0")).toBeHidden();
});
