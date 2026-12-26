// AVIS PAR LIEN PERSONNEL : client (`/fr/avis/donner`) et collaborateur (`/fr/avis/collaborateur`).
// Données fictives, base locale. Un avis déposé reste « en attente » : rien n'est publié par ces essais.
import { expect, test, type Page } from "@playwright/test";

import { attendreInteractif, exigerBaseLocale, ipDeDocumentation } from "../fixtures/equipe-jeton";
import {
  dans,
  jourCivil,
  JOUR,
  refuserLesCookies,
  Semis,
  sha256,
} from "../fixtures/semis-pages-a-jeton";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { signerInvitation, type PublicInvitation } from "../../../src/lib/reviews/jeton-invitation";

const semis = new Semis();
const { prisma } = semis;
const COMMENTAIRE =
  "Avis fictif : une journée claire, des exemples tirés de notre métier et un plan simple à suivre.";
const SEGMENT = { client: "donner", collaborateur: "collaborateur" } as const;

async function inviter(
  publicCible: PublicInvitation,
  o: { expireAt?: Date; revoqueeAt?: Date } = {},
): Promise<{ id: string; adresse: string }> {
  const expireAt = o.expireAt ?? dans(7 * JOUR);
  const email = `avis-${sha256(String(Math.random())).slice(0, 8)}@exemple.invalid`;
  const { id } = await prisma.reviewInvitation.create({
    data: {
      publicCible,
      motif: "manuel",
      role: publicCible === "collaborateur" ? "apporteur" : null,
      offre: publicCible === "client" ? "journee_ia" : null,
      emailEnc: encryptPii(email),
      emailHash: sha256(email),
      prenomEnc: encryptPii("Sacha"),
      dateExperience: jourCivil(-20),
      expireAt,
      revoqueeAt: o.revoqueeAt ?? null,
    },
    select: { id: true },
  });
  semis.aRetirer(async () => {
    await prisma.customerReview.deleteMany({ where: { invitationId: id } });
    await prisma.collaboratorReview.deleteMany({ where: { invitationId: id } });
    await prisma.reviewInvitation.deleteMany({ where: { id } });
  });
  const jeton = signerInvitation(id, Math.floor(expireAt.getTime() / 1000));
  return { id, adresse: `/fr/avis/${SEGMENT[publicCible]}/${id}/${jeton}` };
}

const bouton = (page: Page) => page.getByRole("button", { name: "Envoyer mon avis" });

async function remplir(page: Page, adresse: string, note: number): Promise<void> {
  await page.goto(adresse, { waitUntil: "domcontentloaded" });
  await attendreInteractif(bouton(page));
  await expect(page.locator('input[name="consent"]'), "aucun accord d'avance").not.toBeChecked();
  await page.locator(`label[for="note-${note}"]`).click();
  await page.locator('textarea[name="comment"]').fill(COMMENTAIRE);
  const prenom = page.locator('input[name="firstName"]:not([type="hidden"])');
  if (await prenom.count()) await prenom.fill("Sacha");
  await page.locator('input[name="lastName"]').fill("Essai");
  await page.locator('input[name="consent"]').check();
}

test.describe("avis par lien personnel", () => {
  test.describe.configure({ mode: "default", timeout: 90_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });
  test.beforeEach(({ context }) => refuserLesCookies(context));
  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(() => semis.nettoyer());

  for (const publicCible of ["client", "collaborateur"] as const) {
    test(`${publicCible} : un seul avis par lien, en attente de relecture, même depuis deux onglets`, async ({
      page,
      context,
    }) => {
      const { id, adresse } = await inviter(publicCible);
      const second = await context.newPage();
      await remplir(page, adresse, 5);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        /noindex/,
      );
      await remplir(second, adresse, 1);

      await bouton(page).click();
      await expect(page).toHaveURL(/merci=1/);
      await expect(page.locator("main")).toContainText("Votre avis est bien enregistré.");
      await bouton(second).click();
      await expect(second.getByRole("heading", { level: 1 })).toContainText(
        /déjà donné votre avis/,
      );

      const avis =
        publicCible === "client"
          ? await prisma.customerReview.findMany({ where: { invitationId: id } })
          : await prisma.collaboratorReview.findMany({ where: { invitationId: id } });
      expect(avis).toHaveLength(1);
      expect(avis[0]).toMatchObject({ status: "pending" });
      const a = avis[0]!;
      expect("rating" in a ? a.rating : a.note).toBe(5);
      const invitation = await prisma.reviewInvitation.findUniqueOrThrow({ where: { id } });
      expect(invitation.utiliseeAt).not.toBeNull();
    });

    test(`${publicCible} : lien expiré, retiré, altéré ou de l'autre public, aucun formulaire`, async ({
      page,
    }) => {
      const expire = await inviter(publicCible, { expireAt: dans(-60_000) });
      const retire = await inviter(publicCible, { revoqueeAt: dans(-60_000) });
      const autre = await inviter(publicCible === "client" ? "collaborateur" : "client");
      const [avant, apres] = [SEGMENT[publicCible], retire.adresse.slice(0, -2)];
      for (const [adresse, titre] of [
        [expire.adresse, "Ce lien a expiré"],
        [retire.adresse, "Ce lien n'est plus actif"],
        [apres, "Ce lien ne fonctionne pas"],
        [autre.adresse.replace(/avis\/\w+\//, `avis/${avant}/`), "Ce lien ne fonctionne pas"],
      ] as const) {
        await page.goto(adresse, { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { level: 1 }), adresse).toHaveText(titre);
        await expect(page.locator('textarea[name="comment"]')).toHaveCount(0);
      }
    });
  }
});
