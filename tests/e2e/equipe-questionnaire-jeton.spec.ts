// QUESTIONNAIRE D'UN COLLABORATEUR PAR LIEN PERSONNEL (`/fr/equipe/questionnaire/<jeton>`), sans compte.
// DONNÉES ENTIÈREMENT FICTIVES, base locale, aucun envoi réel.
//
//   envoi complet  → la fiche existe « à valider », JAMAIS en ligne, et le lien ne sert qu'une fois ;
//   sans l'accord de publication → refusé PAR LE SERVEUR, la saisie reste à l'écran, le lien reste valable ;
//   lien expiré, révoqué, déjà utilisé, inconnu ou mal formé → le même message, sans formulaire.
import { expect, test, type Page } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";
import {
  PRESENTATION_FICTIVE,
  attendreInteractif,
  effacerFiche,
  exigerBaseLocale,
  exigerConfirmation,
  ipDeDocumentation,
  jetonNeuf,
  lettres,
  semerInvitation,
} from "./fixtures/equipe-jeton";

const prisma = new PrismaClient();
const invitations: string[] = [];

async function inviter(options: Parameters<typeof semerInvitation>[1] = {}) {
  const i = await semerInvitation(prisma, options);
  invitations.push(i.id);
  return i;
}

const adresse = (jeton: string): string => `/fr/equipe/questionnaire/${jeton}`;

async function remplir(page: Page, prenom: string): Promise<void> {
  await attendreInteractif(page.getByRole("button", { name: "Envoyer mes réponses" }));
  await page.locator("#q-prenom").fill(prenom);
  await page.locator("#q-lieu").fill("Rhône");
  await page.locator("#q-intitule").fill("Je fais connaître Axion-IA.com aux dirigeants");
  await page.locator("#q-presentation").fill(PRESENTATION_FICTIVE);
  await page.locator("#q-apport").fill("Un premier échange simple, avec un exemple concret.");
  await page.locator("#q-langues").fill("français, italien");
  // Les questions propres à la catégorie changent avec le questionnaire : on remplit celles qui sont exigées.
  const exigees = page.locator('textarea[name^="cat_"][required]');
  const combien = await exigees.count();
  expect(combien, "le questionnaire doit poser des questions propres au métier").toBeGreaterThan(0);
  for (let i = 0; i < combien; i += 1) {
    await exigees.nth(i).fill("Réponse fictive : dix ans auprès d'entreprises du bâtiment.");
  }
  await page.locator('[name="attestation"]').check();
}

const envoyer = (page: Page) => page.getByRole("button", { name: "Envoyer mes réponses" }).click();

test.describe("questionnaire d'un collaborateur par lien personnel", () => {
  test.describe.configure({ timeout: 120_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });

  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(async () => {
    const reponses = await prisma.teamQuestionnaireSubmission.findMany({
      where: { inviteId: { in: invitations } },
      select: { memberId: true },
    });
    for (const { memberId } of reponses) await effacerFiche(prisma, memberId);
    await prisma.teamQuestionnaireInvite.deleteMany({ where: { id: { in: invitations } } });
    await prisma.$disconnect();
  });

  test("envoi complet : la fiche attend la relecture, rien n'est en ligne, le lien ne sert qu'une fois", async ({
    page,
    request,
  }) => {
    const { id, jeton } = await inviter();
    const prenom = `E${lettres()}`;
    await page.goto(adresse(jeton), { waitUntil: "domcontentloaded" });

    // Page privée : jamais indexée, et le jeton de l'adresse ne part dans aucun en-tête Referer.
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    // Aucun accord n'est coché d'avance.
    await expect(page.locator('input[type="checkbox"]:checked')).toHaveCount(0);

    await remplir(page, prenom);
    await page.locator('[name="consent_publication"]').check();
    await envoyer(page);
    await exigerConfirmation(page, "Merci, votre fiche sera relue avant sa mise en ligne.");

    const reponse = await prisma.teamQuestionnaireSubmission.findFirstOrThrow({
      where: { inviteId: id },
      include: { member: true, invite: true },
    });
    expect(reponse.invite.usedAt, "le lien est consommé").not.toBeNull();
    expect(reponse.member).toMatchObject({
      status: "a_valider",
      firstName: prenom,
      category: "apporteur",
      languages: ["français", "italien"],
      publishedAt: null,
      // Cases laissées vides : aucun accord inventé.
      photoConsentAt: null,
      linkedinConsentAt: null,
      showOnMap: false,
    });
    expect(reponse.member.publicationConsentAt).not.toBeNull();

    // Rien n'est public avant la relecture : l'adresse n'a jamais été en ligne, elle répond 404.
    const publique = await request.get(`/fr/equipe/${reponse.member.slug}`, { maxRedirects: 0 });
    expect(publique.status()).toBe(404);
    expect(publique.headers()["location"] ?? "").toBe("");

    // Second passage par le même lien : plus de formulaire.
    await page.goto(adresse(jeton), { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce lien n'est plus valable.");
    await expect(page.locator("#q-prenom")).toHaveCount(0);
  });

  test("sans accord de publication : le serveur refuse, la saisie reste, le lien reste valable", async ({
    page,
  }) => {
    const { id, jeton } = await inviter();
    const prenom = `E${lettres()}`;
    await page.goto(adresse(jeton), { waitUntil: "domcontentloaded" });
    await remplir(page, prenom);

    // Le navigateur bloque déjà l'envoi ; on lève SON contrôle pour prouver celui du serveur.
    const accord = page.locator('[name="consent_publication"]');
    await expect(accord).toHaveAttribute("required", "");
    await page
      .locator("form", { has: accord })
      .evaluate((f: HTMLFormElement) => (f.noValidate = true));
    await envoyer(page);
    await expect(
      page.getByRole("alert").filter({ hasText: "Certaines réponses sont incomplètes" }),
    ).toBeVisible({ timeout: 30_000 });

    await expect(page.locator("#q-prenom")).toHaveValue(prenom);
    await expect(page.locator("#q-presentation")).toHaveValue(PRESENTATION_FICTIVE);
    expect(await prisma.teamQuestionnaireSubmission.count({ where: { inviteId: id } })).toBe(0);
    expect(await prisma.teamMember.count({ where: { firstName: prenom } })).toBe(0);
    const invitation = await prisma.teamQuestionnaireInvite.findUniqueOrThrow({ where: { id } });
    expect(invitation.usedAt).toBeNull();
  });

  test("lien expiré, révoqué, utilisé, inconnu ou mal formé : un seul message, qui ne dit pas lequel", async ({
    page,
  }) => {
    const liens = {
      expiré: (await inviter({ expiree: true })).jeton,
      révoqué: (await inviter({ revoquee: true })).jeton,
      utilisé: (await inviter({ utilisee: true })).jeton,
      inconnu: jetonNeuf(),
      "mal formé": "trop-court",
    };
    const textes = new Set<string>();
    for (const [cas, jeton] of Object.entries(liens)) {
      await page.goto(adresse(jeton), { waitUntil: "domcontentloaded" });
      const alerte = page
        .getByRole("alert")
        .filter({ has: page.getByRole("heading", { name: "Ce lien n'est plus valable." }) });
      await expect(alerte, cas).toBeVisible();
      await expect(page.locator("#q-prenom"), cas).toHaveCount(0);
      textes.add(await alerte.innerText());
    }
    expect([...textes], "le message ne doit pas distinguer les cas").toHaveLength(1);
  });
});
