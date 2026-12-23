// CONSOLE « COLLABORATEURS » : qui y entre, et ce que crée « Nouvelle fiche ».
// DONNÉES ENTIÈREMENT FICTIVES, base locale, aucun envoi réel.
//
//   sans session → la connexion ; rôle de lecture → refus écrit, aucune fiche montrée ;
//   administrateur → une fiche créée reste un BROUILLON invisible, et sans accord écrit elle ne se publie pas.
//
// ⚠️ Pas de préfixe `equipe-` : il enverrait ce spec dans la tranche de `equipe-examen`, sur le même serveur. Une
// visite de la console met l'interrupteur de l'examen en cache 30 s (éteint), et `equipe-examen`, qui l'allume
// juste après, échouerait. Ici, la tranche 1 a son propre serveur et ne bascule pas cet interrupteur.
import { expect, test } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";
import { sauterSansBacASable } from "./apporteurs-ui/outillage/bac-a-sable";
import { compteAdmin } from "./apporteurs-ui/outillage/campagne";
import { ADMIN_PREFIX, loginAsAdmin } from "./fixtures/admin-auth";
import {
  PRESENTATION_FICTIVE,
  effacerFiche,
  exigerBaseLocale,
  lettres,
  semerFichePubliee,
} from "./fixtures/equipe-jeton";

sauterSansBacASable();

const prisma = new PrismaClient();
const BASE = `/fr/${ADMIN_PREFIX}/collaborateurs`;
const semees: string[] = [];

test.describe("console des collaborateurs", () => {
  test.describe.configure({ timeout: 300_000 });
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(async () => {
    for (const id of semees) await effacerFiche(prisma, id);
    await prisma.$disconnect();
  });

  test("sans session puis avec un rôle de lecture : aucune fiche n'est montrée", async ({
    page,
    request,
  }) => {
    const f = await semerFichePubliee(prisma);
    semees.push(f.id);
    // Jamais en ligne : la liste publique, en cache, ne doit pas la montrer aux autres specs.
    await prisma.teamMember.update({ where: { id: f.id }, data: { status: "brouillon" } });
    const chemins = [BASE, `${BASE}/nouveau`, `${BASE}/a-valider`, `${BASE}/${f.id}`];

    for (const chemin of chemins) {
      const r = await request.get(chemin);
      expect(r.url(), chemin).toContain(`/${ADMIN_PREFIX}/login`);
      expect(await r.text(), chemin).not.toContain(f.prenom);
    }

    const lecteur = compteAdmin("reader");
    await loginAsAdmin(page, {
      email: lecteur.email,
      password: lecteur.motDePasse,
      sansCachePartage: true,
    });
    for (const chemin of chemins) {
      await page.goto(chemin, { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { level: 1, name: "Cet écran ne vous est pas ouvert" }),
        chemin,
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("main"), chemin).not.toContainText(f.prenom);
      await expect(page.getByRole("button", { name: "Enregistrer" }), chemin).toHaveCount(0);
    }
  });

  test("nouvelle fiche : brouillon invisible au public, et pas de mise en ligne sans accord écrit", async ({
    page,
    request,
  }) => {
    await loginAsAdmin(page);
    await page.goto(`${BASE}/nouveau`, { waitUntil: "domcontentloaded" });
    const prenom = `E${lettres()}`;
    await page.getByLabel(/^Prénom/).fill(prenom);
    await page.getByLabel("Intitulé du rôle").fill("Rôle fictif de recette");
    await page.getByLabel(/^Présentation/).fill(PRESENTATION_FICTIVE);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page).toHaveURL(/\/collaborateurs\/[0-9a-f-]{36}$/, { timeout: 60_000 });

    const fiche = await prisma.teamMember.findFirstOrThrow({ where: { firstName: prenom } });
    semees.push(fiche.id);
    expect(fiche).toMatchObject({
      status: "brouillon",
      publicationConsentAt: null,
      publishedAt: null,
    });

    // Brouillon jamais mis en ligne : 404 sans redirection, et aucune ligne dans la liste.
    const publique = await request.get(`/fr/equipe/${fiche.slug}`, { maxRedirects: 0 });
    expect(publique.status()).toBe(404);
    expect(publique.headers()["location"] ?? "").toBe("");
    expect(await (await request.get("/fr/equipe")).text()).not.toContain(prenom);

    // Sans accord, pas de mise en ligne ; un accord coché sans note de preuve n'est pas enregistré.
    const publier = page.getByRole("button", { name: "Mettre en ligne", exact: true });
    await expect(publier).toBeDisabled();
    await page.getByLabel("Accord de publication de la page").check();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByLabel(/^Note de preuve/)).toBeVisible();
    await expect(page.locator("main").getByRole("alert").first()).toBeVisible({ timeout: 30_000 });
    expect(await prisma.teamMember.findUniqueOrThrow({ where: { id: fiche.id } })).toMatchObject({
      status: "brouillon",
      publicationConsentAt: null,
    });
  });
});
