/**
 * La date limite de versement suit le contrat signé, et elle est la MÊME sur la facture, l'e-mail,
 * la console, l'espace, le relevé, l'alerte et l'annonce. Données FICTIVES, montants inventés.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/echeance-contrat-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Lectures des avenants encore réussies avant la coupure ; `null` : aucune coupure. */
const panne = vi.hoisted(() => ({ apres: null as number | null }));
vi.mock("@/features/apporteurs-reseau/avenant/depot", async (original) => {
  const depot = await original<typeof import("@/features/apporteurs-reseau/avenant/depot")>();
  return {
    ...depot,
    lireAvenantsEnregistres: async (...a: Parameters<typeof depot.lireAvenantsEnregistres>) => {
      if (panne.apres !== null && panne.apres-- <= 0) throw new Error("lecture coupée");
      return depot.lireAvenantsEnregistres(...a);
    },
  };
});
/** Lecture des paiements coupée. */
const paiements = vi.hoisted(() => ({ coupes: false }));
vi.mock("@/features/apporteurs-reseau/paiement-integral", async (original) => {
  const reel = await original<typeof import("@/features/apporteurs-reseau/paiement-integral")>();
  return {
    ...reel,
    lirePaiementsIntegrauxParFacture: async (
      ...a: Parameters<typeof reel.lirePaiementsIntegrauxParFacture>
    ) => {
      if (paiements.coupes) throw new Error("paiements coupés");
      return reel.lirePaiementsIntegrauxParFacture(...a);
    },
  };
});
/** La présentation dite « en examen » ; `null` : la vraie lecture. */
const examen = vi.hoisted(() => ({ presentation: null as string | null }));
vi.mock("@/features/apporteurs-reseau/examen-commission", async (original) => {
  const reel = await original<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  return {
    ...reel,
    detailExamenPresentations: async (...a: Parameters<typeof reel.detailExamenPresentations>) => {
      const p = examen.presentation;
      if (!p) return reel.detailExamenPresentations(...a);
      return {
        enExamen: new Set([p]),
        nonRetenues: new Set<string>(),
        maintenues: new Set<string>(),
        demandeDe: new Map([[p, "d1"]]),
        ouvertLe: new Map([[p, new Date("2027-01-25T09:00:00Z")]]),
      };
    },
  };
});
const pieces = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const courriels = vi.hoisted(() => [] as unknown[][]);
const annonces = vi.hoisted(() => [] as Array<{ numero: string; echeance: Date }>);
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Essai" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (el: { props: { data: Record<string, unknown> } }) => {
    pieces.push(el.props.data);
    return { buffer: Buffer.from("pdf") };
  },
  storeAndSignPdf: async () => "https://signe.invalid",
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async () => ({ key: "k", etag: null, sizeBytes: 1 })),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async (...a: unknown[]) => {
    courriels.push(a);
    return { enqueued: true };
  },
}));
vi.mock("@/features/apporteurs-reseau/paiement-telegram/annonce", () => ({
  annoncerAVirer: async (e: { numero: string; echeance: Date }) => {
    annonces.push(e);
  },
}));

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

