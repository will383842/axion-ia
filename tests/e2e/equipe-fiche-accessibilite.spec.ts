// ACCESSIBILITÉ DE LA FICHE APPORTEUR /fr/equipe/[slug] (lot P1-6), à 390 et 1280 px.
// DONNÉES ENTIÈREMENT FICTIVES sur une base d'essai — aucune requête vers la production.
//
//   graine : une fiche d'apporteur déjà « publie » (Odile, Lyon, 69), sans photo (avatar) ;
//   contrôles : axe (WCAG 2 A/AA, 2.1 A/AA, 2.2 AA ; impacts serious/critical bloquants), puis à la main :
//   un seul h1, titres sans saut de niveau, alt présent sur toute image non décorative, champs nommés.
//
// Pré-requis : serveur sur une base d'essai, `E2E_BASE_URL` posé. La page est en ISR : une fiche neuve
// est rendue à la première requête. Si la page ne répond pas 200, le test ÉCHOUE (jamais de saut muet) :
// un serveur qui lit une autre base que ce test est une faute de réglage, pas un cas à ignorer.
// Les deux largeurs tournent en série, dans un seul worker : une seule fiche semée, un seul nettoyage.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";

const prisma = new PrismaClient();

const PRENOM = "Odile";
const SLUG = "odile-a11y-lyon";
const CHEMIN = `/fr/equipe/${SLUG}`;
const ACCORD_V2 = "team-publication-apporteur-v2";

const texte = (n: number): string =>
  "Je rencontre des dirigeants de PME et je les aide à voir où l'IA leur fait gagner du temps. "
    .repeat(10)
    .slice(0, n);

let villeCreee = false;

/** Lit la fiche semée via le serveur : prouve qu'il lit la même base que ce test (sonde de démarrage). */
async function sonderServeur(page: Page): Promise<void> {
  const reponse = await page.request.get(CHEMIN);
  expect(
    reponse.status(),
    `sonde : le serveur (${process.env.E2E_BASE_URL ?? "baseURL"}) ne sert pas la fiche semée ; il lit probablement une autre base`,
  ).toBe(200);
}

async function semer(): Promise<void> {
  if (!(await prisma.city.findUnique({ where: { slug: "lyon" }, select: { id: true } }))) {
    await prisma.city.create({
      data: {
        slug: "lyon",
        name: "Lyon",
        population: 522_000,
        departmentCode: "69",
        departmentName: "Rhône",
        regionSlug: "auvergne-rhone-alpes",
        regionName: "Auvergne-Rhône-Alpes",
        inseeCode: "69123",
        latitude: 45.76,
        longitude: 4.84,
        populationTier: 1,
        priority: 1,
      },
    });
    villeCreee = true;
  }
  const maintenant = new Date();
  await prisma.teamMember.create({
    data: {
      slug: SLUG,
      category: "apporteur",
      status: "publie",
      publishedAt: maintenant,
      firstName: PRENOM,
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
      bioMd: texte(320),
      languages: ["français"],
      questionnaireVersion: "v2",
      categoryAnswers: {
        commun: { presenteeComme: "collaboratrice" },
        categorie: {
          etape_1_periode: "2009 – 2024",
          etape_1_texte: "Cheffe d'agence dans le négoce de matériaux, à Vénissieux",
          chemin_ia: texte(130),
        },
      },
      photoKind: "avatar",
      avatarSeed: "odile-a11y",
      photoAlt: "Portrait illustré d'Odile",
      citySlug: "lyon",
      departmentCode: "69",
      locationLabel: "Lyon (69)",
      afficherVille: true,
      latitude: 45.76,
      longitude: 4.84,
      publicationConsentAt: maintenant,
      publicationConsentVersion: ACCORD_V2,
      consentSource: "questionnaire",
    },
  });
}

async function nettoyer(): Promise<void> {
  await prisma.teamMemberEvent
    .deleteMany({ where: { member: { slug: SLUG } } })
    .catch(() => undefined);
  await prisma.teamMember.deleteMany({ where: { slug: SLUG } });
  // La ville n'est supprimée que si ce worker l'a créée ET qu'aucune autre fiche ne l'utilise.
  if (villeCreee) {
    const autres = await prisma.teamMember.count({ where: { citySlug: "lyon" } });
    if (autres === 0) await prisma.city.deleteMany({ where: { slug: "lyon" } });
    villeCreee = false;
  }
}

