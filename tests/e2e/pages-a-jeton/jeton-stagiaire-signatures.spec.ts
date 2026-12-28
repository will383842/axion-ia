// PORTAIL PAR JETON, SANS CONNEXION : émarger, confirmer sa présence, donner l'avis de l'entreprise, signer
// une pièce. Données fictives, base locale. Les signatures passent par la voie « sans tracer » (clavier), la
// seule qui n'écrit aucune image : aucun stockage externe n'est nécessaire.
import { expect, test, type Page } from "@playwright/test";

import { attendreInteractif, exigerBaseLocale, ipDeDocumentation } from "../fixtures/equipe-jeton";
import { signMagicToken } from "../../../src/lib/magic-token";
import {
  altere,
  dans,
  jetonSignePerime,
  JOUR,
  refuserLesCookies,
  Semis,
  sha256,
  type Inscription,
} from "../fixtures/semis-pages-a-jeton";

const semis = new Semis();
const { prisma } = semis;
const ouvrir = (page: Page, chemin: string) =>
  page.goto(`/fr/portail/${chemin}`, { waitUntil: "domcontentloaded" });

/** Session d'hier, avec un formateur (son nom figure sur la feuille). */
async function inscriptionPassee(): Promise<Inscription & { jour: Date }> {
  const formateur = await semis.formateur("salarie");
  const session = await semis.session({ decalage: -1, trainerId: formateur.id });
  return { ...(await semis.inscrire(session)), jour: session.jour };
}

