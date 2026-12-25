/**
 * CHAÎNE E-MAILS — accusé de déclaration, rappel des 10 jours et fin de réservation, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/chaine-emails-reservation-postgres.spec.ts
 *
 * Déclaration par la vraie action serveur, passage quotidien réel, départ par le vrai worker jusqu'au HTML et au texte.
 * Simulés : BullMQ, SMTP, réseau, en-têtes de la requête (`outillage-chaine-emails.ts`). Sans base jetable : SAUTÉ.
 */
// @vitest-environment node

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  baseJetable,
  couperLeReseau,
  demarrerWorker,
  faireLesDeparts,
  jobsPour,
  mailsPour,
  poserEnvironnement,
  viderLaFile,
} from "./outillage-chaine-emails";
import { creerSemence, dateAttendue, type Semence } from "./semence-chaine-emails";

vi.mock("bullmq", async () => (await import("./outillage-chaine-emails")).bullmqSimule());
vi.mock("@/server/queue/connection", async () =>
  (await import("./outillage-chaine-emails")).connexionSimulee(),
);
vi.mock("nodemailer", async () => (await import("./outillage-chaine-emails")).nodemailerSimule());
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
}));

const JOUR = 86_400_000;
const ACCUSE = "apporteur-declaration-accuse";
const J10 = "apporteur-reservation-j10";
const FIN = "apporteur-reservation-terminee";

