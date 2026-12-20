// Parcours 20 — « Mon kit réseaux » (4e famille de « Mes supports »), lien signé. À 320 px et à 1280 px :
// la famille se voit dans le hub avec ses visuels, la page montre toutes les images par réseau, ses textes, le lien de la page,
// les images du réseau choisi (PNG téléchargeables) et le prompt ; aucun défilement horizontal, corps ≥ 18 px,
// cibles ≥ 44 px. Demande le serveur lancé avec APPORTEUR_KIT_RESEAUX_ENABLED=true (et les interrupteurs du
// parcours 19) et E2E_KIT_RESEAUX=1 ; sinon la spec se saute. Données 100 % fictives (bac à sable seulement).
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";

const PREFIXE_E2E = "[e2e-20-kit-reseaux]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(process.env["E2E_KIT_RESEAUX"] !== "1", "serveur sans APPORTEUR_KIT_RESEAUX_ENABLED");

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("kit-reseaux", { pagePubliee: true });
});

for (const largeur of [320, 1280] as const) {
  test.describe(`@apporteur parcours 20 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur === 320 ? 740 : 900 } });
    const base = () => ap.lien.replace(/\/$/, "");

    test(`20.${largeur}.a le hub montre la 4e famille et mène au kit`, async ({ page }) => {
      await refuserCookies(page);
      await page.goto(`${base()}/supports`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Mon kit réseaux", level: 2 })).toBeVisible({
        timeout: 120_000,
      });
      // Les visuels se voient déjà dans le hub : bannière (ou publication) et photo de profil par réseau.
      for (const r of ["facebook", "instagram", "linkedin", "tiktok"])
        await expect(page.locator(`[data-kit-visuels] [data-reseau="${r}"]`)).toBeVisible();
      await expect(page.locator("[data-kit-visuels] img").first()).toHaveAttribute(
        "loading",
        "lazy",
      );
      await page.getByRole("link", { name: "Tout le kit : images, étapes, textes" }).click();
      await expect(page.getByRole("heading", { name: "Mon kit réseaux", level: 1 })).toBeVisible();
    });

    test(`20.${largeur}.b la page : parcours, descriptif, lien, images, prompt, rien ne déborde`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(`${base()}/supports/kit-reseaux`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Mon kit réseaux", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      // Aucun onglet à ouvrir : les images de chaque réseau sont là tout de suite (ni Google ni YouTube).
      for (const r of ["facebook", "instagram", "linkedin", "tiktok"])
        await expect(page.locator(`[data-visuels-reseaux] [data-reseau="${r}"]`)).toBeVisible();
      await expect(
        page.locator('[data-reseau="google-business"], [data-reseau="youtube"]'),
      ).toHaveCount(0);
      // Aucune image plus large que l'écran.
      const tropLarges = await page
        .locator("main img")
        .evaluateAll(
          (imgs) =>
            imgs.filter((i) => i.getBoundingClientRect().right > window.innerWidth + 1).length,
        );
      expect(tropLarges, "image plus large que l'écran").toBe(0);
      await expect(page.locator("[data-champ]").first()).toContainText("Axion-IA.com");
      // Un champ « lien de la page » par réseau montré (Facebook, Instagram, LinkedIn, TikTok), chacun replié sous
      // son réseau : 4, tous vers la même page d'équipe de la personne.
      const liensPage = page.locator("[data-detail-reseau] [data-lien-page]");
      await expect(liensPage).toHaveCount(4);
      const pages = new Set<string>();
      for (const champ of await liensPage.all()) {
        await expect(champ).toHaveValue(/\/fr\/equipe\/[a-z0-9-]+$/);
        pages.add(await champ.inputValue());
      }
      expect(pages.size, "les 4 réseaux pointent vers la même page").toBe(1);
      await expect(page.locator("[data-detail-reseau]")).toHaveCount(4);
      await expect(page.locator("[data-prompt-photo]")).toContainText(
        "Ne modifie jamais mon visage",
      );
      const corps = await page
        .locator("main p, main textarea, main summary")
        .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
      for (const t of corps) expect(t).toBeGreaterThanOrEqual(18);
      for (const b of await page.getByRole("link", { name: "Télécharger l'image" }).all()) {
        expect((await b.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      const defilement = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(defilement, "défilement horizontal").toBeLessThanOrEqual(0);
    });

    test(`20.${largeur}.c chaque image proposée est un vrai PNG au nom du kit`, async ({
      page,
      request,
    }) => {
      await refuserCookies(page);
      // Fiche de la fixture SANS photo : seules les couvertures sans visage (Instagram « À la une ») se téléchargent.
      await page.goto(`${base()}/supports/kit-reseaux?reseau=instagram`, {
        waitUntil: "domcontentloaded",
      });
      const liens = await page
        .locator('[data-visuels-reseaux] [data-reseau="instagram"]')
        .getByRole("link", { name: "Télécharger l'image" })
        .all();
      expect(liens.length, "aucun lien « Télécharger l'image »").toBeGreaterThan(0);
      for (const lien of liens) {
        const href = (await lien.getAttribute("href")) ?? "";
        const r = await request.get(href);
        expect(r.status(), href).toBe(200);
        expect(r.headers()["content-type"]).toBe("image/png");
        expect(r.headers()["content-disposition"]).toMatch(/axion-ia-com-[a-z-]+-.+\.png/);
        expect((await r.body()).subarray(1, 4).toString()).toBe("PNG");
      }
      expect((await request.get(`${base()}/supports/kit-reseaux/inconnu/x/png`)).status()).toBe(
        404,
      );
    });
  });
}
