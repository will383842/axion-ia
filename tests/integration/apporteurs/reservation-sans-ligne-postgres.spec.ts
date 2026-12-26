/**
 * Entreprise en attente SANS ligne de réservation, contre un VRAI Postgres et à DEUX apporteurs signés en 2.6 : l'un a
 * un avenant 2.13 en vigueur, l'autre non. Une réservation Calendly confirmée arrive pour chacune.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm test:integration tests/integration/apporteurs/reservation-sans-ligne-postgres.spec.ts
 *
 * Aucun e-mail (`envoyer` et les alertes sont remplacés). Sans base jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/envois", async (orig) => ({
  ...(await orig<object>()),
  envoyer: vi.fn(async () => "envoye"),
}));
const alertes = vi.hoisted(() => [] as Array<{ code: string; cibleId: string }>);
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: { code: string; cibleId: string }) => {
    alertes.push(a);
    return true;
  }),
}));
vi.mock("@/server/queue/queues", async (orig) => ({
  ...(await orig<object>()),
  enqueueEmail: vi.fn(async () => ({ enqueued: false })),
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url || process.env["NODE_ENV"] === "production") return false;
  try {
    const u = new URL(url);
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(u.pathname) || u.pathname === "/axion_ia_ci")
    );
  } catch {
    return false;
  }
})();

const JOUR = 86_400_000;
const PRISE = new Date();
const dans = (n: number) => new Date(PRISE.getTime() + n * JOUR);

describe.skipIf(!jetable)("réservation d'une entreprise sans ligne, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let proposer: typeof import("@/features/apporteurs-reseau/rapprochement-rendez-vous").proposerPourRendezVous;
  let validation: typeof import("@/features/apporteurs-reseau/validation-rendez-vous");
  let passer: typeof import("@/features/apporteurs-reseau/passage-quotidien").passerReseauApporteurs;
  let confirmer: typeof import("@/features/apporteurs-reseau/presentations").confirmerPresentation;
  let ouvertes: typeof import("@/features/apporteurs-reseau/requetes-console").lireReservationsOuvertes;
  let regles: typeof import("@/features/apporteurs-reseau/regles");
  let pii: typeof import("@/lib/pii-crypto");
  let empreinte: (e: string) => string | null;
  const ACTEUR = randomUUID();
  const apporteurs: string[] = [];
  const presentations: string[] = [];
  const evenements: string[] = [];

  beforeAll(async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    validation = await import("@/features/apporteurs-reseau/validation-rendez-vous");
    ({ passerReseauApporteurs: passer } =
      await import("@/features/apporteurs-reseau/passage-quotidien"));
    ({ confirmerPresentation: confirmer } =
      await import("@/features/apporteurs-reseau/presentations"));
    ({ lireReservationsOuvertes: ouvertes } =
      await import("@/features/apporteurs-reseau/requetes-console"));
    regles = await import("@/features/apporteurs-reseau/regles");
    ({ hashEmailForLookup: empreinte } = await import("@/lib/security/email-hash"));
    ({ proposerPourRendezVous: proposer } =
      await import("@/features/apporteurs-reseau/rapprochement-rendez-vous"));
    await prisma.adminUser.create({
      data: {
        id: ACTEUR,
        name: "Essai",
        email: `essai-${ACTEUR}@reseau.example`,
        passwordHash: "x",
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    const presentationId = { in: presentations };
    await prisma.propositionRendezVousPresentation.deleteMany({ where: { presentationId } });
    await prisma.presentationReservation.deleteMany({ where: { presentationId } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: presentationId } });
    await prisma.calendlyEvent.deleteMany({ where: { id: { in: evenements } } });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.activityLog.deleteMany({ where: { adminUserId: ACTEUR } });
    await prisma.adminUser.deleteMany({ where: { id: ACTEUR } });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  interface Options {
    /** Jours depuis la déclaration, la prise de contact, et l'enregistrement de l'avenant. */
    declaree?: number;
    contactee?: number;
    avenantLe?: Date;
    /** Quand le rendez-vous a été réservé (et reçu par l'outil). */
    reserveLe?: Date;
    /** Adresse grand public : l'outil propose, une personne décide. */
    grandPublic?: boolean;
  }
  async function dossier(siren: string, avecAvenant: boolean, o: Options = {}) {
    const court = randomUUID().slice(0, 8);
    const personne = o.grandPublic
      ? `direction-${court}@${["gmail", "com"].join(".")}`
      : `direction@societe-${court}.example`;
    const reserveLe = o.reserveLe ?? PRISE;
    const courriel = `apporteur-${court}@reseau-${court}.example`;
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Test")!,
        nom: pii.encryptPii("Essai")!,
        email: pii.encryptPii(courriel)!,
        emailHash: empreinte(courriel)!,
        statut: "signe",
        signeParSocieteAt: dans(-200),
        signatureApporteur: { version: "2.6", nom: "Test Essai" },
      },
      select: { id: true },
    });
    apporteurs.push(a.id);
    if (avecAvenant)
      await prisma.apporteurAvenant.create({
        data: {
          apporteurId: a.id,
          numero: 1,
          versionCible: "2.13",
          versionDepart: "2.6",
          texteAvenant: "essai",
          texteAvenantSha256: "a".repeat(64),
          texteContratSha256: "b".repeat(64),
          statut: "enregistre",
          enregistreAt: o.avenantLe ?? dans(-5),
        },
      });
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: a.id,
        siren,
        statut: "reservee",
        denomination: "Entreprise fictive",
        personneNom: pii.encryptPii("Personne")!,
        personneEmail: pii.encryptPii(personne)!,
        personneEmailHash: empreinte(personne)!,
        recueAt: dans(-(o.declaree ?? 26)),
        contactEnvoyeAt: dans(-(o.contactee ?? 25)),
      },
      select: { id: true },
    });
    presentations.push(p.id);
    const ev = await prisma.calendlyEvent.create({
      data: {
        eventTypeName: "Essai",
        eventTypeSlug: "essai",
        startTime: dans(20),
        enrichedAt: PRISE,
        capturedAt: reserveLe,
        rawPayload: {
          _refreshedAt: PRISE.toISOString(),
          invitee: {
            email: personne,
            created_at: reserveLe.toISOString(),
            questions_and_answers: [],
          },
        },
      },
      select: { id: true },
    });
    evenements.push(ev.id);
    return { presentation: p.id, evenement: ev.id };
  }

  it("avec l'avenant : six mois depuis la réservation ; sans lui : rien ne change", async () => {
    const a = await dossier("601000041", true);
    const b = await dossier("601000058", false);
    // Deux arrivées simultanées du même rendez-vous (site et worker) : une seule validation.
    await Promise.all([
      proposer({ calendlyEventId: a.evenement }),
      proposer({ calendlyEventId: a.evenement }),
    ]);
    expect(await proposer({ calendlyEventId: b.evenement })).toBe(0);

    const lire = (id: string) =>
      prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id },
        select: {
          statut: true,
          confirmeeAt: true,
          confirmationTacite: true,
          protegeeJusquAt: true,
        },
      });
    expect(await lire(a.presentation)).toEqual({
      statut: "confirmee",
      confirmeeAt: PRISE,
      confirmationTacite: false,
      protegeeJusquAt: regles.ajouterMois(PRISE, 6),
    });
    const lignes = await prisma.presentationReservation.findMany({
      where: { presentationId: { in: [a.presentation, b.presentation] } },
    });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      presentationId: a.presentation,
      regle: "reservation",
      rendezVousPrisAt: PRISE,
      validationSource: "calendly",
      valideeParId: "systeme:reservation",
      echueAt: null,
    });
    expect(await lire(b.presentation)).toMatchObject({ statut: "reservee", protegeeJusquAt: null });
    expect(
      await prisma.activityLog.count({
        where: { targetId: a.presentation, action: "presentation.validee_par_rendez_vous" },
      }),
    ).toBe(1);
  });

  const lireDossier = (id: string) =>
    prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id },
      select: { statut: true, confirmationTacite: true, protegeeJusquAt: true, recueAt: true },
    });
  const propositionDe = (presentationId: string) =>
    prisma.propositionRendezVousPresentation.findFirst({ where: { presentationId } });
  const valider = async (presentationId: string, maintenant: Date) => {
    const p = (await propositionDe(presentationId))!;
    return validation.validerParRendezVous(
      {
        presentationId,
        rendezVousCle: p.rendezVousCle,
        propositionId: p.id,
        tenuAt: p.rendezVousAt ?? p.prisAt,
        source: "calendly",
        acteurId: ACTEUR,
      },
      maintenant,
    );
  };

  it("décision tardive : le silence attend, puis six mois depuis la réservation ; sans avenant, il confirme", async () => {
    const a = await dossier("601000066", true, { grandPublic: true });
    const sans = await dossier("601000074", false, { grandPublic: true });
    expect(await proposer({ calendlyEventId: a.evenement })).toBe(1);
    expect((await ouvertes()).map((x) => x.presentationId)).toContain(a.presentation);
    expect((await ouvertes()).map((x) => x.presentationId)).not.toContain(sans.presentation);

    const apres = dans(10); // la date du silence est passée de cinq jours
    await passer(apres);
    expect(await lireDossier(a.presentation)).toMatchObject({ statut: "reservee" });
    expect(alertes).toContainEqual(
      expect.objectContaining({ code: "apporteur_rdv_a_decider", cibleId: a.presentation }),
    );
    const temoin = await lireDossier(sans.presentation);
    expect(temoin).toMatchObject({
      statut: "confirmee",
      confirmationTacite: true,
      protegeeJusquAt: regles.ajouterMois(temoin.recueAt, 6),
    });
    expect(await confirmer(a.presentation, PRISE, apres)).toMatchObject({ ok: false });

    // Décision et passage au même instant : la décision gagne toujours.
    const [r] = await Promise.all([valider(a.presentation, apres), passer(apres)]);
    expect(r).toMatchObject({ ok: true });
    expect(await lireDossier(a.presentation)).toMatchObject({
      statut: "confirmee",
      confirmationTacite: false,
      protegeeJusquAt: regles.ajouterMois(PRISE, 6),
    });
  });

  it("proposition écartée : le silence reprend, avec ses dates d'origine", async () => {
    const a = await dossier("601000082", true, { grandPublic: true });
    await proposer({ calendlyEventId: a.evenement });
    await validation.ecarterProposition((await propositionDe(a.presentation))!.id, ACTEUR, "Essai");
    await passer(dans(10));
    const p = await lireDossier(a.presentation);
    expect(p).toMatchObject({
      statut: "confirmee",
      confirmationTacite: true,
      protegeeJusquAt: regles.ajouterMois(p.recueAt, 6),
    });
  });

  it("réservé le matin de la notification : repris au passage suivant, avant le silence", async () => {
    const { dateEffetAvenant } = await import("@/features/apporteurs-reseau/regle-attribution");
    const notifie = dans(-3);
    const effet = dateEffetAvenant({ statut: "enregistre", enregistreAt: notifie })!;
    const matin = new Date((effet.getTime() + notifie.getTime()) / 2);
    const a = await dossier("601000090", true, { avenantLe: notifie, reserveLe: matin });
    expect(await propositionDe(a.presentation)).toBeNull();
    await passer(dans(10));
    expect(await lireDossier(a.presentation)).toMatchObject({
      statut: "confirmee",
      confirmationTacite: false,
      protegeeJusquAt: regles.ajouterMois(matin, 6),
    });
  });

  it("rendez-vous reçu après la confirmation par le silence : l'équipe est alertée, rien ne change", async () => {
    const a = await dossier("601000108", true, {
      avenantLe: dans(-20),
      declaree: 40,
      contactee: 39,
      reserveLe: dans(-12),
    });
    await passer(PRISE);
    const avant = await lireDossier(a.presentation);
    expect(avant).toMatchObject({ statut: "confirmee", confirmationTacite: true });
    expect(await proposer({ calendlyEventId: a.evenement })).toBe(0);
    expect(alertes).toContainEqual(
      expect.objectContaining({ code: "apporteur_rdv_tardif", cibleId: a.presentation }),
    );
    expect(await lireDossier(a.presentation)).toEqual(avant);
  });

  it("un même rendez-vous ne valide qu'une entreprise : le second refus le dit", async () => {
    const a = await dossier("601000116", true, { grandPublic: true });
    const b = await dossier("601000124", true, { grandPublic: true });
    await proposer({ calendlyEventId: a.evenement });
    const p = (await propositionDe(a.presentation))!;
    await prisma.propositionRendezVousPresentation.create({
      data: {
        presentationId: b.presentation,
        rendezVousCle: p.rendezVousCle,
        motif: "meme_siren",
        prisAt: p.prisAt,
        rendezVousAt: p.rendezVousAt,
      },
    });
    expect(await valider(a.presentation, dans(1))).toMatchObject({ ok: true });
    expect(await valider(b.presentation, dans(1))).toEqual({
      ok: false,
      message: validation.MESSAGE_RDV_DEJA_UTILISE,
    });
    expect(await lireDossier(b.presentation)).toMatchObject({ statut: "reservee" });
  });
});
