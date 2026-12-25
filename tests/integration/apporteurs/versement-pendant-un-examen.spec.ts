/**
 * VERSEMENT DIFFÉRÉ PENDANT UN EXAMEN, CONTRE UN VRAI POSTGRES.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/versement-pendant-un-examen.spec.ts
 *
 * Une commission dont l'appel d'origine est en examen (`controle = doute` sur la ligne d'appel de la demande)
 * est facturée mais pas versée tant que l'examen est ouvert ; un appel non retenu n'est ni facturé ni versé.
 * Rien n'est écrit sur la commission : la retenue est déduite de la ligne d'appel.
 *
 * Les deux ordres de course sont joués pour de vrai, avec deux connexions :
 *   · l'examen s'ouvre AVANT le verrou du versement : le versement le voit et ne paie pas ;
 *   · le versement tient son verrou : l'écriture de l'examen ATTEND, puis passe après.
 *
 * Isolation des transactions : celle de Prisma, `READ COMMITTED` (aucun niveau n'est demandé).
 * L'exclusion repose donc sur le verrou partagé des demandes (`FOR SHARE`) + la relecture sous verrou,
 * pas sur l'isolation.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE. Il REFUSE de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const hoteAdmis = ["localhost", "127.0.0.1", "postgres"].includes(u.hostname);
  if (!hoteAdmis || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base non jetable (hôte « ${u.hostname} », base « ${base} »).`);
  }
  return { ok: true };
});
void env;

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  /** Appelée DANS la transaction, après le verrou des demandes et avant la relecture. */
  pauseSousVerrou: null as null | (() => Promise<void>),
  /** Panne de lecture simulée de l'état d'examen. */
  panne: false,
}));

vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getObjectBufferR2: async () => Buffer.from("%PDF-1.4"),
  isR2Configured: () => true,
  putObjectR2: async () => undefined,
  uploadToR2: async () => undefined,
  deleteObjectR2: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyer: async () => "envoye",
}));
// Le rendu du PDF et son dépôt (identité de l'organisme, polices, R2) ne sont pas l'objet : le PDF imprime
// le total reçu, en franchise de TVA. Tout le reste de `commissions.ts` est réel.
vi.mock("@/features/apporteurs-reseau/commissions", async (importOriginal) => {
  const reel = await importOriginal<Record<string, unknown>>();
  const { prisma: base } = await import("@/lib/prisma");
  const { totalTtcPieceCents } = await import("@/features/apporteurs-reseau/autofacture-donnees");
  return {
    ...reel,
    genererPdfAutofacture: async (e: {
      apporteurId: string;
      numero: string;
      commissionIds: string[];
      tentative?: string;
    }) => {
      const [ap, lignes] = await Promise.all([
        base.apporteurReseau.findUniqueOrThrow({
          where: { id: e.apporteurId },
          select: { regimeTva: true, numeroTva: true },
        }),
        base.commissionApporteur.findMany({
          where: { id: { in: e.commissionIds } },
          select: { montantCents: true },
        }),
      ]);
      const ht = lignes.reduce((t, l) => t + Math.abs(l.montantCents ?? 0), 0);
      const ttc = totalTtcPieceCents(
        ap.regimeTva,
        lignes.map((l) => Math.abs(l.montantCents ?? 0)),
      );
      return {
        r2Key: `essai/${e.apporteurId}/${e.numero}.${e.tentative ?? "x"}.pdf`,
        cleDefinitive: `essai/${e.apporteurId}/${e.numero}.pdf`,
        buffer: Buffer.from("%PDF-1.4"),
        filename: `${e.numero}.pdf`,
        totalTtcCents: ttc,
        regimeTva: ap.regimeTva as "assujetti" | "franchise_293b",
        numeroTva: ap.numeroTva ?? null,
        totalHtCents: ht,
        totalTvaCents: ttc - ht,
      };
    },
    publierPdfApresCommit: async () => new Map<string, string>(),
    supprimerPdfTentatives: async () => undefined,
  };
});
vi.mock("@/features/apporteurs-reseau/paiement-telegram/annonce", () => ({
  annoncerAVirer: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireEntrepriseParSiren: async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true, francaise: true, naf: "7022Z" },
  }),
}));
vi.mock("@/features/apporteurs-reseau/examen-commission", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  return {
    ...reel,
    etatExamenPresentations: async (...a: Parameters<typeof reel.etatExamenPresentations>) => {
      if (h.panne) throw new Error("panne de lecture simulée");
      return reel.etatExamenPresentations(...a);
    },
    detailExamenPresentations: async (...a: Parameters<typeof reel.detailExamenPresentations>) => {
      if (h.panne) throw new Error("panne de lecture simulée");
      return reel.detailExamenPresentations(...a);
    },
    etatExamenDansTransaction: async (...a: Parameters<typeof reel.etatExamenDansTransaction>) => {
      if (h.pauseSousVerrou) await h.pauseSousVerrou();
      return reel.etatExamenDansTransaction(...a);
    },
  };
});

