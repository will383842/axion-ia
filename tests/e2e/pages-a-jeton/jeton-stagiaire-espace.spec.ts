// PORTAIL STAGIAIRE : demander un accès, ouvrir le lien, parcourir « Mon espace », agir une seule fois.
// Données fictives, base locale, aucun e-mail réel (aucun worker ne tourne). Le parcours nominal du lien
// d'accès est dans `qualiopi/parcours/06-stagiaire-mobile.spec.ts` : ici, les liens REFUSÉS et les actions.
import { expect, test } from "@playwright/test";

import { PORTAIL_COOKIE_NAME } from "../../../src/server/portail/routes";
import { attendreInteractif, exigerBaseLocale, ipDeDocumentation } from "../fixtures/equipe-jeton";
import {
  connecterStagiaire,
  dans,
  JOUR,
  refuserLesCookies,
  Semis,
  type Inscription,
} from "../fixtures/semis-pages-a-jeton";

const ESPACE = "/fr/portail/mon-espace";
const semis = new Semis();
let personne: Inscription;

test.describe("portail stagiaire par lien personnel", () => {
  // Un seul worker : l'interrupteur « pédagogie » posé ici ne doit pas être retiré pendant qu'un autre test le lit.
  test.describe.configure({ mode: "default", timeout: 90_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });
  test.beforeEach(({ context }) => refuserLesCookies(context));

  test.beforeAll(async () => {
    exigerBaseLocale();
    await semis.allumerEnEssai("pedagogie");
    personne = await semis.inscrire(await semis.session({ decalage: -2, essai: true }));
  });
  test.afterAll(() => semis.nettoyer());

  test("demander un accès : même réponse pour une adresse connue ou inconnue, un seul accès créé", async ({
    page,
  }) => {
    const { prisma } = semis;
    const compter = () => prisma.portailAcces.count({ where: { traineeId: personne.traineeId } });
    const reponses = new Set<string>();
    const avant = await compter();
    // L'accès est créé APRÈS la réponse. L'adresse inconnue passe donc en premier : un accès qu'elle
    // créerait à tort, même en retard, fausserait le compte final.
    for (const email of ["inconnu-du-portail@exemple.invalid", personne.email]) {
      await page.goto("/fr/portail/demander-acces", { waitUntil: "domcontentloaded" });
      const bouton = page.getByRole("button", { name: "Recevoir mon lien d'accès" });
      await attendreInteractif(bouton);
      await page.getByLabel("Votre adresse e-mail").fill(email);
      await bouton.dblclick();
      const retour = page.getByRole("status").filter({ hasText: "Demande enregistrée" });
      await expect(retour).toBeVisible();
      reponses.add(await retour.innerText());
    }
    await expect.poll(compter, { timeout: 15_000 }).toBe(avant + 1);
    // Le double clic pourrait en créer un second un instant plus tard.
    await page.waitForTimeout(1_000);
    expect(await compter(), "un seul accès créé").toBe(avant + 1);
    expect([...reponses], "la réponse ne dit pas si l'adresse existe").toHaveLength(1);
  });

  test("lien d'accès inconnu, expiré ou révoqué : aucun cookie, écran « lien hors service » avec une issue", async ({
    page,
    request,
  }) => {
    const liens = {
      inconnu: "0".repeat(64),
      expiré: await semis.acces(personne.traineeId, { expire: true }),
      révoqué: await semis.acces(personne.traineeId, { revoque: true }),
    };
    for (const [cas, jeton] of Object.entries(liens)) {
      const r = await request.get(`/fr/portail/acces/${jeton}`, { maxRedirects: 0 });
      expect(r.status(), cas).toBe(302);
      expect(new URL(r.headers()["location"] ?? "").pathname, cas).toBe(
        "/fr/portail/acces-invalide",
      );
      expect(r.headers()["set-cookie"] ?? "", cas).not.toContain("portail_session");
    }
    await page.goto("/fr/portail/acces-invalide", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce lien ne fonctionne plus");
    await page.getByRole("link", { name: "Recevoir un nouveau lien" }).click();
    await expect(page).toHaveURL(/\/fr\/portail\/demander-acces$/);
  });

  test("« Quitter » ferme la session : la copie du cookie est refusée, le lien ouvre toujours", async ({
    page,
    context,
  }) => {
    const lien = await semis.acces(personne.traineeId);
    const cookie = async () =>
      (await context.cookies()).find((c) => c.name === PORTAIL_COOKIE_NAME);
    // La redirection vise l'adresse canonique du site (`SITE_URL`), qui est la production en CI : la suivre
    // ferait quitter le serveur mesuré. On la lit sans la suivre ; `page.request` partage les cookies de la page.
    const ouvrirLeLien = async () => {
      const r = await page.request.get(`/fr/portail/acces/${lien}`, { maxRedirects: 0 });
      expect(r.status()).toBe(302);
      expect(new URL(r.headers()["location"] ?? "").pathname).toBe(ESPACE);
      await page.goto(ESPACE, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        `Bonjour ${personne.prenom}`,
      );
    };

    await ouvrirLeLien();
    const copie = await cookie();
    expect(copie?.value, "le cookie porte une session, pas le lien").toMatch(/^s\./);

    const quitter = page.getByRole("button", { name: "Se déconnecter" }).first();
    await attendreInteractif(quitter);
    await quitter.click();
    await expect.poll(cookie).toBeUndefined();
    // Le bouton mène ensuite à l'accueil : attendre la fin de ce trajet avant d'en lancer un autre.
    await expect(page).toHaveURL(/\/fr\/?$/);

    await context.addCookies([copie!]);
    await page.goto(ESPACE, { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(/expiré/);
    await expect(page.locator("body")).not.toContainText(personne.nom);

    await ouvrirLeLien();
  });

  test("les cinq pages de l'espace s'ouvrent avec un accès valable, et se ferment avec un accès périmé", async ({
    page,
    context,
    baseURL,
  }) => {
    await connecterStagiaire(context, baseURL!, await semis.acces(personne.traineeId));
    const pages = {
      "": `Bonjour ${personne.prenom}`,
      "/formations": "Mes formations",
      "/documents": "Mes documents",
      "/supports": "Mes supports",
      "/mon-compte": "Mon compte",
    };
    for (const [chemin, titre] of Object.entries(pages)) {
      const r = await page.goto(`${ESPACE}${chemin}`, { waitUntil: "domcontentloaded" });
      expect(r?.status(), chemin).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }), chemin).toHaveText(titre);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        /noindex/,
      );
    }
    await page.goto(`${ESPACE}/formations`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: personne.titre })).toBeVisible();

    await connecterStagiaire(
      context,
      baseURL!,
      await semis.acces(personne.traineeId, { expire: true }),
    );
    for (const chemin of Object.keys(pages)) {
      await page.goto(`${ESPACE}${chemin}`, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body"), chemin).toContainText(/expiré/);
      await expect(page.locator("body"), chemin).not.toContainText(personne.nom);
    }
  });

  test("questionnaire de satisfaction : enregistré une fois, il ne se propose plus", async ({
    page,
    context,
    baseURL,
  }) => {
    const { id } = await semis.questionnaire(personne.enrollmentId, "satisfaction_chaud");
    await connecterStagiaire(context, baseURL!, await semis.acces(personne.traineeId));
    await page.goto(ESPACE, { waitUntil: "domcontentloaded" });
    const envoyer = page.getByRole("button", { name: "Envoyer mon évaluation" });
    await attendreInteractif(envoyer);
    await page.getByRole("button", { name: "Note 4 sur 5" }).click();
    await page.getByLabel("Commentaire (facultatif)").fill("Exercices utiles, rythme adapté.");
    await envoyer.dblclick();
    await expect(page.getByText("Merci pour votre retour.")).toBeVisible();

    const q = await semis.prisma.questionnaire.findUniqueOrThrow({ where: { id } });
    expect(q).toMatchObject({ noteGlobale: 4, origineReponse: "stagiaire" });
    expect(q.reponduAt).not.toBeNull();
    expect(
      await semis.prisma.appreciation.count({ where: { enrollmentId: personne.enrollmentId } }),
      "une seule appréciation versée au registre",
    ).toBe(1);

    await page.goto(ESPACE, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Vous êtes à jour")).toBeVisible();
    await expect(envoyer).toHaveCount(0);
  });

  test("mes supports : un support remis une seule fois, fermé à une autre personne et sans accès", async ({
    page,
    context,
    baseURL,
    playwright,
  }) => {
    const { prisma } = semis;
    const support = await prisma.supportFormation.create({
      data: {
        formationId: await semis.formation(),
        type: "memo",
        titre: "Mémo fictif",
        statut: "genere",
        pdfKey: "essai/memo-fictif.pdf",
        generatedAt: dans(-3 * JOUR),
      },
      select: { id: true },
    });
    semis.aRetirer(() => prisma.supportFormation.deleteMany({ where: { id: support.id } }));

    await connecterStagiaire(context, baseURL!, await semis.acces(personne.traineeId));
    for (let i = 0; i < 2; i += 1) {
      await page.goto(`${ESPACE}/supports`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("link", { name: "Ouvrir" })).toHaveAttribute(
        "href",
        `${ESPACE}/supports/${support.id}`,
      );
    }
    expect(
      await prisma.remiseRetour.count({
        where: { enrollmentId: personne.enrollmentId, nature: "remise" },
      }),
    ).toBe(1);

    // Une personne sans lien avec la formation, puis sans accès du tout : jamais le fichier.
    const autre = await semis.inscrire(await semis.session({ decalage: -2 }));
    const adresse = `${ESPACE}/supports/${support.id}`;
    await connecterStagiaire(context, baseURL!, await semis.acces(autre.traineeId));
    const refusee = await page.request.get(adresse, { maxRedirects: 0 });
    expect(refusee.status()).toBe(404);
    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    const fermee = await anonyme.get(adresse, { maxRedirects: 0 });
    expect([307, 401]).toContain(fermee.status());
    await anonyme.dispose();
  });

  test("mon compte : la demande d'accès aux données est enregistrée", async ({
    page,
    context,
    baseURL,
  }) => {
    await connecterStagiaire(context, baseURL!, await semis.acces(personne.traineeId));
    await page.goto(`${ESPACE}/mon-compte`, { waitUntil: "domcontentloaded" });
    const demander = page.getByRole("button", { name: "Demander l’accès à mes données" });
    await attendreInteractif(demander);
    await demander.dblclick();
    await expect(page.getByText("a bien été enregistrée")).toBeVisible();
    expect(await semis.prisma.rgpdDemande.count({ where: { traineeId: personne.traineeId } })).toBe(
      1,
    );
  });
});
