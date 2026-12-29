/**
 * Alertes, espace et relevé du versement mensuel (lot VM-3). Données FICTIVES, montants inventés.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/versement-mensuel-suites-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enExamen = vi.hoisted(() => new Set<string>());
vi.mock("@/features/apporteurs-reseau/examen-commission", async (original) => {
  const vrai = await original<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  const etat = async () => ({ enExamen: new Set(enExamen), nonRetenues: new Set<string>() });
  return { ...vrai, etatExamenPresentations: etat, etatExamenDansTransaction: etat };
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
    // Comme la vraie file : le journal garde la clé, et « déjà envoyé » s'y lit.
    const { prisma } = await import("@/lib/prisma");
    await prisma.emailLog.create({
      data: {
        template: String(a[0]),
        recipient: "essai@exemple.invalid",
        jobId: (a[4] as { jobId?: string } | undefined)?.jobId ?? null,
      },
    });
    return { enqueued: true };
  },
}));
vi.mock("@/features/apporteurs-reseau/paiement-telegram/annonce", () => ({
  annoncerAVirer: async (e: { numero: string; echeance: Date }) => {
    annonces.push(e);
    return true;
  },
  paiementTelegramActif: () => true,
  posterAvecBoutons: async () => 1,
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

describe.skipIf(!jetable)("versement mensuel : alertes, relevé, espace, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let M: typeof import("@/features/apporteurs-reseau/versement-du-mois");
  let A: typeof import("@/features/apporteurs-reseau/versement-alertes");
  let F: typeof import("@/features/apporteurs-reseau/facturation");
  const apporteurs: string[] = [];
  const factures: string[] = [];
  const clients: string[] = [];
  const challenges: string[] = [];
  const le = (jour: string) => new Date(`${jour}T09:00:00Z`);

  async function apporteur(
    version = "2.13",
    regimeTva: "franchise_293b" | "assujetti" = "franchise_293b",
  ): Promise<string> {
    const { encryptPii } = await import("@/lib/pii-crypto");
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: encryptPii("Alex"),
        nom: encryptPii(`Essai ${id.slice(0, 4)}`),
        email: encryptPii(`${id}@exemple.invalid`),
        emailHash: id,
        statut: "signe",
        signeParApporteurAt: new Date("2026-01-02T10:00:00Z"),
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        signatureApporteur: { version, signature: "essai" },
        adresse: encryptPii("1 rue de l'Essai, 75000 Paris"),
        siren: "732829320",
        regimeTva,
      },
    });
    return id;
  }

  async function factureClient(payeLe: string) {
    const court = randomUUID().slice(0, 8);
    const client = await prisma.client.create({
      data: { numero: `VM-${court}`, raisonSociale: `Client ${court}` },
    });
    clients.push(client.id);
    const paye = new Date(`${payeLe}T10:00:00Z`);
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `VM-FAC-${court}`,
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
    return facture.id;
  }

  async function commission(
    apporteurId: string,
    payeLe: string,
    montantCents = 1_000,
    extra: Record<string, unknown> = {},
  ) {
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: await factureClient(payeLe),
        activite: "implementation",
        factureHtCents: 4_000,
        montantCents,
        statut: "due",
        ...extra,
      },
    });
    return c.id;
  }

  async function facturer(apporteurId: string, jour: string): Promise<string> {
    const r = await F.facturerApporteur(apporteurId, le(jour));
    if (!r.ok) throw new Error(r.message);
    return r.numero;
  }

  const viderCourriels = async () => {
    courriels.length = 0;
    await prisma.emailLog.deleteMany({ where: { recipient: "essai@exemple.invalid" } });
  };

  beforeAll(async () => {
    process.env["APPORTEUR_VERSEMENT_MENSUEL_ENABLED"] = "true";
    ({ prisma } = await import("@/lib/prisma"));
    M = await import("@/features/apporteurs-reseau/versement-du-mois");
    F = await import("@/features/apporteurs-reseau/facturation");
    A = await import("@/features/apporteurs-reseau/versement-alertes");
  });

  afterAll(async () => {
    delete process.env["APPORTEUR_VERSEMENT_MENSUEL_ENABLED"];
    if (!prisma) return;
    await prisma.emailLog.deleteMany({ where: { recipient: "essai@exemple.invalid" } });
    const where = { apporteurId: { in: apporteurs } };
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.commissionApporteur.deleteMany({ where });
      for (const id of apporteurs)
        await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id::text = ${id}`;
      await tx.pieceAutofactureApporteur.deleteMany({ where });
      await tx.apporteurChangementIban.deleteMany({ where });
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

  const alertes = (code: string) =>
    courriels
      .filter((c) => c[0] === "qualiopi-alerte-interne")
      .map((c) => c[3] as { code: string; titre: string; message: string; cibleId: string })
      .filter((p) => p.code === code);

  const releve = async (id: string) => {
    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    return calculerReleve(await lireEntreeReleve(id, "2027-01", le("2027-02-01"))).contenu;
  };

  const espace = async (id: string, jour: string) => {
    const { lireEspaceCommissions } =
      await import("@/features/apporteurs-reseau/espace-commissions");
    return lireEspaceCommissions({ id, regimeTva: "franchise_293b" }, le(jour));
  };

  it("deux contrats : plus d'alerte par facture ; relevé = liste ; chacun sa phrase", async () => {
    const a = await apporteur("2.13");
    const b = await apporteur("2.12");
    await viderCourriels();
    annonces.length = 0;
    await commission(a, "2027-01-20", 125_000);
    await commission(b, "2027-01-25", 40_000);
    await facturer(a, "2027-01-21");
    await facturer(b, "2027-01-26");
    expect(alertes("apporteur_autofacture_a_virer")).toEqual([]);
    expect(annonces).toEqual([]);

    for (const id of [a, b]) {
      const total = (await M.lireVersementDuMois(le("2027-02-01"))).personnes.find(
        (p) => p.apporteurId === id,
      )!.totalGroupeCents;
      expect((await releve(id)).aVerser).toEqual({
        moisVersement: "2027-02",
        totalTtcCents: total,
      });
    }

    const deA = await espace(a, "2027-02-02");
    expect(deA.versementMensuel).toEqual({
      auDix: true,
      resume: [
        expect.stringMatching(
          /^Vos clients ont fini de payer en janvier : 1\s250,00 € HT\. Versement au plus tard le 10 février\.$/,
        ),
      ],
      prochain: { htCents: 125_000, quand: "au plus tard le 10 février" },
    });
    expect(deA.virements.map((v) => v.versement)).toEqual([
      "Versement au plus tard le 10 février.",
    ]);
    const deB = await espace(b, "2027-02-02");
    expect(deB.versementMensuel).toMatchObject({
      auDix: false,
      prochain: { htCents: 40_000, quand: "début février" },
    });
    // Après le 10 : la date due si elle est à venir, jamais une date passée.
    expect((await espace(b, "2027-02-15")).versementMensuel!.prochain!.quand).toBe(
      "au plus tard le 24 février 2027",
    );
    expect((await espace(b, "2027-02-25")).versementMensuel!.prochain!.quand).toBe("à venir");
    // Cloisonnement : rien de l'autre.
    expect(JSON.stringify(deB)).not.toContain("1250");
  });

  it("trois paliers, chacun une seule fois ; une pièce ancienne : une alerte à part", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-03-10", 2_000);
    await commission(a, "2027-01-10", 500);
    await facturer(a, "2027-01-11");
    await facturer(a, "2027-03-11");
    await viderCourriels();
    for (const jour of ["2027-04-01", "2027-04-01", "2027-04-02"])
      await A.passerAlertesVersement(le(jour));
    expect(alertes("apporteur_versement_pret")).toHaveLength(1);
    expect(alertes("apporteur_versement_pret")[0]!.titre).toContain("Versement de mars prêt");
    expect(alertes("apporteur_versement_a_part").filter((p) => p.cibleId === a)).toHaveLength(1);
    for (const jour of ["2027-04-08", "2027-04-08", "2027-04-09", "2027-04-09"])
      await A.passerAlertesVersement(le(jour));
    expect(alertes("apporteur_versement_reste")).toHaveLength(1);
    expect(alertes("apporteur_versement_dernier")).toHaveLength(1);
    await A.passerAlertesVersement(le("2027-04-12"));
    expect(alertes("apporteur_versement_dernier")).toHaveLength(1);
  });

  async function prime(
    apporteurId: string,
    e: { reglement: string; annee: string; payeLe: string; cents: number; publieLe?: string },
  ) {
    const challengeId = randomUUID();
    const primeId = randomUUID();
    challenges.push(challengeId);
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date(`${e.annee}-01`),
        finLe: new Date(`${e.annee}-31`),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: e.cents,
        reglement: e.reglement,
        statut: "publie",
        publieAt: new Date(e.publieLe ?? "2026-11-30"),
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: "validee",
        atteintLe: le(e.payeLe),
        nbJournees: 1,
        preuves: [{ factureId: "F0", journees: 1, payeeIntegralementLe: e.payeLe }],
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents: e.cents,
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

  it("prime de décembre facturée après le 10 : alerte et date avant l'échéance", async () => {
    const a = await apporteur("2.12");
    await prime(a, {
      reglement:
        "Elle est versée par virement au plus tard 30 jours après le paiement intégral de la dixième Journée.",
      annee: "2026-12",
      payeLe: "2026-12-28",
      cents: 200_000,
    });
    const numero = await facturer(a, "2027-01-12");
    await viderCourriels();
    annonces.length = 0;
    const { passerRappelsPaiements } =
      await import("@/features/apporteurs-reseau/paiement-telegram/rappels");
    for (const jour of ["2027-01-12", "2027-01-13"]) await A.passerAlertesVersement(le(jour));
    await passerRappelsPaiements(le("2027-01-13"));
    const lues = alertes("apporteur_versement_a_part").filter((p) => p.cibleId === a);
    expect(lues).toHaveLength(1);
    expect(lues[0]!.message).toContain("avant le 27/01/2027");
    expect(annonces.map((x) => x.numero)).toContain(numero);
    expect((await espace(a, "2027-01-13")).versementMensuel!.prochain).toEqual({
      htCents: 200_000,
      quand: "au plus tard le 27 janvier 2027",
    });
  });

  it("Telegram : une pièce de la liste du mois n'est pas annoncée une par une", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-05-20", 1_000);
    const numero = await facturer(a, "2027-05-21");
    annonces.length = 0;
    const { passerRappelsPaiements } =
      await import("@/features/apporteurs-reseau/paiement-telegram/rappels");
    for (const jour of ["2027-05-23", "2027-06-02"]) await passerRappelsPaiements(le(jour));
    expect(annonces.map((x) => x.numero)).not.toContain(numero);
  });

  it("prime 2027 : même mois et même total que la liste", async () => {
    const a = await apporteur("2.13");
    await prime(a, {
      reglement: "Chaque niveau atteint est versé au plus tard le 10 avril 2027.",
      annee: "2027-01",
      payeLe: "2027-02-12",
      cents: 100_000,
    });
    await facturer(a, "2027-02-20");
    await commission(a, "2027-02-22", 40_000);
    await facturer(a, "2027-02-23");
    const vue = (await espace(a, "2027-03-02")).versementMensuel!;
    expect(vue.resume).toHaveLength(1);
    expect(vue.resume[0]).toContain("payer en février");
    expect(vue.prochain!.htCents).toBe(140_000);
    const p = (await M.lireVersementDuMois(le("2027-03-02"))).personnes.find(
      (x) => x.apporteurId === a,
    )!;
    expect(p.totalGroupeCents).toBe(140_000);
  });

  it("prime 2027 validée après son mois : dans la liste tant que sa date le permet, sinon à part", async () => {
    const reglement = "Chaque niveau atteint est versé au plus tard le 10 juin 2027.";
    const a = await apporteur("2.13");
    // Payée le 05/01, mais le challenge finit le 31/01 : son mois est janvier, jamais plus tôt.
    await prime(a, { reglement, annee: "2027-01", payeLe: "2027-01-05", cents: 10_000 });
    await facturer(a, "2027-03-03");
    const lu = async (jour: string) => {
      const l = await M.lireVersementDuMois(le(jour));
      return {
        liste: l.personnes.find((p) => p.apporteurId === a)?.totalGroupeCents ?? 0,
        aPart: l.aPart.filter((x) => x.piece.apporteurId === a).length,
      };
    };
    expect(await lu("2027-03-04")).toEqual({ liste: 10_000, aPart: 0 });
    // Le 10/04 est la date de sa facture : la liste d'avril la porte encore, celle de mai plus.
    expect(await lu("2027-04-02")).toEqual({ liste: 10_000, aPart: 0 });
    expect(await lu("2027-05-04")).toEqual({ liste: 0, aPart: 1 });
  });

  it("prime due un autre mois que le paiement : l'espace ne dit pas « vos clients ont fini de payer »", async () => {
    const p = {
      reglement: "Chaque niveau atteint est versé au plus tard le 10 juin 2027.",
      annee: "2027-01",
      payeLe: "2027-01-20",
      cents: 10_000,
      publieLe: "2027-02-10",
    };
    const a = await apporteur("2.13");
    const b = await apporteur("2.13");
    await prime(a, p);
    await prime(b, p);
    await commission(b, "2027-02-11", 4_000);
    await facturer(a, "2027-02-12");
    await facturer(b, "2027-02-12");
    expect((await espace(a, "2027-02-13")).versementMensuel!.resume).toEqual([
      expect.stringMatching(/^Prime due en février : 100,00 € HT\./),
    ]);
    expect((await espace(b, "2027-02-13")).versementMensuel!.resume).toEqual([
      expect.stringMatching(/^Commissions et primes dues en février : 140,00 € HT\./),
    ]);
    // La liste compte le même mois : rien à virer en février, tout en mars.
    const lu = async (jour: string) => {
      const l = await M.lireVersementDuMois(le(jour));
      return {
        liste: l.personnes.find((x) => x.apporteurId === a)?.totalGroupeCents ?? 0,
        aPart: l.aPart.filter((x) => x.piece.apporteurId === a).length,
      };
    };
    expect(await lu("2027-02-13")).toEqual({ liste: 0, aPart: 0 });
    expect(await lu("2027-03-02")).toEqual({ liste: 10_000, aPart: 0 });
  });

  it("reprise en attente : le relevé le dit, sans la déduire", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-01-20", 30_000);
    await facturer(a, "2027-01-21");
    await commission(a, "2026-11-05", -10_000, { statut: "reprise" });
    expect((await releve(a)).aVerser).toEqual({
      moisVersement: "2027-02",
      totalTtcCents: 30_000,
      repriseEnAttenteCents: 10_000,
    });
  });

  it("avenant n° 4 : « le 10 » n'est dit qu'après le mois de prise d'effet", async () => {
    const a = await apporteur("2.12");
    await prisma.apporteurAvenant.create({
      data: {
        apporteurId: a,
        numero: 1,
        versionCible: "2.13",
        versionDepart: "2.12",
        texteAvenant: "essai",
        texteAvenantSha256: "a".repeat(64),
        texteContratSha256: "a".repeat(64),
        statut: "enregistre",
        enregistreAt: new Date("2027-01-15T10:00:00Z"),
      },
    });
    const { contratAuDixDe } = await import("@/features/apporteurs-reseau/espace-commissions");
    expect(await contratAuDixDe(a, le("2027-01-20"))).toBe(false);
    expect(await contratAuDixDe(a, le("2027-02-02"))).toBe(true);
  });

  it("réglage éteint : aucune alerte, relevé et espace sans rien de neuf", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-01-20", 1_000);
    await facturer(a, "2027-01-21");
    delete process.env["APPORTEUR_VERSEMENT_MENSUEL_ENABLED"];
    try {
      await viderCourriels();
      expect(await A.passerAlertesVersement(le("2027-02-01"))).toEqual({ mois: 0, aPart: 0 });
      expect(courriels).toEqual([]);
      expect(await releve(a)).not.toHaveProperty("aVerser");
      const vue = await espace(a, "2027-02-02");
      expect(vue).not.toHaveProperty("versementMensuel");
      expect(vue.virements[0]).not.toHaveProperty("versement");
    } finally {
      process.env["APPORTEUR_VERSEMENT_MENSUEL_ENABLED"] = "true";
    }
  });

  it("personne gelée : ni « à virer » ni « à part », une seule alerte avec le lien de la demande", async () => {
    const a = await apporteur();
    await viderCourriels();
    await commission(a, "2027-01-20", 125_000);
    await facturer(a, "2027-01-21");
    const demandeId = randomUUID();
    await prisma.$transaction([
      prisma.$executeRaw`SET LOCAL session_replication_role = replica`,
      prisma.apporteurChangementIban.create({
        data: {
          id: demandeId,
          apporteurId: a,
          statut: "a_confirmer",
          iban: `enc:v2:${"0".repeat(24)}:ab:${"0".repeat(32)}`,
          ibanEmpreinte: "a".repeat(64),
          ibanFin4: "0000",
          origine: "console",
          demandeeAt: le("2027-02-08"),
        },
      }),
    ]);
    const lu = await M.lireVersementDuMois(le("2027-02-09"));
    expect(A.piecesAReglerAPart(lu, le("2027-02-20")).map((x) => x.apporteurId)).not.toContain(a);
    courriels.length = 0;
    await A.passerAlertesVersement(le("2027-02-09"));
    await A.passerAlertesVersement(le("2027-02-09"));
    const gelees = alertes("apporteur_virement_gele").filter((p) => p.cibleId === a);
    expect(gelees).toHaveLength(1);
    expect((gelees[0] as { chemin?: string }).chemin).toBe(
      `apporteurs/changements-de-compte/${demandeId}`,
    );
    for (const c of courriels) {
      const p = c[3] as { code: string; titre: string; cibleId: string };
      const duGel = ["apporteur_virement_gele", "apporteur_virement_gele_echeance"];
      if (!duGel.includes(p.code)) expect(p.cibleId).not.toBe(a);
    }
    // La veille de la date limite (10/02) : la seconde alerte est partie, une seule fois.
    expect(alertes("apporteur_virement_gele_echeance").filter((p) => p.cibleId === a)).toHaveLength(
      1,
    );
  });

  it("personne gelée proche de la date limite : une seconde alerte datée, une seule fois", async () => {
    const a = await apporteur("2.13");
    await commission(a, "2027-01-20", 125_000);
    await facturer(a, "2027-01-21");
    await viderCourriels();
    await prisma.$transaction([
      prisma.$executeRaw`SET LOCAL session_replication_role = replica`,
      prisma.apporteurChangementIban.create({
        data: {
          id: randomUUID(),
          apporteurId: a,
          statut: "confirmee",
          iban: `enc:v2:${"0".repeat(24)}:ab:${"0".repeat(32)}`,
          ibanEmpreinte: "b".repeat(64),
          ibanFin4: "0000",
          origine: "console",
          demandeeAt: le("2027-01-25"),
          confirmeeAt: le("2027-01-25"),
        },
      }),
    ]);
    const datees = () => alertes("apporteur_virement_gele_echeance").filter((p) => p.cibleId === a);
    await A.passerAlertesVersement(le("2027-02-01"));
    expect(datees()).toEqual([]);
    for (const jour of ["2027-02-05", "2027-02-08", "2027-02-10", "2027-02-14", "2027-02-19"])
      await A.passerAlertesVersement(le(jour));
    expect(datees()).toHaveLength(1);
    expect(datees()[0]!.titre).toContain("10 février 2027");
  });
});