describe.skipIf(!jetable)("échéance selon le contrat, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  const apporteurs: string[] = [];
  const factures: string[] = [];
  const clients: string[] = [];

  const challenges: string[] = [];

  /** Une prime validée dont la dixième Journée est payée ce jour-là. */
  async function prime(apporteurId: string, debut: string, reglement: string, payeLe: string) {
    const challengeId = randomUUID();
    const primeId = randomUUID();
    challenges.push(challengeId);
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date(`${debut}-01`),
        finLe: new Date(`${debut}-28`),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 10,
        primeHtCents: 1_000,
        reglement,
        statut: "publie",
        publieAt: new Date("2026-11-30"),
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: "validee",
        atteintLe: new Date(`${payeLe}T10:00:00Z`),
        nbJournees: 10,
        preuves: Array.from({ length: 10 }, (_, i) => ({
          factureId: `F${i}`,
          journees: 1,
          payeeIntegralementLe: payeLe,
        })),
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents: 1_000,
        statut: "due",
      },
    });
    // Contrat sans les primes : la seule autofacture possible passe par l'accord de la personne.
    await prisma.challengeMandatFacture.create({
      data: {
        apporteurId,
        challengeId,
        versionTexte: 1,
        texte: "Accord d'essai",
        texteSha256: "0".repeat(64),
        canal: "espace_clic",
      },
    });
  }

  async function apporteur(version: string, avenantLe?: string): Promise<string> {
    const { encryptPii } = await import("@/lib/pii-crypto");
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: encryptPii("Alex"),
        nom: encryptPii("Essai"),
        email: encryptPii(`${id}@exemple.invalid`),
        emailHash: id,
        statut: "signe",
        signeParApporteurAt: new Date("2026-01-02T10:00:00Z"),
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        signatureApporteur: { version, signature: "essai" },
        adresse: encryptPii("1 rue de l'Essai, 75000 Paris"),
        siren: "732829320",
        regimeTva: "franchise_293b",
      },
    });
    if (avenantLe)
      await prisma.apporteurAvenant.create({
        data: {
          apporteurId: id,
          numero: 1,
          versionCible: "2.13",
          versionDepart: version,
          texteAvenant: "essai",
          texteAvenantSha256: "a".repeat(64),
          texteContratSha256: "a".repeat(64),
          statut: "enregistre",
          enregistreAt: new Date(`${avenantLe}T10:00:00Z`),
        },
      });
    return id;
  }

  /** Une commission due, dont le client a fini de payer ce jour-là. */
  async function commission(apporteurId: string, payeLe: string, montantCents = 1_000) {
    const court = randomUUID().slice(0, 8);
    const client = await prisma.client.create({
      data: { numero: `EC-${court}`, raisonSociale: `Client ${court}` },
    });
    clients.push(client.id);
    const paye = new Date(`${payeLe}T10:00:00Z`);
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `EC-FAC-${court}`,
        clientId: client.id,
        activite: "implementation",
        destinataire: "entreprise",
        destinataireNom: `Client ${court}`,
        montantHtCents: 4_000,
        statut: "payee",
        emiseAt: paye,
        paidAt: paye,
      },
    });
    factures.push(facture.id);
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "implementation",
        factureHtCents: 4_000,
        montantCents,
        statut: "due",
      },
    });
    return c.id;
  }

  /** Émet la pièce et rend TOUTES les dates montrées, sans doublon. */
  async function facturer(apporteurId: string, le: string) {
    const maintenant = new Date(`${le}T09:00:00Z`);
    const { facturerApporteur, lireVirementsAFaire } =
      await import("@/features/apporteurs-reseau/facturation");
    const { etatEcheances, dateFr } =
      await import("@/features/apporteurs-reseau/autofacture-donnees");
    const debut = { pieces: pieces.length, courriels: courriels.length, annonces: annonces.length };
    const r = await facturerApporteur(apporteurId, maintenant);
    if (!r.ok) throw new Error(r.message);
    const numero = r.numero;
    const envoyes = courriels.slice(debut.courriels).map((a) => JSON.stringify(a));
    const relevé = envoyes.find((t) => t.includes('"apporteur-releve"'))!;
    const alerte = envoyes.find((t) => t.includes("apporteur_autofacture_a_virer"))!;
    const v = (await lireVirementsAFaire()).find((x) => x.numero === numero)!;
    const { lireCommissions } = await import("@/features/apporteurs-reseau/commissions");
    const { lireEspaceCommissions } =
      await import("@/features/apporteurs-reseau/espace-commissions");
    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    const lignes = (await lireCommissions(null)).filter((x) => x.autofactureNumero === numero);
    const espace = await lireEspaceCommissions(
      { id: apporteurId, regimeTva: "franchise_293b" },
      maintenant,
    );
    const mois = le.slice(0, 7);
    const ligne = calculerReleve(
      await lireEntreeReleve(apporteurId, mois, new Date("2027-12-02T08:00:00Z")),
    ).contenu.facturees.lignes.find((x) => x.pieceNumero === numero)!;
    const dates = [
      pieces[debut.pieces]!["dateEcheance"],
      /"echeance":"([^"]+)"/.exec(relevé)![1],
      /Échéance de paiement : ([^.]+)\./.exec(alerte)![1],
      dateFr(annonces[debut.annonces]!.echeance),
      dateFr(
        etatEcheances(v.emissionAt, maintenant, v.paiementIntegralAt, v.echeanceFigee).echeance,
      ),
      dateFr(espace.virements.find((x) => x.numero === numero)!.echeanceLe),
      ligne.statut?.code === "facturee"
        ? dateFr(new Date(`${ligne.statut.echeanceLe}T12:00:00Z`))
        : null,
    ];
    // La liste « par commission » de la console date chaque LIGNE.
    const liste = lignes
      .map((l) =>
        dateFr(
          etatEcheances(l.emissionAt, maintenant, l.paiementIntegralAt, l.echeanceContrat).echeance,
        ),
      )
      .sort();
    return { numero, commissions: r.commissions, dates: [...new Set(dates)], liste };
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
  });

  afterAll(async () => {
    if (!prisma) return;
    const where = { apporteurId: { in: apporteurs } };
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.commissionApporteur.deleteMany({ where });
      // La base réserve chaque numéro de pièce : sans cela, un second passage le réutiliserait.
      for (const id of apporteurs)
        await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id::text = ${id}`;
      await tx.pieceAutofactureApporteur.deleteMany({ where });
      await tx.apporteurAvenant.deleteMany({ where });
      await tx.challengeMandatFacture.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
      await tx.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
      await tx.factureFormation.deleteMany({ where: { id: { in: factures } } });
      await tx.client.deleteMany({ where: { id: { in: clients } } });
    });
    await prisma.$disconnect();
  });

  it.each(["2.4", "2.8", "2.11", "2.12"])(
    "contrat %s sans avenant : 30 jours, et deux mois restent sur la même pièce",
    async (version) => {
      const a = await apporteur(version);
      await commission(a, "2027-01-31");
      await commission(a, "2027-02-01");
      const r = await facturer(a, "2027-02-02");
      expect(r.commissions).toBe(2);
      expect(r.dates).toEqual(["2 mars 2027"]);
      // Comme avant ce lot : la liste par commission garde la date propre à chaque ligne.
      expect(r.liste).toEqual(["2 mars 2027", "3 mars 2027"]);
    },
  );

  it("contrat 2.13 : le 10 du mois qui suit, une facture par mois de paiement", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-01-31", 1_000);
    await commission(a, "2027-02-01", 2_000);
    const janvier = await facturer(a, "2027-02-02");
    expect(janvier).toMatchObject({
      commissions: 1,
      dates: ["10 février 2027"],
      liste: ["10 février 2027"],
    });
    const fevrier = await facturer(a, "2027-02-02");
    expect(fevrier).toMatchObject({ commissions: 1, dates: ["10 mars 2027"] });
    expect(fevrier.numero).not.toBe(janvier.numero);
  });

  it.each([
    ["à la séparation des mois", 0],
    ["au calcul de l'échéance", 1],
  ])(
    "contrat illisible %s : aucune facture ; le passage suivant facture au 10",
    async (_, lecturesReussies) => {
      const a = await apporteur("2.13");
      await commission(a, "2027-01-31");
      panne.apres = lecturesReussies;
      const avant = { pieces: pieces.length, courriels: courriels.length };
      try {
        await expect(facturer(a, "2027-02-02")).rejects.toThrow("lecture coupée");
      } finally {
        panne.apres = null;
      }
      expect({ pieces: pieces.length, courriels: courriels.length }).toEqual(avant);
      expect(
        await prisma.commissionApporteur.count({
          where: { apporteurId: a, autofactureNumero: { not: null } },
        }),
      ).toBe(0);
      expect((await facturer(a, "2027-02-02")).dates).toEqual(["10 février 2027"]);
    },
  );

  it("paiement du client illisible sous 2.13 : aucune facture", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-01-31");
    paiements.coupes = true;
    const avant = { pieces: pieces.length, courriels: courriels.length };
    try {
      await expect(facturer(a, "2027-02-02")).rejects.toThrow("paiements coupés");
    } finally {
      paiements.coupes = false;
    }
    expect({ pieces: pieces.length, courriels: courriels.length }).toEqual(avant);
    expect((await facturer(a, "2027-02-02")).dates).toEqual(["10 février 2027"]);
  });

  it("le PDF reçoit la date déjà lue : le contrat n'est pas relu entre le PDF et l'e-mail", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-01-31");
    const { facturerApporteur } = await import("@/features/apporteurs-reseau/facturation");
    const debut = pieces.length;
    // Deux lectures (séparation des mois, échéance) ; une troisième échouerait.
    panne.apres = 2;
    try {
      const r = await facturerApporteur(a, new Date("2027-02-02T09:00:00Z"));
      expect(r.ok).toBe(true);
    } finally {
      panne.apres = null;
    }
    expect(pieces[debut]!["dateEcheance"]).toBe("10 février 2027");
  });

  it("avenant n° 4 pris d'effet le 15/01 : 30 jours avant le 01/02, le 10 ensuite", async () => {
    const avant = await apporteur("2.12", "2027-01-15");
    await commission(avant, "2027-01-20");
    expect((await facturer(avant, "2027-01-20")).dates).toEqual(["19 février 2027"]);
    const apres = await apporteur("2.12", "2027-01-15");
    await commission(apres, "2027-02-05");
    expect((await facturer(apres, "2027-02-05")).dates).toEqual(["10 mars 2027"]);
  });

  const DECEMBRE =
    "Elle est versée par virement au plus tard 30 jours après le paiement intégral de la dixième Journée.";

  it.each(["2.12", "2.13"])(
    "prime de décembre, contrat %s : la date de son règlement",
    async (v) => {
      const a = await apporteur(v);
      await prime(a, "2026-12", DECEMBRE, "2027-01-20");
      expect((await facturer(a, "2027-01-25")).dates).toEqual(["19 février 2027"]);
    },
  );

  it("2.13 : la prime de la même pièce n'écourte pas l'examen annoncé, la pièce garde sa date", async () => {
    const a = await apporteur("2.13");
    await prime(a, "2026-12", DECEMBRE, "2027-01-01");
    const commissionId = await commission(a, "2027-01-20");
    const presentation = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: a,
        siren: String(randomInt(100_000_000, 999_999_999)),
        denomination: "Essai-examen-contrat",
        personneNom: "x",
        personneEmail: "x",
        recueAt: new Date("2027-01-05"),
      },
      select: { id: true },
    });
    await prisma.commissionApporteur.update({
      where: { id: commissionId },
      data: { presentationId: presentation.id },
    });
    const piece = await facturer(a, "2027-01-25");
    expect(piece.commissions).toBe(2);
    expect(piece.dates).toEqual(["31 janvier 2027"]);
    examen.presentation = presentation.id;
    try {
      const { lireEspaceCommissions } =
        await import("@/features/apporteurs-reseau/espace-commissions");
      const { dateFr } = await import("@/features/apporteurs-reseau/autofacture-donnees");
      const espace = await lireEspaceCommissions(
        { id: a, regimeTva: "franchise_293b" },
        new Date("2027-01-26T09:00:00Z"),
      );
      const v = espace.entreprises.flatMap((e) => e.commissions)[0]!.verification;
      expect(v?.phase === "en_cours" && v.avantLe ? dateFr(v.avantLe) : null).toBe(
        "9 février 2027",
      );
      // La console : la limite de la seule commission (le 10), pas celle de la prime (31/01).
      const { lireVersementsEnExamen } =
        await import("@/features/apporteurs-reseau/versements-en-examen");
      const demande = vi
        .spyOn(prisma.teamMemberDemandeAppel, "findFirst")
        .mockResolvedValueOnce({ id: "d1" } as never);
      const tenue = (await lireVersementsEnExamen(new Date("2027-01-26T09:00:00Z"))).find(
        (x) => x.numero === piece.numero,
      );
      expect(demande).toHaveBeenCalled();
      expect(tenue && dateFr(tenue.limiteLe)).toBe("10 février 2027");
    } finally {
      examen.presentation = null;
    }
  });

  const DATE_FIXE = "Chaque niveau atteint est versé au plus tard le 10 septembre 2027.";

  it("prime 2027 : le 10 qui suit la facture sous 2.13, facture + 30 jours sous 2.12", async () => {
    const neuf = await apporteur("2.13");
    await prime(neuf, "2027-03", DATE_FIXE, "2027-04-06");
    expect((await facturer(neuf, "2027-04-12")).dates).toEqual(["10 mai 2027"]);
    const ancien = await apporteur("2.12");
    await prime(ancien, "2027-05", DATE_FIXE, "2027-04-06");
    expect((await facturer(ancien, "2027-04-12")).dates).toEqual(["12 mai 2027"]);
  });

  it("prime 2027 : la date du règlement quand elle est plus proche que le 10", async () => {
    const a = await apporteur("2.13");
    await prime(a, "2027-07", "La prime est versée au plus tard le 30 avril 2027.", "2027-04-06");
    expect((await facturer(a, "2027-04-12")).dates).toEqual(["30 avril 2027"]);
  });
});
