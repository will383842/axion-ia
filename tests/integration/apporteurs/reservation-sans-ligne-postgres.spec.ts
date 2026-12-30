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

  it.each([true, false])(
    "le contrat finit pendant l'attente (rendez-vous à trancher : %s) : le droit du silence reste, coupé à la fin",
    async (aTrancher) => {
      const { executerResiliation } = await import("@/features/apporteurs-reseau/resiliation");
      const a = await dossier(aTrancher ? "601000132" : "601000140", true, { grandPublic: true });
      if (aTrancher) await proposer({ calendlyEventId: a.evenement });
      await passer(dans(10));
      const { apporteurId, recueAt } = await prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id: a.presentation },
      });
      const fin = dans(12);
      await prisma.apporteurResiliation.create({
        data: {
          apporteurId,
          initiative: "apporteur",
          fondement: "11.1",
          notifieeLe: dans(-18),
          effetLe: fin,
          parId: ACTEUR,
        },
      });
      expect(await executerResiliation(apporteurId, fin, fin)).toMatchObject({ ok: true });
      expect(
        await prisma.presentationEntreprise.findUniqueOrThrow({
          where: { id: a.presentation },
          select: { statut: true, confirmeeAt: true, protegeeJusquAt: true },
        }),
      ).toEqual({
        statut: "terminee",
        confirmeeAt: regles.ajouterJours(recueAt, 31), // contactée le lendemain, puis trente jours
        protegeeJusquAt: fin,
      });
      await prisma.apporteurResiliation.deleteMany({ where: { apporteurId } });
    },
  );

  const tardifs = (presentationId: string) =>
    alertes.filter((x) => x.code === "apporteur_rdv_tardif" && x.cibleId === presentationId);

  /** Glisse `avant` devant une écriture Prisma, puis remet la méthode d'origine (`mockRestore` casserait le délégué). */
  async function pendantQue<D extends object, K extends keyof D>(
    delegue: D,
    methode: K,
    avant: (args: { where?: { id?: unknown } }) => Promise<void>,
    jouer: () => Promise<void>,
  ) {
    const cible = delegue as Record<K, (args: never) => Promise<unknown>>;
    const original = cible[methode];
    cible[methode] = async (args: never) => {
      await avant(args);
      return original.call(delegue, args);
    };
    try {
      await jouer();
    } finally {
      cible[methode] = original;
    }
  }

  it.each([
    ["contactée", "601000157", true],
    ["jamais contactée", "601000181", false],
  ])(
    "rendez-vous écrit juste avant le silence (%s) : le passage relit et alerte",
    async (_, siren, contactee) => {
      const a = await dossier(siren, true, { grandPublic: true, declaree: contactee ? 26 : 55 });
      if (!contactee)
        await prisma.presentationEntreprise.update({
          where: { id: a.presentation },
          data: { contactEnvoyeAt: null },
        });
      let glisse = 0;
      // L'arrivée tombe après la lecture « à trancher » du passage et avant son écriture.
      await pendantQue(
        prisma.presentationEntreprise,
        "updateMany",
        async (args) => {
          if (args.where?.id !== a.presentation) return;
          glisse += await proposer({ calendlyEventId: a.evenement });
        },
        async () => void (await passer(dans(10))),
      );
      expect(glisse).toBe(1);
      expect(await lireDossier(a.presentation)).toMatchObject({
        statut: "confirmee",
        confirmationTacite: true,
      });
      expect(tardifs(a.presentation)).toHaveLength(1);
    },
  );

  it("confirmation par le silence pendant l'examen d'un rendez-vous : signalée après l'écriture", async () => {
    const a = await dossier("601000165", true, { grandPublic: true });
    let passe = false;
    // Le passage tombe après l'examen du rendez-vous et avant l'écriture de la proposition.
    await pendantQue(
      prisma.propositionRendezVousPresentation,
      "createMany",
      async () => {
        if (passe) return;
        passe = true;
        await passer(dans(10));
      },
      async () => expect(await proposer({ calendlyEventId: a.evenement })).toBe(1),
    );
    expect(await lireDossier(a.presentation)).toMatchObject({
      statut: "confirmee",
      confirmationTacite: true,
    });
    expect(tardifs(a.presentation)).toHaveLength(1);
  });

  // Silence à J+5. Le rendez-vous proposé ne compte pas sans avenant : seule la date du silence décide (art. 3.2).
  it.each([
    ["avant le silence : terminée sans date de confirmation", "601000173", 3, false],
    ["après le silence : le droit reste, coupé à la fin", "601000314", 12, true],
  ])("sans avenant, fin du contrat %s", async (_cas, siren, jours, acquise) => {
    const { executerResiliation } = await import("@/features/apporteurs-reseau/resiliation");
    const a = await dossier(siren, false, { grandPublic: true });
    const ligne = () =>
      prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id: a.presentation },
        select: {
          apporteurId: true,
          recueAt: true,
          statut: true,
          confirmeeAt: true,
          confirmationTacite: true,
          protegeeJusquAt: true,
        },
      });
    const avant = await ligne();
    // Une proposition en base ne change rien sans avenant.
    await prisma.propositionRendezVousPresentation.create({
      data: {
        presentationId: a.presentation,
        rendezVousCle: `essai-${a.presentation}`,
        motif: "meme_siren",
        prisAt: PRISE,
        rendezVousAt: dans(20),
      },
    });
    const fin = dans(jours);
    await prisma.apporteurResiliation.create({
      data: {
        apporteurId: avant.apporteurId,
        initiative: "apporteur",
        fondement: "11.1",
        notifieeLe: dans(-18),
        effetLe: fin,
        parId: ACTEUR,
      },
    });
    expect(await executerResiliation(avant.apporteurId, fin, fin)).toMatchObject({ ok: true });
    expect(await ligne()).toEqual({
      ...avant,
      statut: "terminee",
      ...(acquise
        ? {
            confirmeeAt: regles.ajouterJours(avant.recueAt, 31), // contactée le lendemain, puis trente jours
            confirmationTacite: true,
            protegeeJusquAt: fin,
          }
        : {}),
    });
    expect(alertes.filter((x) => x.cibleId === a.presentation)).toEqual([]);
    await prisma.apporteurResiliation.deleteMany({ where: { apporteurId: avant.apporteurId } });
  });

  /** Fin du contrat à l'initiative de l'apporteur, puis la ligne telle qu'elle reste. */
  async function finir(
    presentationId: string,
    fin: Date,
    pendant?: () => Promise<unknown>,
    retard = 0,
  ) {
    const { executerResiliation } = await import("@/features/apporteurs-reseau/resiliation");
    const { apporteurId } = await prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id: presentationId },
    });
    await prisma.apporteurResiliation.create({
      data: {
        apporteurId,
        initiative: "apporteur",
        fondement: "11.1",
        notifieeLe: dans(-18),
        effetLe: fin,
        parId: ACTEUR,
      },
    });
    const [autre, r] = await Promise.all([
      pendant?.(),
      new Promise((suite) => setTimeout(suite, retard)).then(() =>
        executerResiliation(apporteurId, fin, fin),
      ),
    ]);
    expect(r).toMatchObject({ ok: true });
    await prisma.apporteurResiliation.deleteMany({ where: { apporteurId } });
    const ligne = await prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id: presentationId },
      select: { statut: true, confirmeeAt: true, confirmationTacite: true, protegeeJusquAt: true },
    });
    return { ligne, autre };
  }
  const SANS_DROIT = {
    statut: "terminee",
    confirmeeAt: null,
    confirmationTacite: false,
    protegeeJusquAt: null,
  };
  const finSansDecision = (id: string) =>
    alertes.filter((x) => x.code === "apporteur_rdv_fin_contrat" && x.cibleId === id);

  it("le contrat finit avant la date du silence, rendez-vous sans décision : aucun droit inventé, l'équipe est alertée", async () => {
    const a = await dossier("601000199", true, { grandPublic: true });
    await proposer({ calendlyEventId: a.evenement });
    expect((await finir(a.presentation, dans(3))).ligne).toEqual(SANS_DROIT);
    expect(finSansDecision(a.presentation)).toHaveLength(1);
  });

  it("prise de contact revenue en erreur : la fin du contrat ne donne pas le droit du silence", async () => {
    const a = await dossier("601000207", true, { grandPublic: true });
    await proposer({ calendlyEventId: a.evenement });
    const rebond = await prisma.emailLog.create({
      data: {
        template: "entreprise-prise-de-contact-apporteur",
        recipient: "essai@reseau.example",
        status: "bounced",
        bounceType: "hard",
        entityType: "PresentationEntreprise",
        entityId: a.presentation,
      },
    });
    expect((await finir(a.presentation, dans(12))).ligne).toEqual(SANS_DROIT);
    expect(finSansDecision(a.presentation)).toHaveLength(1);
    await prisma.emailLog.delete({ where: { id: rebond.id } });
  });

  it("attente de plus de six mois : droit du silence gardé, terme plus court signalé ; sans rendez-vous, aucune alerte", async () => {
    const a = await dossier("601000215", true, { grandPublic: true });
    const sans = await dossier("601000223", true, { grandPublic: true });
    await proposer({ calendlyEventId: a.evenement });
    const { recueAt } = await lireDossier(a.presentation);
    expect((await finir(a.presentation, dans(170))).ligne).toMatchObject({
      statut: "terminee",
      confirmationTacite: true,
      protegeeJusquAt: regles.ajouterMois(recueAt, 6),
    });
    expect(finSansDecision(a.presentation)).toHaveLength(1);
    expect((await finir(sans.presentation, dans(3))).ligne).toEqual(SANS_DROIT);
    expect(finSansDecision(sans.presentation)).toHaveLength(0);
  });

  it("validation passée entre la lecture et la transaction de la fin : sa date et son origine restent", async () => {
    const a = await dossier("601000231", true, { grandPublic: true });
    await proposer({ calendlyEventId: a.evenement });
    const base = prisma as unknown as { $transaction: (...x: unknown[]) => Promise<unknown> };
    const original = base.$transaction;
    let validee: unknown;
    base.$transaction = async (...x: unknown[]) => {
      base.$transaction = original;
      validee = await valider(a.presentation, dans(12));
      return original.apply(prisma, x);
    };
    const { ligne } = await finir(a.presentation, dans(12));
    expect(validee).toMatchObject({ ok: true });
    expect(ligne).toEqual({
      statut: "terminee",
      confirmeeAt: PRISE,
      confirmationTacite: false,
      protegeeJusquAt: dans(12),
    });
  });

  it("validation et fin du contrat au même instant : une validation acceptée garde sa date et son terme", async () => {
    for (let i = 0; i < 20; i++) {
      const a = await dossier(String(601_100_000 + i), true, { grandPublic: true });
      await proposer({ calendlyEventId: a.evenement });
      // Fin avant puis après la date du silence.
      const fin = dans(i % 2 ? 12 : 3);
      const { ligne, autre } = await finir(
        a.presentation,
        fin,
        () => valider(a.presentation, fin),
        i * 2,
      );
      if ((autre as { ok: boolean }).ok)
        expect(ligne).toEqual({
          statut: "terminee",
          confirmeeAt: PRISE,
          confirmationTacite: false,
          protegeeJusquAt: fin,
        });
      else expect(ligne).toMatchObject({ statut: "terminee", confirmationTacite: i % 2 === 1 });
    }
  });
});
