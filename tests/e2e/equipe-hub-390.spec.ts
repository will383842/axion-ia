// Hub /fr/equipe à 390 px : aucun défilement horizontal, et la grille .om-g de la carte sur 2 colonnes.
// Un collaborateur publié est SEMÉ pour ce test (la base de CI est vide, la carte n'est tracée qu'avec au
// moins une fiche publiée) : le test échoue si la grille est absente. Données fictives, nettoyées à la fin.
// Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé (comme `equipe-publication`).
import { expect, test } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";

const prisma = new PrismaClient();
const SLUG = "hub390-carte-lyon";

test.describe("hub /fr/equipe à 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeAll(async () => {
    await prisma.teamMember.deleteMany({ where: { slug: SLUG } });
    const maintenant = new Date();
    await prisma.teamMember.create({
      data: {
        slug: SLUG,
        category: "apporteur",
        status: "publie",
        firstName: "Hubert",
        jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
        bioMd:
          "Je rencontre des dirigeants de PME et je les aide à voir où l'IA leur fait gagner du temps.",
        languages: ["français"],
        questionnaireVersion: "v2",
        departmentCode: "69",
        locationLabel: "Lyon (69)",
        afficherVille: true,
        latitude: 45.76,
        longitude: 4.84,
        publishedAt: maintenant,
        validatedAt: maintenant,
        publicationConsentAt: maintenant,
        publicationConsentVersion: "team-publication-apporteur-v2",
        consentSource: "questionnaire",
      },
    });
  });

  test.afterAll(async () => {
    await prisma.teamMember.deleteMany({ where: { slug: SLUG } });
    await prisma.$disconnect();
  });

  test("pas de défilement horizontal et .om-g sur 2 colonnes", async ({ page }) => {
    const reponse = await page.goto("/fr/equipe", { waitUntil: "domcontentloaded" });
    expect(reponse?.status()).toBe(200);

    // La grille DOIT exister : son absence fait échouer le test (jamais de sortie silencieuse).
    const grille = page.locator(".om-g").first();
    await expect(grille).toBeAttached();
    const colonnes = await grille.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length,
    );
    expect(colonnes).toBe(2);

    const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(largeur).toBeLessThanOrEqual(390);
  });
});
