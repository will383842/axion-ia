/**
 * SIRET ajouté par l'équipe APRÈS un contact noté par l'apporteur, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/siret-apres-contact-postgres.spec.ts
 *
 * Sème ses propres lignes (motif `test-siret-apres-contact`) et les retire. Sans `DATABASE_URL` jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("SIRET après un contact, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let g: typeof import("@/server/equipe/demandes/appel-gestes");
  let ge: typeof import("@/server/equipe/demandes/gestes-equipe");
  let ra: typeof import("@/features/apporteurs-reseau/regle-attribution");
  let luhnValid: typeof import("@/lib/siret").luhnValid;

  const TAG = "test-siret-apres-contact";
  const GARDE = new Date("2026-12-21T12:00:00.000Z");
  const T0 = new Date("2026-12-21T10:00:00.000Z");
  const CONTACT_AT = new Date("2026-12-21T10:45:00.000Z");
  const PLUS_TARD = new Date("2026-12-24T09:00:00.000Z");
  const SIREN_APP = "552100554";
  const apporteurs: string[] = [];
  const demandes: string[] = [];
  const soumissions: string[] = [];
  const membres: string[] = [];
  // Départ aléatoire : la table des déclarations en attente refuse toute suppression (déclencheur), une ligne laissée
  // par une exécution précédente ne doit jamais toucher un SIREN de celle-ci.
  let sirenSuivant = 200_000_000 + Math.floor(Math.random() * 700_000) * 1000;
  const nouveauSiren = () => String(sirenSuivant++).padStart(9, "0");

  /** Un SIRET de ce SIREN dont la clé de Luhn est juste (le geste la contrôle). */
  function siretDe(siren: string, nic = 0): string {
    for (let i = nic; i < 100_000; i += 1) {
      const s = `${siren}${String(i).padStart(5, "0")}`;
      if (luhnValid(s)) return s;
    }
    throw new Error("aucun SIRET valide");
  }

  async function semerApporteur(o: { siren?: string | null | undefined } = {}) {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: `${TAG}-${id}@example.invalid`,
        emailHash: `${TAG}-${id}`.padEnd(64, "0").slice(0, 64),
        siren: o.siren === undefined ? SIREN_APP : o.siren,
        signatureApporteur: { version: "2.8" },
      },
    });
    return id;
  }

  /** Demande prise (option), éventuellement déjà munie d'un SIRET. */
  async function semerOption(apporteurId: string, siren: string, siret: string | null) {
    const id = randomUUID();
    const submissionId = randomUUID();
    const memberId = randomUUID();
    demandes.push(id);
    soumissions.push(submissionId);
    membres.push(memberId);
    await prisma.teamMember.create({
      data: {
        id: memberId,
        slug: `${TAG}-${memberId}`,
        category: "test",
        firstName: "Test",
        jobTitle: "Test",
      },
    });
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Société d'essai",
        contactName: "Alex Martin",
        contactEmail: `${submissionId}@exemple.invalid`,
        details: {},
      },
    });
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId,
        informe: TAG,
        apporteurId,
        siren,
        siret,
        regime: "appel_v4",
        gardeJusquAt: GARDE,
        promesseClientAt: new Date("2026-12-21T09:00:00Z"),
        appelEtat: "option",
        appelPrisAt: T0,
        appelJusquAt: GARDE,
        appelProlongations: 0,
      },
    });
    return id;
  }

  const contactDe = (id: string, app: string) => ({
    demandeId: id,
    apporteurId: app,
    cleEnvoi: randomUUID(),
    moyen: "telephone" as const,
    faitAt: new Date("2026-12-21T10:30:00Z"),
    personneJointe: null,
    suite: "rappel" as const,
    motifSansSuite: null,
    suiteAt: new Date("2026-12-22T12:00:00Z"),
    note: null,
    certifie: true as const,
  });

  /** Contact noté SANS SIRET, à CONTACT_AT : le point de départ de chaque scénario. */
  async function contactSansSiret(o: { siren?: string | null; apporteur?: string } = {}) {
    const app = o.apporteur ?? (await semerApporteur({ siren: o.siren }));
    const siren = nouveauSiren();
    const id = await semerOption(app, siren, null);
    const r = await g.creerGestesAppel(() => CONTACT_AT).noterContact(contactDe(id, app));
    expect(r.ok).toBe(true);
    return { app, siren, id };
  }

  const traces: Array<{ action: string; details: unknown }> = [];
  /** Les e-mails « réservée » demandés (le vrai envoi, lui, dépend d'un interrupteur éteint ici). */
  const alertes: Array<{ demandeId: string; motif: string }> = [];
  const reservees: Array<{ demandeId: string; presentationId: string; contactAt: Date }> = [];
  const deps = (maintenant: Date) => ({
    ...ge.depsGestesParDefaut({
      session: async () => ({ userId: "admin-test", role: "admin" }),
      revalider: () => undefined,
      interrupteur: async () => true,
    }),
    db: {
      $transaction: prisma.$transaction.bind(prisma),
      teamMemberDemande: prisma.teamMemberDemande,
      teamMemberEvent: {
        create: async (a: { data: { action: string; details: unknown } }) => {
          traces.push({ action: a.data.action, details: a.data.details });
          return {} as never;
        },
      },
    } as never,
    maintenant: () => maintenant,
    apresReservation: async (e: { demandeId: string; presentationId: string; contactAt: Date }) => {
      reservees.push(e);
    },
  });

  const ajouter = (id: string, siret: string, maintenant = PLUS_TARD) =>
    ge.completerSiret({ demandeId: id, siret }, deps(maintenant), (s) => `/admin/${s}`);

  const lire = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const nbPresentations = (siren: string) =>
    prisma.presentationEntreprise.count({ where: { siren } });

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    process.env["APPORTEURS_VALIDATION_RDV"] = "true";
    ({ prisma } = await import("@/lib/prisma"));
    ({ luhnValid } = await import("@/lib/siret"));
    g = await import("@/server/equipe/demandes/appel-gestes");
    ge = await import("@/server/equipe/demandes/gestes-equipe");
    ra = await import("@/features/apporteurs-reseau/regle-attribution");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    traces.length = 0;
    reservees.length = 0;
    alertes.length = 0;
  });

  afterAll(async () => {
    delete process.env["APPORTEURS_VALIDATION_RDV"];
    if (!prisma) return;
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: demandes } } });
    const ps = await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { id: true },
    });
    const ids = ps.map((p) => p.id);
    await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: ids } } });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.submission.deleteMany({ where: { id: { in: soumissions } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: membres } } });
    await prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  it("contact sans SIRET puis SIRET : présentation datée du contact, réservation de 60 jours depuis cette date", async () => {
    const { app, siren, id } = await contactSansSiret();
    const avant = await lire(id);
    expect(avant.presentationId).toBeNull();
    expect(avant.siret).toBeNull();
    const siret = siretDe(siren);

    const r = await ajouter(id, siret);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.message).toMatch(/réservée/);

    const d = await lire(id);
    expect(d.siret).toBe(siret);
    expect(d.siretOrigine).toBe("equipe");
    expect(d.affectation).toBe("gardee");
    expect(d.presentationId).not.toBeNull();
    // Le contact reste celui noté par l'apporteur : la déclaration de la ligne est la date de la présentation.
    const ligne = await prisma.teamMemberDemandeAppel.findUniqueOrThrow({
      where: { id: d.appelContactId! },
    });
    const p = await prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id: d.presentationId! },
    });
    expect(p.apporteurId).toBe(app);
    expect(p.statut).toBe("reservee");
    expect(p.recueAt.toISOString()).toBe(ligne.declareAt.toISOString());
    expect(p.recueAt.toISOString()).toBe(CONTACT_AT.toISOString());
    const res = await prisma.presentationReservation.findFirstOrThrow({
      where: { presentationId: p.id },
    });
    expect(res.reserveeJusquAt.toISOString()).toBe(ra.finReservation(CONTACT_AT).toISOString());
    expect(traces.map((t) => t.action)).toEqual([
      "demande.siret_complete",
      "demande.siret_contact_reserve",
    ]);
    expect(JSON.stringify(traces)).not.toContain(app);
    // E-mail « réservée » : une seule demande, pour la présentation posée, à la date du contact.
    expect(reservees).toEqual([
      { demandeId: id, presentationId: d.presentationId, contactAt: ligne.declareAt },
    ]);
  });

  it("rejeu : le même SIRET une seconde fois n'écrit rien de plus", async () => {
    const { siren, id } = await contactSansSiret();
    const siret = siretDe(siren);
    expect((await ajouter(id, siret)).ok).toBe(true);
    const apres = await lire(id);
    traces.length = 0;
    const r = await ajouter(id, siret, new Date(PLUS_TARD.getTime() + 3600_000));
    expect(r).toMatchObject({ ok: true, deja: true });
    const rejoue = await lire(id);
    expect(rejoue.presentationId).toBe(apres.presentationId);
    expect(rejoue.affectationAt?.toISOString()).toBe(apres.affectationAt?.toISOString());
    expect(await nbPresentations(siren)).toBe(1);
    expect(traces).toEqual([]);
    expect(reservees).toHaveLength(1); // le rejeu n'en demande pas un second
  });

  it("entreprise prise entre-temps par un tiers : il garde la priorité, rien n'est réservé, le SIRET est écrit", async () => {
    const { id, siren } = await contactSansSiret();
    const siret = siretDe(siren);
    // Un autre apporteur déclare un contact sur le même établissement, avec SIRET, avant l'ajout.
    const tiers = await semerApporteur({ siren: nouveauSiren() });
    const idTiers = await semerOption(tiers, siren, siret);
    expect(
      (
        await g
          .creerGestesAppel(() => new Date("2026-12-21T11:15:00Z"))
          .noterContact({ ...contactDe(idTiers, tiers), suite: "rdv", suiteAt: null })
      ).ok,
    ).toBe(true);
    expect(await nbPresentations(siren)).toBe(1);

    const r = await ajouter(id, siret);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.message).toMatch(/Aucune réservation/);
    const d = await lire(id);
    expect(d.siret).toBe(siret);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(await nbPresentations(siren)).toBe(1); // celle du tiers seulement
    expect(traces.map((t) => t.action)).toContain("demande.siret_contact_a_trancher");
    expect(JSON.stringify(traces)).toContain("occupee");
    expect(reservees).toEqual([]); // rien de réservé : aucun e-mail « réservée »
  });

  it("présentation déjà posée par le même apporteur sur cet établissement : on la lie, on n'en crée pas", async () => {
    const { app, siren, id } = await contactSansSiret();
    const siret = siretDe(siren);
    // Une autre demande du même apporteur, sur le même établissement, avec SIRET : sa présentation existe déjà.
    const autre = await semerOption(app, siren, siret);
    expect(
      (
        await g
          .creerGestesAppel(() => new Date("2026-12-21T11:15:00Z"))
          .noterContact({ ...contactDe(autre, app), suite: "rdv", suiteAt: null })
      ).ok,
    ).toBe(true);
    const existante = (await lire(autre)).presentationId;
    expect(existante).not.toBeNull();
    expect(await nbPresentations(siren)).toBe(1);

    expect((await ajouter(id, siret)).ok).toBe(true);
    const d = await lire(id);
    expect(d.presentationId).toBe(existante);
    expect(d.affectation).toBe("gardee");
    expect(await nbPresentations(siren)).toBe(1);
  });

  it("un tiers tient une option d'appel sur cet établissement (sans présentation encore) : à trancher", async () => {
    const { id, siren } = await contactSansSiret();
    const siret = siretDe(siren);
    const tiers = await semerApporteur({ siren: nouveauSiren() });
    await semerOption(tiers, siren, siret);
    expect(await nbPresentations(siren)).toBe(0);
    expect((await ajouter(id, siret)).ok).toBe(true);
    const d = await lire(id);
    expect(d.siret).toBe(siret);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(await nbPresentations(siren)).toBe(0);
  });

  it("un tiers a une fenêtre de premier rang ouverte sur cet établissement : à trancher", async () => {
    const { id, siren } = await contactSansSiret();
    const siret = siretDe(siren);
    const tiers = await semerApporteur({ siren: nouveauSiren() });
    await prisma.declarationEnAttente.create({
      data: {
        presentationId: randomUUID(),
        apporteurId: tiers,
        siren,
        siret,
        cleFile: `${siren}`.slice(0, 14),
        recueAt: CONTACT_AT,
        statut: "informee",
        informeeAt: CONTACT_AT,
        fenetreFinAt: new Date(PLUS_TARD.getTime() + 5 * 86_400_000),
      },
    });
    expect((await ajouter(id, siret)).ok).toBe(true);
    const d = await lire(id);
    expect(d.siret).toBe(siret);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
  });

  it("ligne du contact remplacée par une correction : à trancher, SIRET écrit", async () => {
    const { id, siren, app } = await contactSansSiret();
    const d0 = await lire(id);
    await prisma.teamMemberDemandeAppel.create({
      data: {
        demandeId: id,
        apporteurId: app,
        auteur: "apporteur",
        nature: "contact",
        faitAt: CONTACT_AT,
        declareAt: new Date(CONTACT_AT.getTime() + 60_000),
        moyen: "telephone",
        suite: "rdv",
        controle: "a_controler",
        remplaceId: d0.appelContactId,
      },
    });
    expect((await ajouter(id, siretDe(siren))).ok).toBe(true);
    const d = await lire(id);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(d.siret).not.toBeNull();
  });

  it("réservation datée du contact déjà finie : à trancher, SIRET écrit, aucune présentation", async () => {
    const { id, siren } = await contactSansSiret();
    const trop = new Date(ra.finReservation(CONTACT_AT).getTime() + 3600_000);
    expect((await ajouter(id, siretDe(siren), trop)).ok).toBe(true);
    const d = await lire(id);
    expect(d.siret).not.toBeNull();
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(await nbPresentations(siren)).toBe(0);
    // Un jour avant la fin : la réservation se pose.
    const b = await contactSansSiret();
    const juste = new Date(ra.finReservation(CONTACT_AT).getTime() - 3600_000);
    expect((await ajouter(b.id, siretDe(b.siren), juste)).ok).toBe(true);
    expect((await lire(b.id)).affectation).toBe("gardee");
  });

  it("apporteur plus habilité depuis (résilié) : à trancher, SIRET écrit", async () => {
    const { id, siren, app } = await contactSansSiret();
    await prisma.apporteurReseau.update({ where: { id: app }, data: { resilieAt: T0 } });
    expect((await ajouter(id, siretDe(siren))).ok).toBe(true);
    const d = await lire(id);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(d.siret).not.toBeNull();
    expect(JSON.stringify(traces)).toContain("non_habilite");
  });

  it("l'entreprise est celle de l'apporteur (même SIREN) : à trancher", async () => {
    const app = await semerApporteur({ siren: null });
    const { id, siren } = await contactSansSiret({ apporteur: app });
    await prisma.apporteurReseau.update({ where: { id: app }, data: { siren } });
    expect((await ajouter(id, siretDe(siren))).ok).toBe(true);
    const d = await lire(id);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(await nbPresentations(siren)).toBe(0);
  });

  it.each(["doute", "non_retenue"])(
    "ligne du contact « %s » : à trancher, SIRET écrit",
    async (controle) => {
      const { id, siren } = await contactSansSiret();
      const d0 = await lire(id);
      await prisma.teamMemberDemandeAppel.update({
        where: { id: d0.appelContactId! },
        data: { controle },
      });
      expect((await ajouter(id, siretDe(siren))).ok).toBe(true);
      const d = await lire(id);
      expect(d.presentationId).toBeNull();
      expect(d.affectation).toBe("a_trancher");
      expect(d.siret).not.toBeNull();
      expect(JSON.stringify(traces)).toContain("appel_examine");
    },
  );

  it("demande reprise par l'équipe : le SIRET s'écrit comme avant, sans présentation ni affectation", async () => {
    const { id, siren } = await contactSansSiret();
    await prisma.teamMemberDemande.update({ where: { id }, data: { repriseAt: PLUS_TARD } });
    expect((await ajouter(id, siretDe(siren))).ok).toBe(true);
    const d = await lire(id);
    expect(d.siret).not.toBeNull();
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBeNull();
    expect(traces.map((t) => t.action)).toEqual(["demande.siret_complete"]);
  });

  it("contact noté par la Société (pas par l'apporteur) : comportement d'avant, la demande reste « engagée »", async () => {
    const { id, siren } = await contactSansSiret();
    const d0 = await lire(id);
    await prisma.teamMemberDemandeAppel.update({
      where: { id: d0.appelContactId! },
      data: { auteur: "societe" },
    });
    const r = await ajouter(id, siretDe(siren));
    expect(r).toMatchObject({ ok: false, code: "demande_engagee" });
    expect((await lire(id)).siret).toBeNull();
  });

  it("course : le SIRET de l'équipe et un autre contact sur le même établissement : une seule présentation", async () => {
    const { id, siren } = await contactSansSiret();
    const siret = siretDe(siren);
    const tiers = await semerApporteur({ siren: nouveauSiren() });
    const idTiers = await semerOption(tiers, siren, siret);
    const [a, b] = await Promise.all([
      ajouter(id, siret),
      g
        .creerGestesAppel(() => new Date("2026-12-21T11:15:00Z"))
        .noterContact({ ...contactDe(idTiers, tiers), suite: "rdv", suiteAt: null }),
    ]);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(await nbPresentations(siren)).toBe(1);
    const d = await lire(id);
    expect(d.siret).toBe(siret);
    expect(d.affectation === "gardee" ? d.presentationId !== null : d.presentationId === null).toBe(
      true,
    );
  });

  describe("SIRET ajouté pendant un examen, examen clos « maintenir »", () => {
    const depsExamen = async (maintenant: Date) => {
      const ex = await import("@/server/equipe/demandes/examen-appel");
      return {
        ...ex.depsExamenParDefaut({
          session: async () => ({ userId: "super-test", role: "super_admin" }),
          revalider: () => undefined,
          interrupteur: async () => true,
        }),
        db: {
          $transaction: prisma.$transaction.bind(prisma),
          teamMemberDemande: prisma.teamMemberDemande,
          adminUser: { findUnique: async () => ({ role: "super_admin", status: "active" }) },
          teamMemberEvent: { create: async () => ({}) },
        } as never,
        suites: {},
        maintenant: () => maintenant,
        apresReservation: async (e: {
          demandeId: string;
          presentationId: string;
          contactAt: Date;
        }) => {
          reservees.push(e);
        },
        alerterReservationImpossible: async (demandeId: string, motif: string) => {
          alertes.push({ demandeId, motif });
        },
      };
    };
    const clore = async (id: string, maintenant: Date) => {
      const ex = await import("@/server/equipe/demandes/examen-appel");
      const d = await lire(id);
      return ex.cloreExamen(
        {
          demandeId: id,
          ligneId: d.appelContactId,
          derniereLigneId: d.appelContactId,
          decision: "maintenir",
          motif: "Vérifié, l'appel est réel et le client le confirme",
        },
        (await depsExamen(maintenant)) as never,
        (s: string) => `/admin/${s}`,
      );
    };
    /** Contact en examen (contrôle « doute »), puis SIRET : aucune réservation n'est posée, l'équipe tranche. */
    async function contactEnExamenAvecSiret() {
      const { app, siren, id } = await contactSansSiret();
      const d0 = await lire(id);
      await prisma.teamMemberDemandeAppel.update({
        where: { id: d0.appelContactId! },
        data: { controle: "doute", controleAt: PLUS_TARD },
      });
      const siret = siretDe(siren);
      expect((await ajouter(id, siret)).ok).toBe(true);
      const d = await lire(id);
      expect(d.presentationId).toBeNull();
      expect(d.affectation).toBe("a_trancher");
      expect(reservees).toEqual([]);
      return { app, siren, id, siret };
    }

    it("la réservation est rejouée à la clôture : présentation datée du contact, un seul e-mail « réservée »", async () => {
      const { app, siren, id } = await contactEnExamenAvecSiret();
      const r = await clore(id, new Date(PLUS_TARD.getTime() + 3600_000));
      expect(r.ok).toBe(true);
      const d = await lire(id);
      expect(d.affectation).toBe("gardee");
      expect(d.presentationId).not.toBeNull();
      const p = await prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id: d.presentationId! },
      });
      expect(p.apporteurId).toBe(app);
      expect(p.recueAt.toISOString()).toBe(CONTACT_AT.toISOString());
      expect(await nbPresentations(siren)).toBe(1);
      expect(reservees).toEqual([
        { demandeId: id, presentationId: d.presentationId, contactAt: CONTACT_AT },
      ]);
      expect(alertes).toEqual([]);
      // clôture rejouée : refusée, rien de plus
      const encore = await clore(id, new Date(PLUS_TARD.getTime() + 7200_000));
      expect(encore.ok).toBe(false);
      expect(await nbPresentations(siren)).toBe(1);
      expect(reservees).toHaveLength(1);
    });

    it("réservation impossible (un tiers tient l'établissement) : à trancher, alerte équipe, aucun e-mail", async () => {
      const { siren, id, siret } = await contactEnExamenAvecSiret();
      const tiers = await semerApporteur({ siren: nouveauSiren() });
      const idTiers = await semerOption(tiers, siren, siret);
      expect(
        (
          await g
            .creerGestesAppel(() => new Date("2026-12-21T11:15:00Z"))
            .noterContact({ ...contactDe(idTiers, tiers), suite: "rdv", suiteAt: null })
        ).ok,
      ).toBe(true);
      expect((await clore(id, new Date(PLUS_TARD.getTime() + 3600_000))).ok).toBe(true);
      const d = await lire(id);
      expect(d.presentationId).toBeNull();
      expect(d.affectation).toBe("a_trancher");
      expect(await nbPresentations(siren)).toBe(1); // celle du tiers seulement
      expect(reservees).toEqual([]);
      expect(alertes).toEqual([{ demandeId: id, motif: "occupee" }]);
    });
  });
});
