// QUESTIONNAIRE DE CADRAGE en ligne et ARRÊT DES RAPPELS du questionnaire avant audit, par lien personnel.
// Données fictives, base locale, aucun e-mail réel.
import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { attendreInteractif, exigerBaseLocale, ipDeDocumentation } from "../fixtures/equipe-jeton";
import { dans, JOUR, refuserLesCookies, Semis } from "../fixtures/semis-pages-a-jeton";
import { chiffrerParole, dechiffrerParole } from "../../../src/lib/chiffrer-parole";
import {
  jetonArretRelancesPreaudit,
  jetonPreaudit,
  jetonQuestionnaire,
} from "../../../src/server/visio/questionnaire-en-ligne/jeton";

const semis = new Semis();
const { prisma } = semis;
const INVALIDE = "Ce lien ne fonctionne plus";
const ouvrir = (page: Page, chemin: string) =>
  page.goto(`/questionnaire/${chemin}`, { waitUntil: "domcontentloaded" });

async function semerCadrage(statut: "copie" | "clos" = "copie") {
  const clientId = await semis.client();
  const projet = await prisma.projet.create({
    data: {
      numero: `AXI-PRJ-E2E-${randomUUID().slice(0, 8)}`,
      clientId,
      titre: "Projet fictif",
    },
    select: { id: true },
  });
  semis.aRetirer(() => prisma.projet.deleteMany({ where: { id: projet.id } }));
  const q = await prisma.questionnaireCadrage.create({
    data: {
      projetId: projet.id,
      clientId,
      version: 1,
      mode: "en_ligne",
      statut,
      genereLe: new Date(),
      questions: {
        create: ["Quel est votre métier ?", "Quels outils utilisez-vous ?"].map((texte, i) => ({
          ordre: i + 1,
          texte: chiffrerParole(texte),
          typeVise: "autre" as const,
        })),
      },
    },
    select: { id: true },
  });
  semis.aRetirer(() => prisma.questionnaireCadrage.deleteMany({ where: { id: q.id } }));
  return { id: q.id, jeton: jetonQuestionnaire(q.id)! };
}

/** De l'accueil à la relecture : répond à la première question, laisse la seconde vide. */
async function allerALaRelecture(page: Page, chemin: string, reponse: string) {
  await ouvrir(page, chemin);
  const commencer = page.getByRole("button", { name: "Commencer" });
  await attendreInteractif(commencer);
  await commencer.click();
  await page.locator(".questionnaire-js textarea").fill(reponse);
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByText("Question 2 sur 2")).toBeVisible();
  await page.getByRole("button", { name: "Relire" }).click();
  return page.getByRole("button", { name: "Envoyer mes réponses" });
}