test.describe("pages à jeton du portail", () => {
  test.describe.configure({ mode: "default", timeout: 90_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });
  test.beforeEach(({ context }) => refuserLesCookies(context));

  test.beforeAll(async () => {
    exigerBaseLocale();
    await semis.allumerEnEssai("presence");
  });
  test.afterAll(() => semis.nettoyer());

  async function lienEmargement(
    enrollmentId: string,
    o: { expire?: boolean; revoque?: boolean } = {},
  ): Promise<string> {
    const jeton = await signMagicToken({
      scope: "emargement",
      resourceId: enrollmentId,
      ttlMs: JOUR,
    });
    await prisma.emargementToken.create({
      data: {
        contexteType: "collectif",
        enrollmentId,
        tokenHash: sha256(jeton),
        expiresAt: dans(o.expire ? -60_000 : JOUR),
        revokedAt: o.revoque ? dans(-60_000) : null,
      },
    });
    return jeton;
  }

  test("émarger : la demi-journée se signe une fois, même depuis deux onglets", async ({
    page,
    context,
  }) => {
    const i = await inscriptionPassee();
    const creneau = await prisma.presenceCreneau.create({
      data: {
        enrollmentId: i.enrollmentId,
        date: i.jour,
        demiJournee: "matin",
        libelle: "Matin",
        dureePrevueMinutes: 210,
        source: "emargement_presentiel",
      },
      select: { id: true },
    });
    const jeton = await lienEmargement(i.enrollmentId);
    const second = await context.newPage();
    const preparer = async (p: Page) => {
      await ouvrir(p, `emarger/${jeton}`);
      await expect(p.getByRole("status")).toHaveText("1 demi-journée à signer.");
      // Une seule demi-journée à signer : elle est ouverte d'avance, sans bouton « Signer » à cliquer.
      await expect(p.getByRole("button", { name: "Signer", exact: true })).toHaveCount(0);
      const sansTracer = p.getByRole("button", {
        name: "Je préfère signer sans tracer (clavier)",
      });
      await attendreInteractif(sansTracer);
      await sansTracer.click();
      await p.getByRole("checkbox").check();
      await p.getByLabel("Saisissez vos prénom et nom").fill(`${i.prenom} ${i.nom}`);
      return p.getByRole("button", { name: "Valider ma signature" });
    };
    const valider = await preparer(page);
    const validerEncore = await preparer(second);

    await valider.click();
    await expect(page.getByText("Signée", { exact: true })).toBeVisible();
    await validerEncore.click();
    await expect(second.getByText("Cette demi-journée a déjà été signée.")).toBeVisible();

    const signatures = await prisma.emargementSignature.findMany({
      where: { creneauId: creneau.id },
    });
    expect(signatures).toHaveLength(1);
    expect(signatures[0]).toMatchObject({
      methode: "confirmation_accessible",
      signataireNom: `${i.prenom} ${i.nom}`,
    });
    const present = await prisma.presenceCreneau.findUniqueOrThrow({ where: { id: creneau.id } });
    expect(present).toMatchObject({ present: true, dureeRealiseeMinutes: 210 });
  });

  test("émarger : lien expiré, révoqué ou altéré, un écran clair et aucun bouton", async ({
    page,
  }) => {
    const i = await inscriptionPassee();
    const expire = await lienEmargement(i.enrollmentId, { expire: true });
    const cas = [
      [expire, "Ce lien a expiré"],
      [await jetonSignePerime("emargement"), "Ce lien a expiré"],
      [await lienEmargement(i.enrollmentId, { revoque: true }), "Ce lien a été désactivé"],
      [altere(expire), "Ce lien ne permet pas d’accéder à la feuille"],
    ] as const;
    for (const [jeton, titre] of cas) {
      await ouvrir(page, `emarger/${jeton}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(titre);
      await expect(page.getByRole("button", { name: "Signer" })).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(i.nom);
    }
  });

  test("présence : ouvrir n'écrit rien, répondre deux fois pareil n'ajoute rien, changer d'avis se garde", async ({
    page,
  }) => {
    const i = await semis.inscrire(await semis.session({ decalage: 10, essai: true }));
    await prisma.remiseRetour.create({
      data: {
        sessionId: i.sessionId,
        enrollmentId: i.enrollmentId,
        nature: "remise",
        destinataire: "stagiaire",
        canal: "email",
        objet: "presence_confirmation",
      },
    });
    const reponses = () =>
      prisma.remiseRetour.findMany({
        where: { enrollmentId: i.enrollmentId, nature: "reponse" },
        orderBy: { survenuLe: "asc" },
        select: { objet: true },
      });
    const jeton = await signMagicToken({
      scope: "presence_confirmation",
      resourceId: i.enrollmentId,
      ttlMs: JOUR,
    });
    await ouvrir(page, `presence/${jeton}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Serez-vous présent(e) ?");
    expect(await reponses(), "le GET n'écrit rien").toEqual([]);

    for (let n = 0; n < 2; n += 1) {
      await page.getByRole("button", { name: "Je serai présent(e)" }).click();
      await expect(page.getByRole("status")).toContainText("vous serez présent(e)");
    }
    expect(await reponses()).toEqual([{ objet: "presence_confirmation:oui" }]);

    await page.getByRole("button", { name: "Je ne pourrai pas venir" }).click();
    await expect(page.getByRole("status")).toContainText("vous ne pourrez pas venir");
    expect(await reponses()).toHaveLength(2);
  });

  test("présence : lien périmé, altéré ou session commencée, aucun bouton", async ({ page }) => {
    const passee = await semis.inscrire(await semis.session({ decalage: -1, essai: true }));
    const commencee = await signMagicToken({
      scope: "presence_confirmation",
      resourceId: passee.enrollmentId,
      ttlMs: JOUR,
    });
    for (const [jeton, titre] of [
      [await jetonSignePerime("presence_confirmation"), "Lien invalide ou expiré"],
      [altere(commencee), "Lien invalide ou expiré"],
      [commencee, "La formation a commencé"],
    ] as const) {
      await ouvrir(page, `presence/${jeton}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(titre);
      await expect(page.locator("form button")).toHaveCount(0);
    }
  });

  test("enquête de l'entreprise : une réponse, une appréciation ; le second onglet est refusé", async ({
    page,
    context,
  }) => {
    const i = await inscriptionPassee();
    const { id, jeton } = await semis.questionnaire(i.enrollmentId, "satisfaction_entreprise");
    const second = await context.newPage();
    for (const [p, note] of [
      [page, "5 : Très satisfait"],
      [second, "1 : Très insatisfait"],
    ] as const) {
      await ouvrir(p, `enquete/${jeton}`);
      const choix = p.getByLabel(note);
      await attendreInteractif(choix);
      await choix.check();
    }
    await page.getByRole("button", { name: "Envoyer notre avis" }).click();
    await expect(page.getByRole("heading", { name: "Merci !" })).toBeVisible();
    await second.getByRole("button", { name: "Envoyer notre avis" }).click();
    await expect(
      second.getByRole("alert").filter({ hasText: "déjà été renseignée" }),
    ).toBeVisible();

    expect(await prisma.questionnaire.findUniqueOrThrow({ where: { id } })).toMatchObject({
      noteGlobale: 5,
    });
    expect(
      await prisma.appreciation.count({
        where: { enrollmentId: i.enrollmentId, source: "entreprise" },
      }),
    ).toBe(1);
    await ouvrir(page, `enquete/${jeton}`);
    await expect(page.getByRole("heading", { name: "Déjà renseignée, merci !" })).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
  });

  test("enquête : jeton inconnu ou d'un questionnaire de stagiaire, page introuvable", async ({
    page,
  }) => {
    const i = await inscriptionPassee();
    const stagiaire = await semis.questionnaire(i.enrollmentId, "satisfaction_chaud");
    for (const jeton of ["f".repeat(64), stagiaire.jeton]) {
      await ouvrir(page, `enquete/${jeton}`);
      await expect(page.getByText("Ce lien n’est plus valide")).toBeVisible();
      await expect(page.getByRole("radio")).toHaveCount(0);
    }
  });

  test("signer une convention : une signature scellée, le second onglet lit « déjà signée »", async ({
    page,
    context,
  }) => {
    const i = await inscriptionPassee();
    const { jeton, documentId } = await conventionASigner(i.sessionId);
    const second = await context.newPage();
    const preparer = async (p: Page) => {
      await ouvrir(p, `signer/${jeton}`);
      const signer = p.getByRole("button", { name: "Signer la convention de formation" });
      await attendreInteractif(signer);
      await expect(signer).toBeDisabled();
      await p.getByRole("button", { name: "Je préfère signer sans tracer (clavier)" }).click();
      await p.getByRole("checkbox").check();
      return signer;
    };
    const signer = await preparer(page);
    const signerEncore = await preparer(second);
    await signer.click();
    await expect(page.getByText("a bien été enregistrée")).toBeVisible();
    await signerEncore.click();
    await expect(second.getByRole("alert").filter({ hasText: "déjà" })).toBeVisible();

    const signatures = await prisma.documentSignature.findMany({
      where: { documentGenereId: documentId },
    });
    expect(signatures).toHaveLength(1);
    expect(signatures[0]).toMatchObject({
      partie: "client",
      signataireNom: "Dominique Essai",
      methode: "confirmation_accessible",
    });
    await ouvrir(page, `signer/${jeton}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Vous avez déjà signé cette pièce",
    );
  });

  test("signer : lien expiré, révoqué ou altéré, rien n'est montré de la pièce", async ({
    page,
  }) => {
    const i = await inscriptionPassee();
    const expire = await conventionASigner(i.sessionId, { expiresAt: dans(-60_000) });
    const revoque = await conventionASigner(i.sessionId, { revokedAt: dans(-60_000) });
    for (const [jeton, titre] of [
      [expire.jeton, "Ce lien a expiré"],
      [await jetonSignePerime("document_signature"), "Ce lien a expiré"],
      [revoque.jeton, "Ce lien a été désactivé"],
      [altere(revoque.jeton), "Lien invalide"],
    ] as const) {
      await ouvrir(page, `signer/${jeton}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(titre);
      await expect(page.locator("body")).not.toContainText("Dominique Essai");
      await expect(page.getByRole("button", { name: /^Signer/ })).toHaveCount(0);
    }
  });

  async function conventionASigner(
    sessionId: string,
    o: { expiresAt?: Date; revokedAt?: Date } = {},
  ): Promise<{ jeton: string; documentId: string }> {
    const marque = sha256(`${sessionId}${Math.random()}`);
    const { id: documentId } = await prisma.documentGenere.create({
      data: {
        type: "convention",
        numero: `AXI-DOC-E2E-${marque.slice(0, 8)}`,
        hashSha256: marque,
        sessionId,
        clientId: await semis.client(),
        statutSignature: "en_attente",
        suppressionPrevueAt: dans(3650 * JOUR),
      },
      select: { id: true },
    });
    semis.aRetirer(async () => {
      await prisma.documentSignature.deleteMany({ where: { documentGenereId: documentId } });
      await prisma.documentSignatureToken.deleteMany({ where: { documentGenereId: documentId } });
      await prisma.documentGenere.deleteMany({ where: { id: documentId } });
    });
    const jeton = await signMagicToken({
      scope: "document_signature",
      resourceId: documentId,
      ttlMs: JOUR,
    });
    await prisma.documentSignatureToken.create({
      data: {
        documentGenereId: documentId,
        partie: "client",
        tokenHash: sha256(jeton),
        signataireNom: "Dominique Essai",
        signataireEmail: "dominique@exemple.invalid",
        signataireQualite: "Direction",
        expiresAt: o.expiresAt ?? dans(JOUR),
        revokedAt: o.revokedAt ?? null,
      },
    });
    return { jeton, documentId };
  }
});
