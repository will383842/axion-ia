// LA VIE D'UNE CANDIDATURE, comme la vit une personne : elle dépose, la console la lit, elle efface.
// DONNÉES ENTIÈREMENT FICTIVES, base locale, aucun envoi réel.
//
//   · `/fr/carrieres/candidature-spontanee` : envoi sans CV → une ligne chiffrée en base, lisible en console ;
//   · `/fr/candidature/supprimer?token=…` : OUVRIR le lien n'efface rien, le bouton efface, le lien est mort ;
//   · dossier d'apporteur (9 écrans) : le parcours ENTIER jusqu'à « C'est envoyé » (l'écran 1 seul est couvert
//     par `capture-ecran-1.spec.ts`).
//
// ⚠️ `PII_ENCRYPTION_KEY` et `AUTH_SECRET` identiques à ceux du serveur (empreinte d'e-mail, jeton signé).
import { expect, test, type Page } from "@playwright/test";

import { PrismaClient } from "../../../prisma/generated/client/index.js";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { signEffacementCandidatureToken } from "../../../src/server/vivier/token";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "../fixtures/admin-auth";
import {
  attendreInteractif,
  exigerBaseLocale,
  ipDeDocumentation,
  lettres,
} from "../fixtures/equipe-jeton";

const prisma = new PrismaClient();
const POSTE = "Assistance de recette (fictif)";
const emails: string[] = [];

const emailNeuf = (court: string): string => {
  const e = `${court}-${lettres()}@exemple-test.invalid`;
  emails.push(e);
  return e;
};

const candidatureDe = (email: string) =>
  prisma.jobApplication.findMany({ where: { emailHash: hashEmailForLookup(email) } });

async function deposer(page: Page, email: string, nom: string): Promise<string> {
  await page.goto("/fr/carrieres/candidature-spontanee", { waitUntil: "domcontentloaded" });
  await attendreInteractif(page.locator("#posteVise"));
  await page.locator("#posteVise").fill(POSTE);
  await page.locator("#firstName").fill("Recette");
  await page.locator("#lastName").fill(nom);
  await page.locator("#email").fill(email);
  await page.locator("#phone").fill("0639980001");
  await page.locator("#city").fill("Lyon");
  const formulaire = page.locator("form", { has: page.locator("#posteVise") });
  // Première case : l'accord exigé. La seconde (vivier) est facultative et reste décochée.
  await formulaire.locator('input[type="checkbox"]').first().check();
  await formulaire.locator('button[type="submit"]').click();
  await expect(page.getByRole("status").filter({ hasText: "Candidature envoyée" })).toBeVisible({
    timeout: 30_000,
  });
  const lignes = await candidatureDe(email);
  expect(lignes, "un envoi = une candidature").toHaveLength(1);
  return lignes[0]!.id;
}

