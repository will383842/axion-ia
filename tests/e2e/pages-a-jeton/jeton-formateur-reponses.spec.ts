// ESPACE FORMATEUR : répondre à une proposition par le lien de l'e-mail, ouvrir SA formation et SON
// accompagnement, jamais ceux d'un autre. Données fictives, base locale, aucun e-mail réel.
import { expect, test, type Page } from "@playwright/test";

import { attendreInteractif, exigerBaseLocale, ipDeDocumentation } from "../fixtures/equipe-jeton";
import {
  altere,
  connecterFormateur,
  dans,
  jetonSignePerime,
  JOUR,
  refuserLesCookies,
  Semis,
} from "../fixtures/semis-pages-a-jeton";
import { signMagicToken } from "../../../src/lib/magic-token";

const ESPACE = "/fr/espace-formateur";
const semis = new Semis();
const { prisma } = semis;
const accepter = (p: Page) => p.getByRole("button", { name: /^J'accepte/ });
const ouvrir = (p: Page, chemin: string) =>
  p.goto(`${ESPACE}/${chemin}`, { waitUntil: "domcontentloaded" });

/** Formateur affecté à une session à venir, avec une proposition en attente. */
async function proposer(o: { echeance?: Date; statut?: "retiree" } = {}) {
  const formateur = await semis.formateur();
  const session = await semis.session({ decalage: 20, trainerId: formateur.id });
  await prisma.sessionFormateur.create({
    data: { sessionId: session.id, trainerId: formateur.id, role: "principal" },
  });
  const { id } = await prisma.missionFormateur.create({
    data: {
      sessionId: session.id,
      trainerId: formateur.id,
      statut: o.statut ?? "en_attente",
      echeanceReponseAt: o.echeance ?? dans(5 * JOUR),
    },
    select: { id: true },
  });
  semis.aRetirer(async () => {
    await prisma.missionFormateur.deleteMany({ where: { sessionId: session.id } });
    await prisma.sessionFormateur.deleteMany({ where: { sessionId: session.id } });
  });
  const jeton = await signMagicToken({ scope: "formateur_mission", resourceId: id, ttlMs: JOUR });
  return { id, jeton, formateur, session };
}

test.describe("espace formateur par lien personnel", () => {
  test.describe.configure({ mode: "default", timeout: 90_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });
  test.beforeEach(({ context }) => refuserLesCookies(context));
  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(() => semis.nettoyer());

  test("mission : acceptée par le lien ; un refus envoyé ensuite d'un autre onglet ne la défait pas", async ({
    page,
    context,
  }) => {
    const m = await proposer();
    const second = await context.newPage();
    for (const p of [page, second]) {
      await ouvrir(p, `mission/${m.jeton}`);
      await expect(p.locator("main")).toContainText(m.session.titre);
      await attendreInteractif(accepter(p));
    }
    await second.getByRole("button", { name: "Je refuse (motif demandé)" }).click();
    await second.getByLabel(/Motif du refus/).fill("Déjà engagé ailleurs ces jours-là");

    await accepter(page).dblclick();
    await expect(page.getByRole("status")).toContainText("Mission acceptée.");
    await second.getByRole("button", { name: "Confirmer le refus" }).click();
    await expect(
      second.getByRole("alert").filter({ hasText: "n'attend plus de réponse" }),
    ).toBeVisible();

    const missions = await prisma.missionFormateur.findMany({
      where: { sessionId: m.session.id },
    });
    expect(missions).toHaveLength(1);
    expect(missions[0]).toMatchObject({ statut: "acceptee", motifRefus: null });
    expect(await prisma.sessionFormateur.count({ where: { sessionId: m.session.id } })).toBe(1);
    await ouvrir(page, `mission/${m.jeton}`);
    await expect(accepter(page)).toHaveCount(0);
  });

  test("mission : lien périmé, altéré, délai dépassé ou proposition retirée, plus rien à accepter", async ({
    page,
  }) => {
    const depassee = await proposer({ echeance: dans(-60_000) });
    const retiree = await proposer({ statut: "retiree" });
    for (const [jeton, texte] of [
      [await jetonSignePerime("formateur_mission", retiree.id), "Ce lien n'est plus valide."],
      [altere(retiree.jeton), "Ce lien n'est plus valide."],
      [depassee.jeton, "Le délai de réponse est dépassé."],
      [retiree.jeton, "n'attend plus de réponse"],
    ] as const) {
      await ouvrir(page, `mission/${jeton}`);
      await expect(page.locator("main")).toContainText(texte);
      await expect(accepter(page)).toHaveCount(0);
    }
  });

  test("sa formation : la page s'ouvre, la mission s'accepte ; celle d'un autre reste introuvable", async ({
    page,
    context,
    baseURL,
  }) => {
    const mienne = await proposer();
    const autre = await proposer();
    await connecterFormateur(context, baseURL!, mienne.formateur.id);
    await ouvrir(page, `sessions/${mienne.session.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(mienne.session.titre);
    await attendreInteractif(accepter(page));
    await accepter(page).click();
    await expect(page.locator("main")).toContainText(/Mission acceptée/);
    expect(
      await prisma.missionFormateur.findUniqueOrThrow({ where: { id: mienne.id } }),
    ).toMatchObject({ statut: "acceptee" });

    await ouvrir(page, `sessions/${autre.session.id}`);
    await expect(page.locator("body")).not.toContainText(autre.session.titre);
    await expect(accepter(page)).toHaveCount(0);
  });

  test("son accompagnement : un compte rendu ajouté une fois ; celui d'un autre reste introuvable", async ({
    page,
    context,
    baseURL,
  }) => {
    const [moi, autre] = [await semis.formateur(), await semis.formateur()];
    const seance = async (trainerId: string, beneficiaireNom: string) => {
      const s = await prisma.coachingSession.create({
        data: {
          trainerId,
          beneficiaireNom,
          interventionSlug: "coaching-decouverte",
          dateSeance: dans(-JOUR),
        },
        select: { id: true },
      });
      semis.aRetirer(() => prisma.coachingSession.deleteMany({ where: { id: s.id } }));
      return s.id;
    };
    const mienne = await seance(moi.id, "Bénéficiaire Fictif");
    const sienne = await seance(autre.id, "Bénéficiaire Confidentiel");
    await connecterFormateur(context, baseURL!, moi.id);
    await ouvrir(page, `seances/${mienne}`);
    await expect(page.locator("main")).toContainText("Bénéficiaire Fictif");
    const onglet = page.getByRole("button", { name: "Comptes rendus" });
    await attendreInteractif(onglet);
    await onglet.click();
    await page.getByLabel("Date de la séance").fill("2026-12-01");
    await page.getByLabel("Objectifs de la séance").fill("Trier les demandes entrantes");
    await page.getByRole("button", { name: "Ajouter le compte rendu" }).dblclick();
    await expect(page.getByText("Aucun compte rendu.")).toHaveCount(0);
    const comptesRendus = await prisma.compteRenduSeance.findMany({
      where: { coachingSessionId: mienne },
    });
    expect(comptesRendus).toHaveLength(1);
    expect(comptesRendus[0]).toMatchObject({ objectifs: "Trier les demandes entrantes" });

    await ouvrir(page, `seances/${sienne}`);
    await expect(page.locator("body")).not.toContainText("Bénéficiaire Confidentiel");
    await expect(onglet).toHaveCount(0);
  });
});