import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import {
  etatExamenPresentations,
  filtreHorsExamen,
  horsExamen,
  MESSAGE_VERSEMENT_EN_ATTENTE,
} from "../../../src/features/apporteurs-reseau/examen-commission";
import { lireEspaceCommissions } from "../../../src/features/apporteurs-reseau/espace-commissions";
import {
  facturerApporteur,
  lireVirementsAFaire,
  MESSAGE_FACTURATION_EN_EXAMEN,
  marquerVerse,
} from "../../../src/features/apporteurs-reseau/facturation";

const SIREN = "987654324";
const IBAN = "FR7630006000011234567890189";
const PREFIXE = "Versement-examen-";

const apporteurs: string[] = [];
const presentations: string[] = [];

async function semerApporteur(assujetti = false): Promise<string> {
  const court = randomUUID().slice(0, 8);
  const email = `${PREFIXE}${court}@example.test`;
  const maintenant = new Date();
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      telephone: encryptPii("0102030405")!,
      siren: SIREN,
      denomination: `${PREFIXE}${court}`,
      adresse: "1 rue de l'Essai, 75001 Paris",
      statutJuridique: "micro_entrepreneur",
      regimeTva: assujetti ? "assujetti" : "franchise_293b",
      ...(assujetti ? { numeroTva: "FR12345678901" } : {}),
      iban: encryptPii(IBAN)!,
      signeParApporteurAt: maintenant,
      signeParSocieteAt: maintenant,
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
    },
    select: { id: true },
  });
  apporteurs.push(a.id);
  return a.id;
}

async function semerPresentation(apporteurId: string, recueAt = new Date()): Promise<string> {
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren: "123456782",
      denomination: `${PREFIXE}societe`,
      personneNom: encryptPii("Personne")!,
      personneEmail: encryptPii("p@example.test")!,
      recueAt,
    },
    select: { id: true },
  });
  presentations.push(p.id);
  return p.id;
}

async function semerCommission(
  apporteurId: string,
  presentationId: string | null,
  o: { montant?: number; parrainage?: boolean } = {},
): Promise<string> {
  const c = await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      presentationId,
      factureId: randomUUID(),
      parrainage: o.parrainage ?? false,
      activite: "formation",
      factureHtCents: 100000,
      montantCents: o.montant ?? 10000,
      statut: "due",
    },
    select: { id: true },
  });
  return c.id;
}

/**
 * Une demande de régime `appel_v4` + sa ligne d'appel (`appelContactId`), née de l'appel :
 * `recueAt` de la présentation = `declareAt` de la ligne, sauf `nee: false`.
 */