describe.skipIf(!baseJetable)("chaîne e-mails de réservation sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let declaration: typeof import("@/features/apporteurs-reseau/declaration-entreprise");
  let emails: typeof import("@/features/apporteurs-reseau/emails-reservation");
  let passage: typeof import("@/features/apporteurs-reseau/passage-quotidien");
  let validation: typeof import("@/features/apporteurs-reseau/validation-rendez-vous");
  let semence: Semence;
  const apporteur = (signature?: object | null) => semence.apporteur(signature);
  const declarer = (a: { id: string }) => semence.declarer(a);

  const gabaritsPour = (email: string, gabarit: string) =>
    jobsPour(email).filter((j) => j.name === gabarit);
  const passer = (quand: number | Date) => passage.passerReseauApporteurs(new Date(quand));
  const partis = async (gabarit: string, email: string) =>
    (await faireLesDeparts())
      .filter((x) => x.gabarit === gabarit && x.mail.to === email)
      .map((x) => x.mail);

  beforeAll(async () => {
    poserEnvironnement();
    couperLeReseau();
    ({ prisma } = await import("@/lib/prisma"));
    semence = await creerSemence(prisma);
    declaration = await import("@/features/apporteurs-reseau/declaration-entreprise");
    emails = await import("@/features/apporteurs-reseau/emails-reservation");
    passage = await import("@/features/apporteurs-reseau/passage-quotidien");
    validation = await import("@/features/apporteurs-reseau/validation-rendez-vous");
    await demarrerWorker();
  });

  beforeEach(() => {
    viderLaFile();
    process.env["APPORTEURS_VALIDATION_RDV"] = "true";
    process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"] = "true";
    delete process.env["APPORTEURS_LIEN_RESERVATION_ENABLED"];
  });

  afterAll(async () => {
    if (!prisma) return;
    await semence.nettoyer();
    await prisma.$disconnect();
  });

  it("contrat en vigueur : UN accusé, au bon destinataire, prénom en clair, date de fin juste", async () => {
    const a = await apporteur();
    const autre = await apporteur();
    const p = await declarer(a);
    expect(gabaritsPour(a.email, ACCUSE)).toHaveLength(1);
    const [mail, ...reste] = await partis(ACCUSE, a.email);
    expect(reste).toHaveLength(0);
    const date = dateAttendue(p.recueAt);
    expect(mail!.subject).toContain(date);
    for (const corps of [mail!.html, mail!.text]) {
      expect(corps).toContain("Dominique");
      expect(corps).toContain(date);
      expect(corps).toContain(p.entreprise);
    }
    expect(mailsPour(autre.email)).toHaveLength(0);
    // Un second appel de l'émetteur ne double pas l'accusé (journal des e-mails).
    expect(await emails.envoyerAccuseDeclaration(p.id)).toBe(false);
    expect(jobsPour(a.email)).toHaveLength(0);
  });

  it("contrat sans version : dossier à l'étude, aucun accusé", async () => {
    const a = await apporteur({});
    const p = await declarer(a);
    expect(p.terme).toBeUndefined();
    expect((await declaration.lireDeclarationsDe(a.id)).map((d) => d.etat)).toEqual(["a_l_etude"]);
    expect(gabaritsPour(a.email, ACCUSE)).toHaveLength(0);
    await faireLesDeparts();
    expect(mailsPour(a.email)).toHaveLength(0);
  });

  it("rappel des 10 jours : pas avant, une seule fois sur deux passages", async () => {
    const a = await apporteur();
    const p = await declarer(a);
    await faireLesDeparts();
    const terme = p.terme!.getTime();
    await passer(terme - 11 * JOUR);
    expect(gabaritsPour(a.email, J10)).toHaveLength(0);
    await passer(terme - 9.5 * JOUR);
    await passer(terme - 9.5 * JOUR + 3_600_000);
    expect(gabaritsPour(a.email, J10)).toHaveLength(1);
    const [mail, ...reste] = await partis(J10, a.email);
    expect(reste).toHaveLength(0);
    expect(mail!.subject + mail!.text).toContain(p.entreprise);
    expect(mail!.text).toContain("Dominique");
    expect(mail!.text).toContain(dateAttendue(p.recueAt));
    // Un troisième passage, après le départ : toujours rien de plus.
    await passer(terme - 9 * JOUR);
    expect(gabaritsPour(a.email, J10)).toHaveLength(0);
  });

  it("fin de réservation : une seule fois sur deux passages", async () => {
    const a = await apporteur();
    const p = await declarer(a);
    await faireLesDeparts();
    const terme = p.terme!.getTime();
    await passer(terme + 3_600_000);
    await passer(terme + 7_200_000);
    expect(gabaritsPour(a.email, FIN)).toHaveLength(1);
    const [mail, ...reste] = await partis(FIN, a.email);
    expect(reste).toHaveLength(0);
    expect(mail!.subject + mail!.text).toContain(p.entreprise);
    expect(mail!.text).toContain("Dominique");
    await passer(terme + JOUR);
    expect(gabaritsPour(a.email, FIN)).toHaveLength(0);
  });

  it("présentation validée par un rendez-vous : ni rappel ni fin", async () => {
    const a = await apporteur();
    const p = await declarer(a);
    await faireLesDeparts();
    const v = await validation.validerParRendezVous({
      presentationId: p.id,
      source: "saisie",
      rendezVousCle: null,
      motif: "Rendez-vous d'essai tenu",
      prisAt: new Date(p.recueAt.getTime() + 1),
      tenuAt: new Date(p.recueAt.getTime() + 2),
      acteurId: semence.adminId,
    });
    expect(v, JSON.stringify(v)).toMatchObject({ ok: true });
    viderLaFile();
    const terme = p.terme!.getTime();
    await passer(terme - 9.5 * JOUR);
    await passer(terme + 3_600_000);
    expect(gabaritsPour(a.email, J10)).toHaveLength(0);
    expect(gabaritsPour(a.email, FIN)).toHaveLength(0);
  });

  it("au-delà du rattrapage (2 jours) : ni rappel en retard, ni fin ancienne à l'allumage", async () => {
    const a = await apporteur();
    const p = await declarer(a);
    await faireLesDeparts();
    const terme = p.terme!.getTime();
    await passer(terme - 7.9 * JOUR);
    expect(gabaritsPour(a.email, J10)).toHaveLength(0);
    // Échéance écrite interrupteur éteint, puis allumage trois jours après.
    delete process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"];
    await passer(terme + 3_600_000);
    process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"] = "true";
    await passer(terme + 3 * JOUR);
    expect(gabaritsPour(a.email, FIN)).toHaveLength(0);
    expect(
      (await prisma.presentationReservation.findUniqueOrThrow({ where: { presentationId: p.id } }))
        .echueAt,
    ).not.toBeNull();
  });

  it.each([undefined, "false", "1", "TRUE", "true "])(
    "interrupteur = %j : aucun accusé, rappel ni fin",
    async (valeur) => {
      if (valeur === undefined) delete process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"];
      else process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"] = valeur;
      const a = await apporteur();
      const p = await declarer(a);
      const terme = p.terme!.getTime();
      await passer(terme - 9.5 * JOUR);
      await passer(terme + 3_600_000);
      for (const g of [ACCUSE, J10, FIN]) expect(gabaritsPour(a.email, g)).toHaveLength(0);
    },
  );

  // Entre la mise en file et le départ. L'émetteur relit bien l'état À LA MISE EN FILE ; aucun lecteur n'est inscrit
  // dans `RELECTURES_AU_DEPART` pour ces trois gabarits.
  const RETRAITS = {
    écartée: (id: string) =>
      prisma.presentationEntreprise.update({ where: { id }, data: { statut: "deja_connue" } }),
    effacée: async (id: string) => {
      await prisma.presentationReservation.deleteMany({ where: { presentationId: id } });
      await prisma.presentationEtablissement.deleteMany({ where: { presentationId: id } });
      await prisma.presentationCoordonnees.deleteMany({ where: { presentationId: id } });
      await prisma.presentationEntreprise.delete({ where: { id } });
    },
  };
  for (const [cas, retirer] of Object.entries(RETRAITS)) {
    // DÉFAUT : l'accusé, le rappel et la fin partent alors que la présentation n'existe plus ou a été écartée.
    it.fails(`présentation ${cas} avant le départ : l'accusé ne part pas`, async () => {
      const a = await apporteur();
      const p = await declarer(a);
      await retirer(p.id);
      expect(await partis(ACCUSE, a.email)).toHaveLength(0);
    });

    it.fails(
      `présentation ${cas} avant le départ : le rappel des 10 jours ne part pas`,
      async () => {
        const a = await apporteur();
        const p = await declarer(a);
        await faireLesDeparts();
        await passer(p.terme!.getTime() - 9.5 * JOUR);
        await retirer(p.id);
        expect(await partis(J10, a.email)).toHaveLength(0);
      },
    );

    it.fails(`présentation ${cas} avant le départ : la fin ne part pas`, async () => {
      const a = await apporteur();
      const p = await declarer(a);
      await faireLesDeparts();
      await passer(p.terme!.getTime() + 3_600_000);
      await retirer(p.id);
      expect(await partis(FIN, a.email)).toHaveLength(0);
    });
  }
});