/** Contrôles de base faits à la main, en complément d'axe (qui ne teste pas tout). */
async function controlesDeBase(page: Page): Promise<void> {
  const h1 = await page.locator("h1").count();
  expect(h1, "un seul h1 sur la fiche").toBe(1);

  const niveaux = await page
    .locator("h1, h2, h3, h4, h5, h6")
    .evaluateAll((els) => els.map((e) => Number(e.tagName.slice(1))));
  niveaux.forEach((niveau, i) => {
    if (i === 0) return;
    expect(
      niveau - niveaux[i - 1]!,
      `saut de titre : h${niveaux[i - 1]} puis h${niveau}`,
    ).toBeLessThanOrEqual(1);
  });

  // Une image sans alt est une faute ; `alt=""` n'est admis que pour une image décorative
  // (aria-hidden, role=presentation|none), jamais pour une image qui porte l'information.
  const images = await page.locator("img").evaluateAll((els) =>
    els.map((e) => ({
      src: e.getAttribute("src") ?? "",
      alt: e.getAttribute("alt"),
      decorative:
        e.getAttribute("aria-hidden") === "true" ||
        ["presentation", "none"].includes(e.getAttribute("role") ?? ""),
    })),
  );
  // L'avatar semé doit exercer le chemin <img> ; sinon le contrôle d'alt passerait à vide.
  if (images.length === 0) {
    expect(
      await page.locator("[role=img], svg[aria-label]").count(),
      "ni <img> ni avatar nommé : le contrôle d'alt ne porte sur rien",
    ).toBeGreaterThan(0);
  }
  for (const img of images) {
    expect(img.alt, `alt absent sur ${img.src}`).not.toBeNull();
    if (!img.decorative) expect(img.alt!.trim(), `alt vide sur ${img.src}`).not.toBe("");
  }

  // Tout champ de saisie visible porte un nom accessible (label, aria-label ou aria-labelledby).
  const sansNom = await page
    .locator("input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea")
    .evaluateAll((els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .filter((e) => {
          const el = e as HTMLInputElement;
          return (
            !(el.labels && el.labels.length > 0) &&
            !el.getAttribute("aria-label") &&
            !el.getAttribute("aria-labelledby")
          );
        })
        .map((e) => e.outerHTML.slice(0, 120)),
    );
  expect(sansNom, "champs sans nom accessible").toEqual([]);
}

test.describe("accessibilité de la fiche apporteur", () => {
  // Série : fullyParallel enverrait 390 et 1280 dans deux workers qui sèmeraient et supprimeraient la même fiche.
  test.describe.configure({ mode: "serial", timeout: 120_000 });
  test.beforeAll(async () => {
    await nettoyer();
    await semer();
  });
  test.afterAll(async () => {
    await nettoyer();
    await prisma.$disconnect();
  });

  for (const largeur of [390, 1280]) {
    test(`fiche publiée à ${largeur} px : axe et contrôles de base`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largeur, height: largeur === 390 ? 844 : 900 });
      const reponse = await page.goto(CHEMIN, { waitUntil: "domcontentloaded" });
      expect(
        reponse?.status(),
        "fiche d'essai non servie : base non semée, autre base côté serveur, ou page en cache",
      ).toBe(200);
      await sonderServeur(page);
      await expect(page.locator("h1")).toBeVisible();

      const resultat = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const bloquantes = resultat.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      // Les violations moindres ne bloquent pas, mais elles laissent une trace dans le rapport.
      const moderees = resultat.violations.filter((v) => v.impact === "moderate");
      await testInfo.attach(`axe-moderate-${largeur}.json`, {
        body: JSON.stringify(
          moderees.map((v) => ({ id: v.id, nodes: v.nodes.length, aide: v.helpUrl })),
          null,
          2,
        ),
        contentType: "application/json",
      });
      expect(
        bloquantes.map((v) => `${v.id} (${v.impact}) : ${v.nodes.length} élément(s)`),
        "violations axe serious/critical",
      ).toEqual([]);

      await controlesDeBase(page);
    });
  }
});