async function semerAppel(
  presentationId: string,
  o: {
    controle: string;
    regime?: string | null;
    nee?: boolean;
    forcee?: boolean;
    autreLigne?: string;
  },
): Promise<{ demandeId: string; ligneId: string }> {
  const p = await prisma.presentationEntreprise.findUniqueOrThrow({
    where: { id: presentationId },
    select: { recueAt: true, apporteurId: true },
  });
  const demandeId = randomUUID();
  const ligneId = randomUUID();
  const declareAt = o.nee === false ? new Date(p.recueAt.getTime() - 3_600_000) : p.recueAt;
  await prisma.teamMemberDemande.create({
    data: {
      id: demandeId,
      submissionId: randomUUID(),
      memberId: randomUUID(),
      informe: "avec_coordonnees",
      regime: o.regime === undefined ? "appel_v4" : o.regime,
      presentationId,
    },
  });
  await prisma.teamMemberDemandeAppel.create({
    data: {
      id: ligneId,
      demandeId,
      auteur: "apporteur",
      nature: "contact",
      faitAt: declareAt,
      declareAt,
      moyen: "telephone",
      controle: o.controle,
    },
  });
  if (o.autreLigne) {
    await prisma.teamMemberDemandeAppel.create({
      data: {
        demandeId,
        auteur: "apporteur",
        nature: "essai",
        faitAt: declareAt,
        declareAt,
        moyen: "telephone",
        controle: o.autreLigne,
      },
    });
  }
  // `appelContactId` est posé APRÈS : la ligne regardée est celle-là, jamais une autre.
  await prisma.teamMemberDemande.update({
    where: { id: demandeId },
    data: { appelContactId: ligneId },
  });
  if (o.forcee) {
    await prisma.apporteurAffectationForcee.create({
      data: {
        apporteurId: p.apporteurId,
        siren: "123456782",
        presentationId,
        demandeId,
        motif: "motif d'essai suffisamment long",
        parId: "admin-test",
      },
    });
  }
  return { demandeId, ligneId };
}

async function changerControle(ligneId: string, controle: string): Promise<void> {
  await prisma.teamMemberDemandeAppel.update({ where: { id: ligneId }, data: { controle } });
}

