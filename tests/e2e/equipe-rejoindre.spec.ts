// PAGE « REJOINDRE L'ÉQUIPE » (F3), COMME UN VRAI UTILISATEUR DANS UN NAVIGATEUR.
// DONNÉES ENTIÈREMENT FICTIVES. Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé
// (comme `equipe-publication.spec.ts`). L'interrupteur `equipe.page_rejoindre` est posé par le test
// puis RESTAURÉ ; l'ISR (1 h) est contournée par une attente active sur la page.
import { expect, test } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";

const prisma = new PrismaClient();
const CLE = "equipe.page_rejoindre";
const SLUGS = ["rejoindre-ana-e2e", "rejoindre-luc-e2e"];
const URL_PAGE = "/fr/devenir-commercial-ia";

let avant: { value: unknown } | null = null;

async function poser(actif: boolean): Promise<void> {
  const value = { actif, depuis: actif ? new Date().toISOString() : null };
  await prisma.siteSetting.upsert({
    where: { key: CLE },
    update: { value },
    create: { key: CLE, value },
  });
}

async function semerMembres(): Promise<void> {
  const maintenant = new Date();
  for (const [i, slug] of SLUGS.entries()) {
    await prisma.teamMember.create({
      data: {
        slug,
        category: "apporteur",
        status: "publie",
        firstName: i === 0 ? "AnaE2e" : "LucE2e",
        jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
        bioMd:
          "Je rencontre des dirigeants de PME et je les aide à voir où l'IA leur fait gagner du temps. ".repeat(
            4,
          ),
        languages: ["français"],
        questionnaireVersion: "v2",
        departmentCode: i === 0 ? "38" : "69",
        afficherVille: false,
        publishedAt: maintenant,
        publicationConsentAt: maintenant,
        photoKind: "avatar",
      },
    });
  }
}

async function nettoyer(): Promise<void> {
  await prisma.teamMember.deleteMany({ where: { slug: { in: SLUGS } } });
}

test.describe("page « Rejoindre l'équipe »", () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeAll(async () => {
    avant = await prisma.siteSetting.findUnique({ where: { key: CLE }, select: { value: true } });
    await nettoyer();
  });
  test.afterAll(async () => {
    await nettoyer();
    if (avant) {
      await prisma.siteSetting.update({
        where: { key: CLE },
        data: { value: avant.value as never },
      });
    } else {
      await prisma.siteSetting.deleteMany({ where: { key: CLE } });
    }
    await prisma.$disconnect();
  });

  test("interrupteur éteint : page actuelle inchangée", async ({ request }) => {
    await poser(false);
    const res = await request.get(URL_PAGE);
    expect(res.status()).toBe(200);
    expect(await res.text()).not.toContain("data-page-rejoindre");
  });

  test("allumé, aucun membre : toutes les régions sont libres, aucune personne", async ({
    page,
  }) => {
    await poser(true);
    await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Devenez apporteur d’affaires",
    );
    await expect(page.locator('[data-etat="libre"]')).toHaveCount(13);
    await expect(page.locator('[data-etat="present"]')).toHaveCount(0);
    await expect(page.getByText("toutes les régions sont ouvertes")).toBeVisible();
    await expect(
      page.getByText(
        "Plusieurs collaborateurs par région, sans exclusivité. Aucun frais d’entrée.",
        {
          exact: true,
        },
      ),
    ).toBeVisible();
  });

  test("le bouton mène à la réservation d'un échange", async ({ page }) => {
    await poser(true);
    await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
    const bouton = page.getByRole("link", { name: "Je veux devenir apporteur d’affaires" }).first();
    await expect(bouton).toHaveAttribute("href", /\/appel\/apporteur\?depuis=rejoindre/);
    await bouton.click();
    await expect(page).toHaveURL(/\/appel\/apporteur/);
  });

  test("deux membres en Auvergne-Rhône-Alpes : région « déjà présent », prénoms visibles", async ({
    page,
  }) => {
    await poser(true);
    await semerMembres();
    await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
    await expect(page.locator('[data-region="auvergne-rhone-alpes"]')).toHaveAttribute(
      "data-etat",
      "present",
    );
    await expect(page.getByText("AnaE2e")).toBeVisible();
    await expect(page.getByText("LucE2e")).toBeVisible();
  });

  for (const largeur of [320, 390, 1440]) {
    test(`pas de débordement horizontal à ${largeur} px`, async ({ page }) => {
      await poser(true);
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.goto(URL_PAGE, { waitUntil: "domcontentloaded" });
      const debordement = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(debordement).toBeLessThanOrEqual(0);
    });
  }
});
