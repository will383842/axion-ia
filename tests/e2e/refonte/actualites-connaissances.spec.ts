import { test, expect, type Page } from "@playwright/test";
import {
  activerApercu,
  axeSansErreur,
  eteindreApercu,
  liensDuMain,
  pageAllumee,
  robotsAttendu,
  exigerForme,
} from "./outils";

/**
 * Famille Actualités et connaissances (v2027), en aperçu admin (projet chromium).
 * Aperçu éteint : aucune trace de la refonte. Aperçu allumé : H1, robots, 0 erreur console, axe sans erreur grave,
 * liens de <main> en 200, texte ≥ 16 px, rien qui déborde, aux largeurs 390, 768 et 1440.
 * Les brèves et les fiches viennent de la base : la brève et la fiche testées sont la première liée depuis la liste ;
 * sans contenu en base (CI vide), ces deux cas sont ignorés et les deux listes restent testées.
 */
const LISTES = [
  {
    chemin: "/fr/actualites",
    cle: "actualites",
    h1: "Actualités IA pour dirigeants : ce qui sert vos résultats",
  },
  {
    chemin: "/fr/connaissances",
    cle: "connaissances",
    h1: "Base de connaissances IA : des repères pour décider",
  },
] as const;
const LARGEURS = [390, 768, 1440] as const;

async function premierLien(page: Page, debut: string): Promise<string | null> {
  await page.goto(debut.split("/").slice(0, 3).join("/"));
  const hrefs = await page
    .locator("main a[href]")
    .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href") ?? ""));
  return (
    hrefs.find(
      (h) => h.startsWith(`${debut}/`) && !h.endsWith("feed.xml") && !h.includes("/page/"),
    ) ?? null
  );
}

async function verifier(
  page: Page,
  chemin: string,
  h1: string | null,
  largeur: number,
  cle: string,
) {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  await page.setViewportSize({ width: largeur, height: 900 });
  const r = await page.goto(chemin);
  expect(r?.ok()).toBe(true);
  await expect(page.locator("[data-refonte='2027']")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
  if (h1) await expect(page.locator("h1")).toHaveText(h1);
  await expect(page.locator("meta[name='robots']")).toHaveAttribute(
    "content",
    robotsAttendu(cle, {
      dependDesDonnees: ["actualites", "actualite", "connaissances"].includes(cle),
    }),
  );

  // Images jamais déformées : rapport affiché = rapport du cadre 16/9.
  const deformees = await page.evaluate(() =>
    [...document.querySelectorAll(".p27 .ac-cadre img")]
      .filter((i) => {
        const b = i.getBoundingClientRect();
        return b.width > 0 && Math.abs(b.width / b.height - 16 / 9) > 0.05;
      })
      .map((i) => (i as HTMLImageElement).src)
      .slice(0, 3),
  );
  expect(deformees).toEqual([]);

  await exigerForme(page);

  if (cle === "connaissances") {
    // Chaque rubrique mène à un groupe présent dans la page ; aucun visuel de fiche sans nom accessible ni dimensions.
    const ancresMortes = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>(".p27 a.kv-rubrique")]
        .map((a) => a.getAttribute("href") ?? "")
        .filter((h) => !h.startsWith("#") || !document.getElementById(h.slice(1))),
    );
    expect(ancresMortes).toEqual([]);
    const visuels = await page.evaluate(() =>
      [...document.querySelectorAll(".p27 .kv-visuel")]
        .filter(
          (v) =>
            v.getBoundingClientRect().height < 100 ||
            !(v.getAttribute("aria-hidden") === "true" || v.getAttribute("aria-label")),
        )
        .map((v) => v.className),
    );
    expect(visuels).toEqual([]);
  }

  if (largeur === 390) {
    const basses = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          // Version visuelle des connaissances : rubriques, liens de tuile, source, prestation, signature, transparence.
          ".p27 .p27-btn, .p27 summary, .p27 .ac-lien, .p27 .ac-retour, .p27 .kv-rubrique, .p27 .kv-titre a, .p27 .kv-src-lien, .p27 .kv-lien-fort, .p27 .kv-by a, .p27 .kv-ia a, .p27 .kv-som a",
        ),
      ]
        .filter((a) => {
          const b = a.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && b.height < 43.5;
        })
        .map((a) => (a.textContent ?? "").trim().slice(0, 30))
        .slice(0, 5),
    );
    expect(basses).toEqual([]);
  }
  await axeSansErreur(page);
  expect(erreurs).toEqual([]);
}

test.describe("aperçu éteint", () => {
  for (const p of LISTES) {
    test(
      pageAllumee(p.cle)
        ? `${p.chemin} : le public reçoit la nouvelle page : marqueur, feuille, index,follow`
        : `${p.chemin} : ancienne version, aucun marqueur 2027`,
      async ({ page }) => {
        await page.goto(p.chemin);
        const html = await page.content();
        if (pageAllumee(p.cle)) {
          expect(html).toContain('data-refonte="2027"');
          expect(html).toContain("/refonte/pages/actualites-connaissances.css");
          await expect(page.locator("meta[name='robots']")).toHaveAttribute(
            "content",
            robotsAttendu(p.cle, {
              dependDesDonnees: ["actualites", "actualite", "connaissances"].includes(p.cle),
            }),
          );
        } else {
          expect(html).not.toContain('data-refonte="2027"');
          expect(html).not.toContain("/refonte/pages/actualites-connaissances.css");
        }
      },
    );
  }
});

test.describe("aperçu allumé", () => {
  test.beforeEach(async ({ page }) => {
    await activerApercu(page);
  });
  test.afterEach(async ({ page }) => {
    await eteindreApercu(page);
  });

  for (const p of LISTES) {
    for (const largeur of LARGEURS) {
      test(`${p.chemin} à ${largeur} px`, async ({ page }) => {
        await verifier(page, p.chemin, p.h1, largeur, p.cle);
      });
    }
    test(`${p.chemin} : chaque lien de <main> répond (200 ou redirection)`, async ({
      page,
      request,
    }) => {
      test.setTimeout(180_000);
      await page.goto(p.chemin);
      const hrefs = await liensDuMain(page);
      for (let i = 0; i < hrefs.length; i += 10) {
        const lot = hrefs.slice(i, i + 10);
        const reponses = await Promise.all(lot.map((h) => request.get(h, { maxRedirects: 5 })));
        reponses.forEach((r, k) => expect(r.ok(), lot[k]).toBe(true));
      }
    });
  }

  for (const [nom, debut, cle] of [
    ["brève", "/fr/actualites", "actualite"],
    ["fiche de connaissance", "/fr/connaissances", "connaissances"],
  ] as const) {
    for (const largeur of LARGEURS) {
      test(`${nom} à ${largeur} px`, async ({ page }) => {
        const lien = await premierLien(page, debut);
        test.skip(!lien, "aucun contenu en base");
        await verifier(page, lien as string, null, largeur, cle);
      });
    }
  }
});
