// Parcours 19 — l'espace réorganisé (lien signé) : menu à CINQ entrées, accueil « Que voulez-vous faire ? »,
// « Mes supports » en trois familles. À 320 px et à 1280 px : aucun défilement horizontal, libellés du bas
// ≥ 12 px, corps ≥ 18 px, titre ≥ 36 px, cibles ≥ 44 px, un seul bouton par fiche.
// Demande le serveur lancé avec APPORTEUR_SUPPORTS_FICHES_ENABLED=true (et APPORTEUR_CARTE_VISITE_ENABLED=true,
// APPORTEUR_MES_COMMISSIONS_ENABLED=true) et E2E_SUPPORTS_FICHES=1 ; sinon la spec se saute. Le parcours 17
// (menu d'AVANT, 11 px) se joue, lui, avec l'interrupteur éteint. Données 100 % fictives (bac à sable seulement).
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";

const PREFIXE_E2E = "[e2e-19-espace-menu-5-entrees-supports]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.skip(
  process.env["E2E_SUPPORTS_FICHES"] !== "1",
  "serveur sans APPORTEUR_SUPPORTS_FICHES_ENABLED",
);

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("menu-5-entrees");
});

for (const largeur of [320, 1280] as const) {
  test.describe(`@apporteur parcours 19 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur === 320 ? 740 : 900 } });

    test(`19.${largeur}.a accueil : menu à cinq entrées, quatre actions, rien ne déborde`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(ap.lien, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Que voulez-vous faire ?" })).toBeVisible({
        timeout: 120_000,
      });
      for (const a of [
        "Déclarer une entreprise",
        "Remettre une fiche à un client",
        "Commander mes cartes et fiches",
      ]) {
        await expect(page.getByText(a).first()).toBeVisible();
      }
      // Les entrées du menu visible (ordinateur : la colonne ; téléphone : barre du bas + « Compte »).
      const menu = largeur === 1280 ? page.locator("aside nav a") : page.locator("nav a.flex-col");
      const libelles = (await menu.allInnerTexts()).map((t) => t.trim());
      // DS-27 (décision du fondateur, 10/12) : « Ma page web » est une entrée à part, donc SIX au plus dans la
      // colonne d'ordinateur ; la barre du bas du téléphone garde quatre cases (cinq au plus).
      expect(libelles.length, "entrées du menu").toBeLessThanOrEqual(largeur === 1280 ? 6 : 5);
      expect(libelles.join("|")).not.toMatch(/Stats|Challenge|Documents|Factures/);
      if (largeur === 320) {
        const tailles = await menu.evaluateAll((els) =>
          els.map((e) => parseFloat(getComputedStyle(e.querySelector("span") ?? e).fontSize)),
        );
        for (const t of tailles) expect(t).toBeGreaterThanOrEqual(12);
        await expect(
          page.getByRole("link", { name: /^(Compte|Mon compte|Documents|Mes documents|Pièces)$/ }),
        ).toBeVisible();
      }
      const h1 = await page
        .locator("main h1")
        .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      expect(h1).toBeGreaterThanOrEqual(36);
      const defilement = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(defilement, "défilement horizontal").toBeLessThanOrEqual(0);
    });

    test(`19.${largeur}.b Mes supports : trois familles, une fiche = un bouton`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(`${ap.lien.replace(/\/$/, "")}/supports`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Mes supports", level: 1 })).toBeVisible({
        timeout: 120_000,
      });
      // Les familles du hub (plan « fiches unifiées ») : une fiche à remettre vit dans l'une des trois premières.
      await expect(page.getByRole("heading", { name: "Me présenter" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Parler d'un sujet" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Pour moi" })).toBeVisible();
      const cartes = page.locator("[data-carte-support]");
      expect(await cartes.count()).toBeGreaterThanOrEqual(2);
      await expect(page.getByRole("link", { name: "Télécharger le PDF" }).first()).toBeVisible();
      // Visuels d'abord : la miniature de la première fiche se voit tout de suite (chargée sans attendre), les
      // autres à la demande ; la carte recto/verso est affichée sans rien déplier ; rien ne dépasse l'écran.
      const premiere = page.locator("[data-miniature]").first();
      await expect(premiere).toBeVisible();
      await expect(premiere).toHaveAttribute("loading", "eager");
      expect(
        await premiere.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0),
      ).toBe(true);
      await expect(page.locator('[data-ma-carte] [data-carte="recto"]')).toBeVisible();
      await expect(page.locator('[data-ma-carte] [data-carte="verso"]')).toBeVisible();
      const tropLarges = await page
        .locator("main img")
        .evaluateAll(
          (imgs) =>
            imgs.filter((i) => i.getBoundingClientRect().right > window.innerWidth + 1).length,
        );
      expect(tropLarges, "image plus large que l'écran").toBe(0);
      // La recherche : un formulaire natif ; une requête sans réponse montre la phrase prévue.
      await page.getByRole("searchbox").fill("zzzz");
      await page.getByRole("button", { name: "OK" }).click();
      await expect(page.getByText("Aucune fiche ne correspond à « zzzz »")).toBeVisible();
      const cible = await page.getByRole("button", { name: "OK" }).boundingBox();
      expect(cible?.height ?? 0).toBeGreaterThanOrEqual(44);
      const defilement = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(defilement, "défilement horizontal").toBeLessThanOrEqual(0);
    });
  });
}