test.describe("une candidature, du dépôt à l'effacement", () => {
  test.describe.configure({ timeout: 300_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });

  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(async () => {
    const empreintes = emails.map((e) => hashEmailForLookup(e)!);
    await prisma.jobApplication.deleteMany({ where: { emailHash: { in: empreintes } } });
    await prisma.submission.deleteMany({ where: { contactEmailHash: { in: empreintes } } });
    await prisma.$disconnect();
  });

  test("dépôt sans CV, lecture en console, puis effacement par le lien : ouvrir n'efface rien, confirmer efface", async ({
    page,
  }) => {
    const email = emailNeuf("depot");
    const nom = `Depot${lettres()}`;
    const id = await deposer(page, email, nom);

    const ligne = await prisma.jobApplication.findUniqueOrThrow({ where: { id } });
    expect(ligne).toMatchObject({ offerId: null, offerTitleSnap: POSTE, cvStoragePath: null });
    // Aucune donnée personnelle en clair dans la ligne.
    const brut = JSON.stringify(ligne);
    expect(brut).not.toContain(email);
    expect(brut).not.toContain(nom);

    try {
      await loginAsAdmin(page);
    } catch (e) {
      if (baseSemeeAttendue()) throw e;
      test.skip(true, "Base non semée : connexion admin impossible.");
    }
    await page.goto(`/fr/${ADMIN_PREFIX}/contacts/candidatures/${id}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator("main")).toContainText(nom, { timeout: 60_000 });
    await expect(page.locator("main")).toContainText(POSTE);

    // ── Effacement par le candidat ──
    const jeton = await signEffacementCandidatureToken(id);
    const lien = (t: string) => `/fr/candidature/supprimer?token=${encodeURIComponent(t)}`;
    const existe = async () => (await prisma.jobApplication.count({ where: { id } })) === 1;
    const bouton = page.getByRole("button", { name: "Supprimer définitivement ma candidature" });

    // Jeton falsifié : aucun bouton, et rien ne dit qu'un dossier existe.
    const [charge, signature] = jeton.split(".") as [string, string];
    const faux = `${charge}.${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;
    await page.goto(lien(faux), { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Ce lien n’est pas ou plus utilisable.")).toBeVisible();
    await expect(page.getByText(POSTE)).toHaveCount(0);
    await expect(bouton).toHaveCount(0);

    // Vrai lien : une messagerie qui l'ouvre toute seule ne doit rien effacer.
    await page.goto(lien(jeton), { waitUntil: "domcontentloaded" });
    // Le poste est écrit deux fois (ordinateur, téléphone) : une seule copie se voit à la fois.
    await expect(page.getByText(POSTE).filter({ visible: true })).toHaveCount(1);
    expect(await existe(), "ouvrir le lien ne doit rien effacer").toBe(true);

    await bouton.click();
    await expect(page).toHaveURL(/\/fr\/candidature\/supprimer\?fait=1$/);
    await expect(page.getByText("Votre dossier de candidature est effacé.")).toBeVisible();
    expect(await existe()).toBe(false);

    await page.goto(lien(jeton), { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Ce lien n’est pas ou plus utilisable.")).toBeVisible();
    await expect(bouton).toHaveCount(0);
  });

  test("dossier d'apporteur : les neuf écrans jusqu'à « C'est envoyé », et le dossier est en base", async ({
    page,
  }) => {
    const email = emailNeuf("dossier");
    await page.goto("/fr/devenir-commercial-ia/candidature", { waitUntil: "domcontentloaded" });
    const commencer = page.getByRole("button", { name: /je commence/i });
    await attendreInteractif(commencer);
    await commencer.click();

    const etape = async (n: number) =>
      expect(
        page.getByRole("progressbar", { name: `Progression : étape ${n} sur 9` }),
      ).toBeVisible();
    // La dernière étape porte un autre libellé : on vise le bouton d'envoi du formulaire, pas son texte.
    const formulaire = page.locator("form", { has: page.getByRole("progressbar") });
    const continuer = () => formulaire.locator('button[type="submit"]').click();
    const choisir = (groupe: string, libelle: string) =>
      page
        .locator("label", { has: page.locator(`input[name="${groupe}"]`) })
        .filter({ hasText: libelle })
        .first()
        .click();

    await etape(1);
    await page.locator("#ca-prenom").fill("Recette");
    await page.locator("#ca-nom").fill("Dossier");
    await page.locator("#ca-email").fill(email);
    await page.locator("#ca-telephone").fill("0639980002");
    await page.locator("#ca-ville").fill("Lyon");
    await page.locator("#ca-cp").fill("69003");
    await page.locator('[name="consent"]').check();
    await continuer();

    await etape(2);
    await choisir("b2b", "Non");
    await continuer();

    await etape(3);
    await page.locator('input[id^="exp-"][id$="-entreprise"]').fill("Atelier Fictif");
    await page.locator('input[id^="exp-"][id$="-ville"]').fill("Lyon");
    await page.locator('input[id^="exp-"][id$="-poste"]').fill("Responsable d'atelier");
    await page.locator('select[id$="-debut-mois"]').selectOption({ index: 1 });
    await page.locator('select[id$="-debut-annee"]').selectOption({ index: 3 });
    await page.getByLabel("C’est mon activité en cours").check();
    await continuer();

    await etape(4);
    await choisir("ia", "Non");
    await continuer();

    await etape(5);
    await choisir("informatique", "Non");
    await continuer();

    await etape(6);
    await choisir("zone-mobile", "Peu importe, je suis mobile");
    await choisir("deplacement", "");
    await continuer();

    // Écran 7 : une présentation trop courte n'avance pas.
    await etape(7);
    await page.locator("#ca-pitch").fill("Trop court.");
    await continuer();
    await etape(7);
    await page
      .locator("#ca-pitch")
      .fill(
        "J'aime rencontrer des dirigeants et comprendre leur métier avant de parler. ".repeat(3),
      );
    await continuer();

    await etape(8);
    await continuer();

    await etape(9);
    // Année suivante : jamais une date passée, quel que soit le jour où le test tourne.
    await page.locator("#ca-dispo-mois").selectOption({ index: 1 });
    await page.locator("#ca-dispo-annee").selectOption(String(new Date().getFullYear() + 1));
    await continuer();

    await expect(page.getByRole("status").filter({ hasText: "C’est envoyé" })).toBeVisible({
      timeout: 30_000,
    });

    const lignes = await prisma.submission.findMany({
      where: { contactEmailHash: hashEmailForLookup(email) },
      select: { details: true },
    });
    // L'écran 1 laisse sa propre ligne (« premier contact ») : seul le dossier complet porte `candidature`.
    const complets = lignes.filter(
      (l) => (l.details as { candidature?: object }).candidature !== undefined,
    );
    expect(complets, "un seul dossier complet").toHaveLength(1);
    expect(complets[0]!.details).toMatchObject({
      candidature: { ville: "Lyon", codePostal: "69003", b2b: { dejaVendu: false } },
    });
  });
});