/** L'écriture d'une décision d'examen : verrou exclusif de la demande, puis la ligne. */
async function decider(
  demandeId: string,
  ligneId: string,
  controle: string,
  avantCommit?: () => Promise<void>,
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM team_member_demandes WHERE id = ${demandeId}::uuid FOR UPDATE`;
      await tx.teamMemberDemandeAppel.update({ where: { id: ligneId }, data: { controle } });
      if (avantCommit) await avantCommit();
    },
    { timeout: 20_000 },
  );
}

const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function ligne(id: string) {
  return prisma.commissionApporteur.findUniqueOrThrow({
    where: { id },
    select: { statut: true, autofactureNumero: true, verseeAt: true, montantCents: true },
  });
}

/** Facture puis rend le numéro de l'autofacture. */
async function facturer(apporteurId: string): Promise<string> {
  const r = await facturerApporteur(apporteurId);
  if (!r.ok) throw new Error(`facturation refusée : ${r.message}`);
  return r.numero;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
  // Les pièces émises par un passage précédent ne s'effacent pas (tables en ajout seul) : la série repart
  // au-dessus d'un numéro propre à cette exécution, jamais sur un numéro déjà pris par un autre apporteur.
  const annee = Number(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(
      new Date(),
    ),
  );
  const seq = Math.floor((Date.now() - 1_700_000_000_000) / 1000) * 50;
  await prisma.commissionApporteur.create({
    data: {
      apporteurId: await semerApporteur(),
      factureId: randomUUID(),
      activite: "formation",
      factureHtCents: 0,
      montantCents: 0,
      statut: "annulee",
      autofactureNumero: `AXI-APP-${annee}-${String(seq).padStart(4, "0")}`,
    },
  });
});

beforeEach(() => {
  h.pauseSousVerrou = null;
  h.panne = false;
});

afterAll(async () => {
  // Ménage au mieux : les tables en ajout seul gardent leurs lignes (base jetable).
  try {
    await prisma.teamMemberDemandeAppel.deleteMany({
      where: {
        demandeId: {
          in: (
            await prisma.teamMemberDemande.findMany({
              where: { presentationId: { in: presentations } },
              select: { id: true },
            })
          ).map((d) => d.id),
        },
      },
    });
    await prisma.apporteurAffectationForcee.deleteMany({
      where: { presentationId: { in: presentations } },
    });
    await prisma.teamMemberDemande.deleteMany({ where: { presentationId: { in: presentations } } });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: presentations } } });
  } catch {
    // table en ajout seul ou clé étrangère : sans conséquence sur une base jetable.
  }
  await prisma.$disconnect();
});

describe("aucun examen : résultats identiques à aujourd'hui", () => {
  it("facture puis verse la commission, une seule fois", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const numero = await facturer(a);
    const v = await marquerVerse(a, new Date(), numero);
    expect(v).toMatchObject({ ok: true, totalCents: 10000 });
    expect((await ligne(c)).statut).toBe("versee");
    const deux = await marquerVerse(a, new Date(), numero);
    expect(deux).toEqual({ ok: false, message: "Aucun virement à confirmer." });
  });

  it("une demande d'un autre régime ne retient rien", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "doute", regime: "garde_v3" });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true });
    expect((await ligne(c)).statut).toBe("versee");
  });
});

describe("appel en examen : facturé, pas versé", () => {
  it("l'autofacture part, le virement attend, puis part une seule fois à la fin de l'examen", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const { ligneId } = await semerAppel(p, { controle: "doute" });

    const numero = await facturer(a);
    expect((await ligne(c)).autofactureNumero).toBe(numero);

    const refus = await marquerVerse(a, new Date(), numero);
    expect(refus).toEqual({ ok: false, message: MESSAGE_VERSEMENT_EN_ATTENTE });
    expect((await ligne(c)).statut).toBe("due");
    expect((await lireVirementsAFaire()).filter((v) => v.apporteurId === a)).toEqual([]);

    // L'examen est maintenu (la ligne n'est plus en doute) : payé, et une seule fois.
    await changerControle(ligneId, "coherent");
    const aFaire = (await lireVirementsAFaire()).filter((v) => v.apporteurId === a);
    expect(aFaire).toHaveLength(1);
    expect(aFaire[0]!.totalCents).toBe(10000);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({
      ok: true,
      totalCents: 10000,
    });
    expect((await ligne(c)).statut).toBe("versee");
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: false });
  });

  it("autofacture mixte : le virement est partiel, la ligne en examen attend", async () => {
    const a = await semerApporteur();
    const pLibre = await semerPresentation(a);
    const pExamen = await semerPresentation(a);
    const libre = await semerCommission(a, pLibre, { montant: 7000 });
    const retenue = await semerCommission(a, pExamen, { montant: 3000 });
    const { ligneId } = await semerAppel(pExamen, { controle: "doute" });

    const numero = await facturer(a);
    expect((await ligne(libre)).autofactureNumero).toBe(numero);
    expect((await ligne(retenue)).autofactureNumero).toBe(numero);

    const aFaire = (await lireVirementsAFaire()).filter((v) => v.apporteurId === a);
    expect(aFaire.map((v) => v.totalCents)).toEqual([7000]);

    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true, totalCents: 7000 });
    expect((await ligne(libre)).statut).toBe("versee");
    expect((await ligne(retenue)).statut).toBe("due");

    // Fin de l'examen : le complément part, et lui seul.
    await changerControle(ligneId, "coherent");
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true, totalCents: 3000 });
    expect((await ligne(retenue)).statut).toBe("versee");
  });

  it("la part du parrain suit la présentation du filleul", async () => {
    const filleul = await semerApporteur();
    const parrain = await semerApporteur();
    const p = await semerPresentation(filleul);
    const part = await semerCommission(parrain, p, { parrainage: true, montant: 1000 });
    const { ligneId } = await semerAppel(p, { controle: "doute" });
    const numero = await facturer(parrain);
    expect(await marquerVerse(parrain, new Date(), numero)).toEqual({
      ok: false,
      message: MESSAGE_VERSEMENT_EN_ATTENTE,
    });
    expect((await ligne(part)).statut).toBe("due");
    await changerControle(ligneId, "coherent");
    expect(await marquerVerse(parrain, new Date(), numero)).toMatchObject({ ok: true });
  });

  it("deux commandes d'une même présentation sont toutes deux retenues", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c1 = await semerCommission(a, p, { montant: 2000 });
    const c2 = await semerCommission(a, p, { montant: 3000 });
    await semerAppel(p, { controle: "doute" });
    const numero = await facturer(a);
    expect((await ligne(c1)).autofactureNumero).toBe(numero);
    expect((await ligne(c2)).autofactureNumero).toBe(numero);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: false });
    expect((await ligne(c1)).statut).toBe("due");
    expect((await ligne(c2)).statut).toBe("due");
  });

  it("une prime sans présentation est toujours payée", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const retenue = await semerCommission(a, p, { montant: 4000 });
    const prime = await semerCommission(a, null, { montant: 6000 });
    await semerAppel(p, { controle: "doute" });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true, totalCents: 6000 });
    expect((await ligne(prime)).statut).toBe("versee");
    expect((await ligne(retenue)).statut).toBe("due");
  });
});

describe("appel non retenu : ni facturé ni versé", () => {
  it("n'entre pas dans l'autofacture et n'est jamais versé", async () => {
    const a = await semerApporteur();
    const p1 = await semerPresentation(a);
    const p2 = await semerPresentation(a);
    const non = await semerCommission(a, p1, { montant: 4000 });
    const bon = await semerCommission(a, p2, { montant: 6000 });
    await semerAppel(p1, { controle: "non_retenue" });
    const numero = await facturer(a);
    expect((await ligne(non)).autofactureNumero).toBeNull();
    expect((await ligne(bon)).autofactureNumero).toBe(numero);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true, totalCents: 6000 });
    expect((await ligne(non)).statut).toBe("due");
  });

  it("seule, elle n'est pas facturée", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const non = await semerCommission(a, p);
    await semerAppel(p, { controle: "non_retenue" });
    expect(await facturerApporteur(a)).toMatchObject({ ok: false });
    expect((await ligne(non)).autofactureNumero).toBeNull();
    // Rien n'est tenté (pas de rattrapage de facturation) : le message est celui de « rien à confirmer ».
    expect(await marquerVerse(a)).toEqual({ ok: false, message: "Aucun virement à confirmer." });
    expect((await ligne(non)).statut).toBe("due");
  });
});

describe("compensation : une ligne en examen n'est pas soldée", () => {
  it("la ligne en examen attend, sans facture ; l'autre est compensée", async () => {
    const a = await semerApporteur();
    const origine = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 100000,
        montantCents: 50000,
        statut: "versee",
        autofactureNumero: `AXI-APP-2025-${Math.floor(Math.random() * 900000 + 100000)}`,
        releveMois: "2025-11",
        autofactureEmiseAt: new Date("2025-11-20T10:00:00Z"),
        verseeAt: new Date("2025-11-25T10:00:00Z"),
      },
      select: { id: true },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "reprise",
        palier: `reprise-de:${origine.id}`,
        factureHtCents: 0,
        montantCents: -20000,
        statut: "reprise",
      },
    });
    const pLibre = await semerPresentation(a);
    const pExamen = await semerPresentation(a);
    const libre = await semerCommission(a, pLibre, { montant: 5000 });
    const retenue = await semerCommission(a, pExamen, { montant: 6000 });
    const { ligneId } = await semerAppel(pExamen, { controle: "doute" });

    const r = await facturerApporteur(a);
    expect(r.ok).toBe(true);
    expect((await ligne(libre)).statut).toBe("versee");
    const apres = await ligne(retenue);
    expect(apres.statut).toBe("due");
    expect(apres.autofactureNumero).toBeNull();
    await changerControle(ligneId, "coherent");
  });
});

describe("espace de l'apporteur : « virement à venir » suit le virement réel", () => {
  it("une ligne facturée en examen n'est pas comptée ; sans examen, le montant entier ; panne : relancée", async () => {
    const a = await semerApporteur();
    const pLibre = await semerPresentation(a);
    const pExamen = await semerPresentation(a);
    await semerCommission(a, pLibre, { montant: 7000 });
    await semerCommission(a, pExamen, { montant: 3000 });
    const { ligneId } = await semerAppel(pExamen, { controle: "doute" });
    await facturer(a);

    const ht = async () =>
      (await lireEspaceCommissions({ id: a, regimeTva: "franchise_293b" })).virements.map(
        (v) => v.montants?.htCents,
      );
    expect(await ht()).toEqual([7000]);
    // Non retenu : même chemin, la ligne n'est pas comptée.
    await changerControle(ligneId, "non_retenue");
    expect(await ht()).toEqual([7000]);
    // Fin de l'examen : le montant entier.
    await changerControle(ligneId, "coherent");
    expect(await ht()).toEqual([10000]);
    // La console donne le même montant que l'espace pendant l'examen.
    await changerControle(ligneId, "doute");
    const console = (await lireVirementsAFaire()).filter((v) => v.apporteurId === a);
    expect(console.map((v) => v.totalCents)).toEqual([7000]);
  });

  it("panne de lecture de l'examen : la page ne casse pas, mais ne montre aucun virement (jamais un montant entier)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p, { montant: 4000 });
    await semerAppel(p, { controle: "doute" });
    await facturer(a);
    h.panne = true;
    try {
      const v = await lireEspaceCommissions({ id: a, regimeTva: "franchise_293b" });
      expect(v.virements).toEqual([]);
      expect(v.entreprises).toHaveLength(1);
    } finally {
      h.panne = false;
    }
  });
});

describe("« virement fait » sans numéro : l'examen d'une ligne non facturée ne bloque pas les autres pièces", () => {
  it("les pièces déjà émises se confirment, la ligne en examen reste due et non facturée", async () => {
    const a = await semerApporteur();
    const pEmise = await semerPresentation(a);
    const emise = await semerCommission(a, pEmise, { montant: 30000 });
    const numero = await facturer(a);
    expect((await ligne(emise)).autofactureNumero).toBe(numero);

    // Une reprise de 20 000 et une nouvelle ligne de 6 000 en examen : la facturation compenserait, mais la ligne
    // en examen n'y entre pas, donc « les commissions restantes attendent l'examen d'un appel ».
    const origine = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 100000,
        montantCents: 50000,
        statut: "versee",
        autofactureNumero: `AXI-APP-2025-${Math.floor(Math.random() * 900000 + 100000)}`,
        releveMois: "2025-11",
        autofactureEmiseAt: new Date("2025-11-20T10:00:00Z"),
        verseeAt: new Date("2025-11-25T10:00:00Z"),
      },
      select: { id: true },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "reprise",
        palier: `reprise-de:${origine.id}`,
        factureHtCents: 0,
        montantCents: -20000,
        statut: "reprise",
      },
    });
    const pExamen = await semerPresentation(a);
    const enExamen = await semerCommission(a, pExamen, { montant: 6000 });
    await semerAppel(pExamen, { controle: "doute" });
    expect(await facturerApporteur(a)).toMatchObject({
      ok: false,
      message: MESSAGE_FACTURATION_EN_EXAMEN,
    });

    const r = await marquerVerse(a);
    expect(r).toMatchObject({ ok: true, numeros: [numero] });
    expect((await ligne(emise)).statut).toBe("versee");
    const apres = await ligne(enExamen);
    expect(apres.statut).toBe("due");
    expect(apres.autofactureNumero).toBeNull();
  });
});

describe("virement partiel : calcul par complément", () => {
  it("avoir imputé plus grand que la part à verser : le message dit l'examen, rien n'est versé", async () => {
    const a = await semerApporteur();
    const origine = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 100000,
        montantCents: 50000,
        statut: "versee",
        autofactureNumero: `AXI-APP-2025-${Math.floor(Math.random() * 900000 + 100000)}`,
        releveMois: "2025-11",
        autofactureEmiseAt: new Date("2025-11-20T10:00:00Z"),
        verseeAt: new Date("2025-11-25T10:00:00Z"),
      },
      select: { id: true },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "reprise",
        palier: `reprise-de:${origine.id}`,
        factureHtCents: 0,
        montantCents: -5000,
        statut: "reprise",
      },
    });
    const pLibre = await semerPresentation(a);
    const pExamen = await semerPresentation(a);
    const libre = await semerCommission(a, pLibre, { montant: 3000 });
    const retenue = await semerCommission(a, pExamen, { montant: 7000 });
    await semerAppel(pExamen, { controle: "doute" });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toEqual({
      ok: false,
      message: MESSAGE_VERSEMENT_EN_ATTENTE,
    });
    expect((await ligne(libre)).statut).toBe("due");
    expect((await ligne(retenue)).statut).toBe("due");
  });

  it("assujetti à la TVA : les deux versements retombent exactement sur le TTC de la pièce", async () => {
    const a = await semerApporteur(true);
    const pLibre = await semerPresentation(a);
    const pExamen = await semerPresentation(a);
    const libre = await semerCommission(a, pLibre, { montant: 1002 });
    const retenue = await semerCommission(a, pExamen, { montant: 1002 });
    const { ligneId } = await semerAppel(pExamen, { controle: "doute" });
    const numero = await facturer(a);
    // TTC de la pièce : 2004 HT + 401 de TVA = 2405 ; la ligne en examen part plus tard à son propre TTC (1202).
    const premier = await marquerVerse(a, new Date(), numero);
    expect(premier).toMatchObject({ ok: true, totalCents: 1203 });
    expect((await ligne(libre)).statut).toBe("versee");
    expect((await ligne(retenue)).statut).toBe("due");
    await changerControle(ligneId, "coherent");
    const second = await marquerVerse(a, new Date(), numero);
    expect(second).toMatchObject({ ok: true, totalCents: 1202 });
  });

  it("le virement à faire de la console est partiel, au même complément", async () => {
    const a = await semerApporteur(true);
    const pLibre = await semerPresentation(a);
    const pExamen = await semerPresentation(a);
    await semerCommission(a, pLibre, { montant: 1002 });
    await semerCommission(a, pExamen, { montant: 1002 });
    await semerAppel(pExamen, { controle: "doute" });
    await facturer(a);
    const aFaire = (await lireVirementsAFaire()).filter((v) => v.apporteurId === a);
    expect(aFaire.map((v) => v.totalCents)).toEqual([1203]);
  });
});

describe("présentations non concernées", () => {
  it("une présentation antérieure à l'appel n'est pas retenue", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "doute", nee: false });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true });
    expect((await ligne(c)).statut).toBe("versee");
  });

  it("une présentation forcée n'est pas retenue", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "non_retenue", forcee: true });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true });
    expect((await ligne(c)).statut).toBe("versee");
  });

  it("une autre ligne que `appelContactId` est sans effet", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "ok", autreLigne: "doute" });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true });
    expect((await ligne(c)).statut).toBe("versee");
  });
});

describe("lecture de l'état d'examen", () => {
  it("rend les deux ensembles, disjoints", async () => {
    const a = await semerApporteur();
    const p1 = await semerPresentation(a);
    const p2 = await semerPresentation(a);
    await semerAppel(p1, { controle: "doute" });
    await semerAppel(p2, { controle: "non_retenue" });
    const e = await etatExamenPresentations(prisma, [p1, p2]);
    expect([...e.enExamen]).toEqual([p1]);
    expect([...e.nonRetenues]).toEqual([p2]);
  });

  it("deux demandes contradictoires sur une même présentation : non retenu l'emporte sur l'examen", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerAppel(p, { controle: "doute" });
    await semerAppel(p, { controle: "non_retenue" });
    const e = await etatExamenPresentations(prisma, [p]);
    expect([...e.nonRetenues]).toEqual([p]);
    expect([...e.enExamen]).toEqual([]);
    // Même résultat quel que soit l'ordre de création des deux demandes.
    const p2 = await semerPresentation(a);
    await semerAppel(p2, { controle: "non_retenue" });
    await semerAppel(p2, { controle: "doute" });
    const e2 = await etatExamenPresentations(prisma, [p2]);
    expect([...e2.nonRetenues]).toEqual([p2]);
    expect([...e2.enExamen]).toEqual([]);
  });

  it("table ou colonne absente : ensembles vides ; toute autre panne est relancée", async () => {
    const vide = {
      findMany: async () => {
        throw Object.assign(new Error("x"), { code: "P2021" });
      },
    };
    const db = { teamMemberDemande: vide } as unknown as Parameters<
      typeof etatExamenPresentations
    >[0];
    const e = await etatExamenPresentations(db);
    expect(e.enExamen.size + e.nonRetenues.size).toBe(0);
    const col = {
      findMany: async () => {
        throw Object.assign(new Error("x"), { code: "P2022" });
      },
    };
    const e2 = await etatExamenPresentations({ teamMemberDemande: col } as unknown as Parameters<
      typeof etatExamenPresentations
    >[0]);
    expect(e2.enExamen.size).toBe(0);
    const casse = {
      findMany: async () => {
        throw new Error("connexion perdue");
      },
    };
    await expect(
      etatExamenPresentations({ teamMemberDemande: casse } as unknown as Parameters<
        typeof etatExamenPresentations
      >[0]),
    ).rejects.toThrow("connexion perdue");
  });

  it("`horsExamen` garde les lignes sans présentation (notIn seul les exclurait)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const sans = await semerCommission(a, null);
    const avec = await semerCommission(a, p);
    const trouvees = await prisma.commissionApporteur.findMany({
      where: { id: { in: [sans, avec] }, AND: [horsExamen([p])] },
      select: { id: true },
    });
    expect(trouvees.map((t) => t.id)).toEqual([sans]);
    expect(filtreHorsExamen([])).toEqual({});
  });
});

describe("panne de lecture : rien n'est payé", () => {
  it("le versement échoue et la ligne reste due", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const numero = await facturer(a);
    h.panne = true;
    await expect(marquerVerse(a, new Date(), numero)).rejects.toThrow("panne de lecture simulée");
    expect((await ligne(c)).statut).toBe("due");
  });
});

describe("examen ouvert pendant le versement", () => {
  it("ordre 1 : l'examen s'ouvre d'abord (non validé) ; le versement attend le verrou, le voit, ne paie pas", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const { demandeId, ligneId } = await semerAppel(p, { controle: "ok" });
    const numero = await facturer(a);

    const tenu: { versement?: Promise<unknown> } = {};
    let fini = false;
    const ecriture = decider(demandeId, ligneId, "doute", async () => {
      tenu.versement = marquerVerse(a, new Date(), numero).then(
        (r) => ({ r }),
        (e: unknown) => ({ e }),
      );
      void tenu.versement.then(() => {
        fini = true;
      });
      await attendre(800);
      // Le versement a lu avant l'examen, puis attend le verrou : rien n'est fini ni payé.
      expect(fini).toBe(false);
    });
    await ecriture;
    const sortie = (await tenu.versement) as { r?: unknown; e?: unknown };
    // Après la validation, le versement relit : l'examen est vu, la ligne n'est pas versée.
    expect(sortie.e ?? sortie.r).toBeDefined();
    expect((await ligne(c)).statut).toBe("due");
  });

  it("ordre 2 : le versement tient son verrou ; l'examen attend, puis passe après le paiement", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const { demandeId, ligneId } = await semerAppel(p, { controle: "ok" });
    const numero = await facturer(a);

    let ecritureFinie = false;
    let ecriture: Promise<void> | null = null;
    h.pauseSousVerrou = async () => {
      ecriture = decider(demandeId, ligneId, "doute").then(() => {
        ecritureFinie = true;
      });
      await attendre(800);
      // Le verrou partagé tient l'écriture de l'examen en attente.
      expect(ecritureFinie).toBe(false);
    };
    const v = await marquerVerse(a, new Date(), numero);
    expect(v).toMatchObject({ ok: true, totalCents: 10000 });
    await ecriture;
    expect((await ligne(c)).statut).toBe("versee");
    const apres = await prisma.teamMemberDemandeAppel.findUniqueOrThrow({ where: { id: ligneId } });
    expect(apres.controle).toBe("doute");
  });

  it("pendant la facturation : un appel qui devient non retenu n'est pas facturé", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const { demandeId, ligneId } = await semerAppel(p, { controle: "ok" });

    let ecritureFinie = false;
    let ecriture: Promise<void> | null = null;
    h.pauseSousVerrou = async () => {
      ecriture = decider(demandeId, ligneId, "non_retenue").then(() => {
        ecritureFinie = true;
      });
      await attendre(800);
      expect(ecritureFinie).toBe(false);
    };
    // Le verrou tient l'écriture : la facture est émise, l'examen vient après.
    const r = await facturerApporteur(a);
    expect(r.ok).toBe(true);
    await ecriture;
    expect((await ligne(c)).autofactureNumero).not.toBeNull();
    // Et le versement, lui, voit désormais l'appel non retenu.
    h.pauseSousVerrou = null;
    expect(await marquerVerse(a)).toMatchObject({ ok: false });
    expect((await ligne(c)).statut).toBe("due");
  });

  it("pendant la facturation : l'examen validé avant le verrou fait refuser la facture, rien n'est émis", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const { demandeId, ligneId } = await semerAppel(p, { controle: "ok" });

    const tenu: { resultat?: Promise<{ ok: boolean } | { e: unknown }> } = {};
    const ecriture = decider(demandeId, ligneId, "non_retenue", async () => {
      tenu.resultat = facturerApporteur(a).then(
        (r) => r,
        (e: unknown) => ({ e }),
      );
      await attendre(1500);
    });
    await ecriture;
    const sortie = await tenu.resultat!;
    // Lue avant l'examen, relue sous verrou après : « ont changé », rien n'est émis.
    expect("e" in sortie).toBe(true);
    expect((await ligne(c)).autofactureNumero).toBeNull();
  });
});
