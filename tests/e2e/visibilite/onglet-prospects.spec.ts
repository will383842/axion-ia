// Onglet « Prospects » de la console Visibilité (C7c) : état vide, puis état rempli par des
// données de test posées dans la table de configuration (instantané de la mesure du site).
// Le suivi des rendez-vous (PROSPECTS_ARRIVEE_ENABLED) reste éteint sur le banc : l'écran doit
// alors afficher « suivi pas encore allumé », jamais une erreur.
//
// Pré-requis : serveur sur une base SEMÉE (comme `visibilite-redirections-308`).
import { expect, test } from "@playwright/test";

import { PrismaClient } from "../../../prisma/generated/client/index.js";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "../fixtures/admin-auth";

const CLE = "seo:sources-site";
const prisma = new PrismaClient();
const URL_ONGLET = `/fr/${ADMIN_PREFIX}/content-gen/pilotage?onglet=prospects`;

test.describe.configure({ timeout: 300_000, mode: "serial" });

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function connecter(page: import("@playwright/test").Page) {
  try {
    await loginAsAdmin(page);
  } catch (e) {
    if (baseSemeeAttendue()) throw e;
    test.skip(true, "Base non semée : connexion admin impossible.");
  }
}

test.describe("Visibilité : onglet Prospects", () => {
  test("état vide : aucun instantané → « pas encore de relevé », suivi des rendez-vous pas allumé", async ({
    page,
  }) => {
    const avant = await prisma.contentGenConfig.findUnique({ where: { key: CLE } });
    await prisma.contentGenConfig.deleteMany({ where: { key: CLE } });
    try {
      await connecter(page);
      const r = await page.goto(URL_ONGLET);
      expect(r?.status()).toBeLessThan(400);
      const bloc = page.getByTestId("prospects");
      await expect(bloc).toBeVisible();
      await expect(bloc.getByText("Suivi pas encore allumé")).toBeVisible();
      await expect(bloc.getByText("Pas encore de relevé").first()).toBeVisible();
      // Jamais relevé n'est pas une panne : l'écran ne doit pas dire « pas pu être lue ».
      await expect(bloc.getByText("pas pu être lue")).toHaveCount(0);
    } finally {
      if (avant) {
        await prisma.contentGenConfig.create({
          data: { key: avant.key, value: avant.value as object, description: avant.description },
        });
      }
    }
  });

  test("état rempli : pages d'arrivée de test, petits nombres masqués", async ({ page }) => {
    const avant = await prisma.contentGenConfig.findUnique({ where: { key: CLE } });
    const ligne = (p: string, o: object) => ({
      page: p,
      google: 0,
      bing: 0,
      ia: 0,
      direct: 0,
      autres: 0,
      total: 0,
      versAppel: 0,
      ...o,
    });
    const valeur = {
      calculeLe: new Date().toISOString(),
      pagesArrivee28j: {
        statut: "ok",
        pages: [
          ligne("/fr/e2e-prospects-grande", { google: 40, total: 40, versAppel: 0 }),
          ligne("/fr/e2e-prospects-rare", { bing: 2, total: 2, versAppel: 0 }),
        ],
      },
    };
    await prisma.contentGenConfig.upsert({
      where: { key: CLE },
      update: { value: valeur },
      create: { key: CLE, value: valeur, description: "e2e Prospects" },
    });
    try {
      await connecter(page);
      await page.goto(URL_ONGLET);
      const bloc = page.getByTestId("prospects");
      await expect(bloc.getByText("/fr/e2e-prospects-grande").first()).toBeVisible();
      await expect(bloc.getByText("moins de 3").first()).toBeVisible();
      await expect(bloc.getByText("Suivi pas encore allumé")).toBeVisible();
    } finally {
      if (avant) {
        await prisma.contentGenConfig.update({
          where: { key: CLE },
          data: { value: avant.value as object },
        });
      } else {
        await prisma.contentGenConfig.deleteMany({ where: { key: CLE } });
      }
    }
  });
});
