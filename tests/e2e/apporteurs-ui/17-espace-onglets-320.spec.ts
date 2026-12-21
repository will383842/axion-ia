// Parcours 17 — la barre d'onglets du bas de l'espace apporteur, à 320 px (le plus petit téléphone
// encore en circulation). Défaut mesuré : « Documents » dépassait de sa case et les libellés se
// touchaient. Ici la barre est MESURÉE dans le navigateur : aucun libellé ne déborde de sa case, aucun
// chevauchement entre deux libellés voisins, aucun défilement horizontal, cibles de 44 px au moins.
// Données 100 % fictives (bac à sable seulement).
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, monde, type ApporteurMonde } from "./outillage/campagne";

const PREFIXE_E2E = "[e2e-17-espace-onglets-320]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

let ap: ApporteurMonde;
test.beforeAll(() => {
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("onglets-320");
});

interface Case {
  texte: string;
  caseG: number;
  caseD: number;
  caseH: number;
  texteH: number;
  texteB: number;
  texteG: number;
  texteD: number;
  hauteur: number;
  taille: number;
  tronque: boolean;
}

/** Pour chaque onglet de la barre du bas : sa case et la boîte réelle de son libellé (Range). */
async function mesurer(page: Page): Promise<Case[]> {
  return page.evaluate(() => {
    const liens = [...document.querySelectorAll<HTMLElement>("nav a.flex-col")];
    return liens.map((a) => {
      const span = a.querySelector("span") as HTMLElement;
      const r = document.createRange();
      r.selectNodeContents(span);
      const t = r.getBoundingClientRect();
      const c = a.getBoundingClientRect();
      return {
        texte: (span.textContent ?? "").trim(),
        caseG: c.left,
        caseD: c.right,
        caseH: c.top,
        texteH: t.top,
        texteB: t.bottom,
        texteG: t.left,
        texteD: t.right,
        hauteur: c.height,
        taille: parseFloat(getComputedStyle(span).fontSize),
        tronque: span.scrollWidth > span.clientWidth + 0.5,
      };
    });
  });
}

for (const largeur of [320] as const) {
  test.describe(`@apporteur parcours 17 — ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: 740 } });

    test(`17.${largeur} la barre du bas tient dans l'écran, lisible, sans chevauchement`, async ({
      page,
    }) => {
      await refuserCookies(page);
      await page.goto(ap.lien, { waitUntil: "domcontentloaded" });
      await expect(page.locator("nav a.flex-col").first()).toBeVisible({ timeout: 120_000 });
      const cases = await mesurer(page);
      expect(cases.length, "onglets de la barre").toBeGreaterThanOrEqual(4);
      // Barre actuelle : Accueil, Entreprises, Supports, Commissions (« Documents » n'y est plus : il est dans l'en-tête).
      for (const t of ["Accueil", "Entreprises", "Commissions"])
        expect(cases.map((c) => c.texte)).toContain(t);
      for (const [i, c] of cases.entries()) {
        expect
          .soft(c.texteG, `${c.texte} : déborde à gauche`)
          .toBeGreaterThanOrEqual(c.caseG - 0.5);
        expect.soft(c.texteD, `${c.texte} : déborde à droite`).toBeLessThanOrEqual(c.caseD + 0.5);
        expect.soft(c.tronque, `${c.texte} : tronqué`).toBe(false);
        expect.soft(c.taille, `${c.texte} : trop petit`).toBeGreaterThanOrEqual(10);
        expect.soft(c.hauteur, `${c.texte} : cible tactile`).toBeGreaterThanOrEqual(44);
        // Aucun chevauchement : deux libellés de la même rangée gardent 2 px d'air entre eux.
        const suivant = cases[i + 1];
        if (suivant && Math.abs(suivant.caseH - c.caseH) < 1)
          expect
            .soft(suivant.texteG - c.texteD, `${c.texte} / ${suivant.texte} : se touchent`)
            .toBeGreaterThanOrEqual(2);
        // Et le libellé reste dans sa case en hauteur aussi (rangées empilées).
        expect
          .soft(c.texteH, `${c.texte} : sort par le haut`)
          .toBeGreaterThanOrEqual(c.caseH - 0.5);
        expect
          .soft(c.texteB, `${c.texte} : sort par le bas`)
          .toBeLessThanOrEqual(c.caseH + c.hauteur + 0.5);
      }
      const defilement = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(defilement, "défilement horizontal").toBeLessThanOrEqual(0);
    });
  });
}

test.describe("@apporteur parcours 17 — 375 px : l'affichage ne change pas", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("17.375 une seule rangée de 64 px, libellés à 11 px (menu complet) ou 13 px (menu simplifié)", async ({
    page,
  }) => {
    await refuserCookies(page);
    await page.goto(ap.lien, { waitUntil: "domcontentloaded" });
    await expect(page.locator("nav a.flex-col").first()).toBeVisible({ timeout: 120_000 });
    const cases = await mesurer(page);
    expect(new Set(cases.map((c) => Math.round(c.caseH))).size, "rangées").toBe(1);
    for (const c of cases) {
      expect(c.hauteur, `${c.texte} : hauteur`).toBe(64);
      expect([11, 13], `${c.texte} : corps ${c.taille}`).toContain(c.taille);
    }
  });
});