test.describe("questionnaires du client par lien personnel", () => {
  test.describe.configure({ mode: "default", timeout: 90_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });
  test.beforeEach(({ context }) => refuserLesCookies(context));
  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(() => semis.nettoyer());

  test("réponses envoyées une fois : le second appareil lit « bien arrivées », rien n'est réécrit", async ({
    page,
    browser,
    baseURL,
  }) => {
    const { id, jeton } = await semerCadrage();
    const autreAppareil = await browser.newContext({
      baseURL: baseURL!,
      extraHTTPHeaders: ipDeDocumentation(),
    });
    const second = await autreAppareil.newPage();
    const envoyer = await allerALaRelecture(page, `${id}/${jeton}`, "Menuiserie fictive");
    const envoyerEncore = await allerALaRelecture(second, `${id}/${jeton}`, "Autre réponse");

    await envoyer.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Merci,\sc'est\sreçu/);
    await envoyerEncore.click();
    await expect(second.getByRole("heading", { level: 1 })).toContainText(/bien\sarrivées/);
    await autreAppareil.close();

    const q = await prisma.questionnaireCadrage.findUniqueOrThrow({
      where: { id },
      include: { questions: { orderBy: { ordre: "asc" } } },
    });
    expect(q.statut).toBe("reponse_recue");
    const reponses = q.questions.map((x) => (x.reponse ? dechiffrerParole(x.reponse) : null));
    expect(reponses.filter(Boolean)).toEqual(["Menuiserie fictive"]);
  });

  test("lien altéré, inconnu ou questionnaire clos : 404 et la même page neutre", async ({
    page,
  }) => {
    const ouvert = await semerCadrage();
    const clos = await semerCadrage("clos");
    const inconnu = randomUUID();
    const textes = new Set<string>();
    for (const chemin of [
      `${ouvert.id}/${clos.jeton}`,
      `${inconnu}/${jetonQuestionnaire(inconnu)}`,
      `${clos.id}/${clos.jeton}`,
      `${ouvert.id}/trop-court`,
    ]) {
      const r = await ouvrir(page, chemin);
      expect(r?.status(), chemin).toBe(404);
      const titre = page.getByRole("heading", { level: 1 });
      await expect(titre).toContainText(INVALIDE.slice(-9));
      textes.add(await titre.innerText());
      await expect(page.locator("textarea")).toHaveCount(0);
    }
    expect([...textes], "la page ne dit pas lequel des cas").toHaveLength(1);
  });

  test("rappels : l'ouverture n'arrête rien, le clic arrête une fois, un second clic ne réécrit rien", async ({
    page,
    context,
  }) => {
    const { id } = await prisma.questionnaireAvantAudit.create({
      data: {
        html: "<p>Questionnaire fictif</p>",
        ref: "essai-e2e",
        suivi: { create: { relancesDemandees: true } },
      },
      select: { id: true },
    });
    await prisma.questionnaireAvantAuditCourrier.create({
      data: {
        cle: `relance_1:${id}`,
        questionnaireId: id,
        nature: "relance_1",
        canal: "email",
        statut: "prevu",
        prevuLe: dans(30 * JOUR),
      },
    });
    semis.aRetirer(async () => {
      await prisma.questionnaireAvantAuditCourrier.deleteMany({ where: { questionnaireId: id } });
      await prisma.questionnaireAvantAuditSuivi.deleteMany({ where: { questionnaireId: id } });
      await prisma.questionnaireAvantAudit.deleteMany({ where: { id } });
    });
    const suivi = () =>
      prisma.questionnaireAvantAuditSuivi.findUniqueOrThrow({ where: { questionnaireId: id } });
    const chemin = `rappels/${id}/${jetonArretRelancesPreaudit(id)}`;
    const second = await context.newPage();
    await ouvrir(page, chemin);
    await ouvrir(second, chemin);
    expect((await suivi()).relancesArreteesLe, "le GET n'écrit rien").toBeNull();

    await page.getByRole("button", { name: "Ne plus recevoir de rappel" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/plus\sde\srappel/);
    await expect(page.getByRole("button", { name: "Ne plus recevoir de rappel" })).toHaveCount(0);
    const premier = await suivi();
    expect(premier).toMatchObject({ relancesArretMotif: "desinscription" });
    expect(premier.relancesArreteesLe).not.toBeNull();

    await second.getByRole("button", { name: "Ne plus recevoir de rappel" }).click();
    await expect(second).toHaveURL(/fait=1/);
    expect((await suivi()).relancesArreteesLe).toEqual(premier.relancesArreteesLe);
    const courriers = await prisma.questionnaireAvantAuditCourrier.findMany({
      where: { questionnaireId: id },
      orderBy: { nature: "asc" },
      select: { nature: true, statut: true },
    });
    expect(courriers).toEqual([
      { nature: "relance_1", statut: "annule" },
      { nature: "telegram_arret", statut: "prevu" },
    ]);
  });

  test("rappels : jeton faux, ou celui du questionnaire lui-même, 404 sans bouton", async ({
    page,
  }) => {
    const id = randomUUID();
    for (const jeton of ["A".repeat(43), jetonPreaudit(id)!]) {
      const r = await ouvrir(page, `rappels/${id}/${jeton}`);
      expect(r?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("button", { name: "Ne plus recevoir de rappel" })).toHaveCount(0);
    }
  });
});
