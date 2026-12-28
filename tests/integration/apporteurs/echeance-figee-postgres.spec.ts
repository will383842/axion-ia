/**
 * ÉCHÉANCE FIGÉE d'une facture retardée par une information manquante (art. 5.4), contre un vrai Postgres.
 *
 * Contrat : client payé, information manquante, puis régularisation → 30 jours à compter de la
 * régularisation (l'émission), pas du paiement du client. Montants et noms inventés.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const vus = vi.hoisted(() => ({
  pdf: [] as (Date | null)[],
  courriels: [] as string[],
  telegram: [] as Date[],
}));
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
  envoyer: async (...a: unknown[]) => {
    vus.courriels.push(JSON.stringify(a));
    return "envoye";
  },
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
      echeanceFigee?: Date | null;
    }) => {
      vus.pdf.push(e.echeanceFigee ?? null);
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
  annoncerAVirer: async (e: { echeance: Date }) => {
    vus.telegram.push(e.echeance);
  },
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireEntrepriseParSiren: async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true, francaise: true, naf: "7022Z" },
  }),
}));
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import {
  dateFr,
  echeancePaiement,
  jourParis,
} from "../../../src/features/apporteurs-reseau/autofacture-donnees";
import { lireEspaceCommissions } from "../../../src/features/apporteurs-reseau/espace-commissions";
import { lireCommissions } from "../../../src/features/apporteurs-reseau/commissions";
import {
  facturerApporteur,
  lireVirementsAFaire,
} from "../../../src/features/apporteurs-reseau/facturation";
import { echeancesFigees } from "../../../src/features/apporteurs-reseau/tva-pieces";

const SIREN = "987654324";
const IBAN = "FR7630006000011234567890189";
const PREFIXE = "Echeance-figee-";
const apporteurs: string[] = [];
const clients: string[] = [];
const numeros: string[] = [];
const MOTIF = "adresse";
const ilYA = (jours: number) => new Date(Date.now() - jours * 86_400_000);
const jour = (d: Date | null | undefined) => (d ? jourParis(d) : null);
const dans30 = (d: Date) => jour(echeancePaiement(d));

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

async function semerPayee(
  apporteurId: string,
  o: { motif?: string; payeeIlYA: number },
): Promise<void> {
  const court = randomUUID().slice(0, 8);
  const client = await prisma.client.create({
    data: { numero: `DA-${court}`, raisonSociale: `Client ${court}`, siren: SIREN },
    select: { id: true },
  });
  const facture = await prisma.factureFormation.create({
    data: {
      numero: `EF-FAC-${court}`,
      clientId: client.id,
      activite: "implementation",
      destinataire: "entreprise",
      destinataireNom: `Client ${court}`,
      montantHtCents: 400_000,
      statut: "payee",
      emiseAt: ilYA(o.payeeIlYA + 5),
      paidAt: ilYA(o.payeeIlYA),
    },
    select: { id: true },
  });
  clients.push(client.id);
  numeros.push(`DA-${court}`, `EF-FAC-${court}`);
  await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      factureId: facture.id,
      activite: "formation",
      factureHtCents: 100_000,
      montantCents: 10_000,
      statut: "due",
      ...(o.motif
        ? { autofactureAttenteMotif: o.motif, autofactureAttenteDepuis: ilYA(o.payeeIlYA) }
        : {}),
    },
  });
}

async function emettre(a: string) {
  const emission = new Date();
  const r = await facturerApporteur(a, emission);
  if (!r.ok) throw new Error(r.message);
  const piece = await prisma.pieceAutofactureApporteur.findUniqueOrThrow({
    where: { numero: r.numero },
  });
  const virement = (await lireVirementsAFaire()).find((v) => v.numero === r.numero)!;
  const ligne = (await lireCommissions(null)).find((c) => c.autofactureNumero === r.numero)!;
  const espace = await lireEspaceCommissions({ id: a, regimeTva: "franchise_293b" });
  return { emission, numero: r.numero, piece, virement, ligne, espace };
}

beforeEach(() => vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true"));
afterAll(async () => {
  vi.unstubAllEnvs();
  // Hors transaction : le contenu d'un e-mail part en cascade avec son journal.
  await prisma.emailLog.deleteMany({ where: { entityId: { in: apporteurs } } });
  // Pièces, primes et numéros ne se suppriment pas (déclencheurs) : levés pour ce seul ménage d'essai.
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
    await tx.pieceAutofactureApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await tx.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await tx.factureFormation.deleteMany({ where: { clientId: { in: clients } } });
    await tx.client.deleteMany({ where: { id: { in: clients } } });
    for (const id of apporteurs)
      await tx.$executeRaw`DELETE FROM "apporteur_numeros_reserves" WHERE "apporteur_id" = ${id}::uuid`;
    for (const n of numeros) await tx.$executeRaw`DELETE FROM "numeros_emis" WHERE "numero" = ${n}`;
    await tx.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
  });
  await prisma.$disconnect();
});

describe("échéance d'une facture reçue en retard", () => {
  it("régularisation : 30 jours à compter de l'émission, partout la même date", async () => {
    const a = await semerApporteur();
    await semerPayee(a, { motif: MOTIF, payeeIlYA: 20 });
    const e = await emettre(a);
    expect(jour(e.piece.echeanceAt)).toBe(dans30(e.emission));
    expect(jour(e.virement.echeanceFigee)).toBe(dans30(e.emission));
    expect(jour(e.ligne.echeanceFigee)).toBe(dans30(e.emission));
    expect(jour(vus.pdf.at(-1))).toBe(dans30(e.emission));
    // Versement mensuel allumé : plus d'annonce par facture, la liste du mois a ses alertes.
    expect(vus.telegram).toHaveLength(0);
    expect(vus.courriels.at(-1)).toContain(`"echeance":"${dateFr(e.piece.echeanceAt!)}"`);
    expect(JSON.stringify(e.espace)).toContain(e.piece.echeanceAt!.toISOString());
  });

  it("réglage éteint : rien n'est écrit, l'échéance part du paiement du client", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    const a = await semerApporteur();
    await semerPayee(a, { motif: MOTIF, payeeIlYA: 20 });
    const e = await emettre(a);
    expect(e.piece.echeanceAt).toBeNull();
    expect(e.virement).not.toHaveProperty("echeanceFigee");
    expect(jour(echeancePaiement(e.virement.emissionAt, e.virement.paiementIntegralAt))).toBe(
      dans30(ilYA(20)),
    );
    expect(JSON.stringify(e.espace)).toContain(
      echeancePaiement(e.emission, ilYA(20)).toISOString(),
    );
  });

  it("aucune attente, ou un « solde négatif » : colonne vide", async () => {
    for (const motif of [undefined, "solde négatif : un avoir de 10 € reste à compenser"]) {
      const a = await semerApporteur();
      await semerPayee(a, { ...(motif ? { motif } : {}), payeeIlYA: 20 });
      expect((await emettre(a)).piece.echeanceAt).toBeNull();
    }
  });

  it("une ligne jamais retardée de la même pièce garde sa date, si elle est plus proche", async () => {
    // Date fixée : les deux paiements doivent tomber dans le même mois (une facture par mois payé).
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-28T10:00:00Z") });
    try {
      const a = await semerApporteur();
      await semerPayee(a, { motif: MOTIF, payeeIlYA: 20 });
      await semerPayee(a, { payeeIlYA: 10 });
      const e = await emettre(a);
      expect(jour(e.piece.echeanceAt)).toBe(dans30(ilYA(10)));
    } finally {
      vi.useRealTimers();
    }
  });

  it("clients payés sur deux mois : les DEUX factures partent de la régularisation", async () => {
    // Une facture par mois payé : la seconde sort au passage suivant, elle aussi retardée.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-20T10:00:00Z") });
    try {
      const a = await semerApporteur();
      await prisma.apporteurReseau.update({ where: { id: a }, data: { adresse: null } });
      await semerPayee(a, { payeeIlYA: 70 });
      await semerPayee(a, { payeeIlYA: 40 });
      expect(await facturerApporteur(a, new Date())).toMatchObject({ ok: false });
      await prisma.apporteurReseau.update({
        where: { id: a },
        data: { adresse: "1 rue de l'Essai, 75001 Paris" },
      });
      const dates = [(await emettre(a)).piece.echeanceAt, (await emettre(a)).piece.echeanceAt];
      expect(dates.map(jour)).toEqual(["2027-04-19", "2027-04-19"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("contrat 2.13 : le 10 du mois qui suit la réception, pas 30 jours ni le paiement", async () => {
    const a = await semerApporteur();
    await prisma.apporteurReseau.update({
      where: { id: a },
      data: { signatureApporteur: { version: "2.13", nom: "Test" } },
    });
    await semerPayee(a, { motif: MOTIF, payeeIlYA: 70 });
    const e = await emettre(a);
    const [an, mois] = jourParis(e.emission).split("-").map(Number);
    const dix = new Date(Date.UTC(an!, mois!, 10, 12)).toISOString().slice(0, 10);
    expect(jour(e.piece.echeanceAt)).toBe(dix);
    expect(jour(e.virement.echeanceFigee)).toBe(dix);
    expect(e.virement).not.toHaveProperty("echeanceDuContrat");
    expect(jour(vus.pdf.at(-1))).toBe(dix);
    expect(vus.courriels.at(-1)).toContain(`"echeance":"${dateFr(e.piece.echeanceAt!)}"`);
    expect(JSON.stringify(e.espace)).toContain(e.piece.echeanceAt!.toISOString());
  });

  it("colonne absente (worker en avance sur la migration) : on émet et on lit comme avant", async () => {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "pieces_autofacture_apporteur" DROP COLUMN "echeance_at"`,
    );
    try {
      const a = await semerApporteur();
      await semerPayee(a, { payeeIlYA: 20 });
      const r = await facturerApporteur(a, new Date());
      expect(r).toMatchObject({ ok: true });
      expect(await echeancesFigees(r.ok ? [r.numero] : [])).toEqual(new Map());
      const v = (await lireVirementsAFaire()).find((x) => r.ok && x.numero === r.numero);
      expect(v).toBeDefined();
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "pieces_autofacture_apporteur" ADD COLUMN "echeance_at" TIMESTAMPTZ(3)`,
      );
    }
  });
});
