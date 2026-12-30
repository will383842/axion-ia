/**
 * Demande d'effacement et primes de challenge à plusieurs niveaux : le complément en attente est mis à
 * l'écart, ce qui est validé reste (pièce d'argent) et porte la marque de l'effacement. Rien n'est supprimé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  primes: [] as Array<Record<string, unknown>>,
  versements: [] as Array<Record<string, unknown>>,
  lots: [] as Array<Record<string, unknown>>,
  decisions: [] as Array<Record<string, unknown>>,
}));

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur = {
  id: ID,
  prenom: "enc:Claire",
  nom: "enc:Martin",
  email: "enc:c@e.fr",
  telephone: null,
  iban: null,
  noteInterne: null,
  signatureApporteur: null,
  signeParSocieteAt: null,
  signeParApporteurAt: null,
  contratCle: null,
  contratSigneCle: null,
  _count: { commissions: 0 },
};

/** Une table en mémoire : égalité, `in`, `not` et nul. */
const table = vi.hoisted(() => (lignes: () => Array<Record<string, unknown>>) => {
  const trouver = (w: Record<string, unknown> = {}) =>
    lignes().filter((l) =>
      Object.entries(w).every(([k, c]) => {
        const sauf = c as { not?: unknown } | null;
        if (sauf && typeof sauf === "object" && "not" in sauf) return (l[k] ?? null) !== sauf.not;
        const dans = (c as { in?: unknown[] } | null)?.in;
        return dans ? dans.includes(l[k]) : (l[k] ?? null) === c;
      }),
    );
  return {
    findMany: async (a: { where: Record<string, unknown> }) => trouver(a.where),
    updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const l = trouver(a.where);
      for (const r of l) Object.assign(r, a.data);
      return { count: l.length };
    },
  };
});

// Dossier sans contrat : jugé sur Postgres (`effacement-et-copie-complets-postgres.spec.ts`).
vi.mock("@/lib/rgpd-apporteur-sans-contrat", () => ({
  viderIdentiteProfessionnelle: async () => {},
}));
vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    $transaction: async (f: (tx: unknown) => unknown) => f(prisma),
    teamMemberDemande: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMemberDemandeAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurReseauSiret: { findUnique: async () => null },
    crmReseauSynchro: { findUnique: async () => null },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: table(() => h.primes),
    challengePrimeVersement: table(() => h.versements),
    challengeRemiseLot: table(() => h.lots),
    challengeDecisionJournee: table(() => h.decisions),
    $executeRaw: async () => 0,
    apporteurReseauOpposition: { findUnique: async () => null },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeMandatFacture: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [], deleteMany: async () => ({ count: 0 }) },
    apporteurAppel: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    declarationEnAttente: { updateMany: async () => ({ count: 0 }) },
    apporteurReseau: { findUnique: async () => apporteur, update: async () => ({}) },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    siteSetting: { updateMany: async () => ({ count: 0 }), findUnique: async () => null },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    presentationCoordonnees: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { updateMany: async () => ({ count: 0 }), findMany: async () => [] },
    presentationContact: { updateMany: async () => ({ count: 0 }) },
    apporteurCarteCode: { updateMany: async () => ({ count: 0 }) },
    pieceApporteurContenu: { deleteMany: async () => ({ count: 0 }) },
    pieceApporteur: { updateMany: async () => ({ count: 0 }), findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    apporteurConnexion: { updateMany: async () => ({ count: 0 }) },
  };
  return { prisma };
});
// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/r2-storage", () => ({ deleteFromR2: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/partners-sync/producteurs/client", () => ({
  chargeClientAvant: vi.fn(),
  emettreFaitClient: vi.fn(),
}));

import { eraseReseauApporteurForEmail } from "../rgpd-erase";

beforeEach(() => {
  h.decisions = [
    { id: "d1", apporteurId: ID, decision: "ecarter", motif: "texte libre" },
    { id: "d2", apporteurId: "autre", decision: "compter", motif: "autre texte" },
  ];
  const lot = { adresseLivraison: "enc:x", adresseVideeLe: null, motif: null };
  h.lots = [
    { ...lot, id: "l1", primeId: "p1", statut: "remis" },
    { ...lot, id: "l2", primeId: "p2", statut: "lot_a_commander" },
    { ...lot, id: "l4", primeId: "p4", statut: "commande" },
  ];
  h.primes = [
    { id: "p1", apporteurId: ID, statut: "validee", commissionId: "c1", motif: null },
    {
      id: "p2",
      apporteurId: ID,
      statut: "validee",
      commissionId: "c2",
      motif: "[reprise abandonnée] essai",
    },
    { id: "p3", apporteurId: ID, statut: "a_valider", commissionId: null, motif: null },
    { id: "p4", apporteurId: "autre", statut: "validee", commissionId: "c4", motif: null },
  ];
  h.versements = [
    { id: "v1", primeId: "p1", statut: "validee", commissionId: "c1", motif: null },
    { id: "v2", primeId: "p1", statut: "a_valider", commissionId: null, motif: null },
    { id: "v4", primeId: "p4", statut: "a_valider", commissionId: null, motif: null },
  ];
});

describe("effacement d'un apporteur qui a un lot", () => {
  it("adresse vidée et datée, pièce gardée, lot pas commandé refusé, l'autre personne intacte", async () => {
    await eraseReseauApporteurForEmail("c@e.fr");
    expect(
      h.lots.map((l) => [l["statut"], l["adresseLivraison"], l["adresseVideeLe"] !== null]),
    ).toEqual([
      ["remis", null, true],
      ["refuse", null, true],
      ["commande", "enc:x", false],
    ]);
  });
});

describe("effacement d'un apporteur qui a une prime à plusieurs niveaux", () => {
  it("complément en attente refusé, versement validé intact, l'autre personne intacte", async () => {
    await eraseReseauApporteurForEmail("c@e.fr");
    expect(h.versements.map((v) => [v["statut"], v["motif"]])).toEqual([
      ["validee", null],
      ["refusee", "effacement RGPD"],
      ["a_valider", null],
    ]);
  });
  it("prime validée gardée, avec la marque ; le début de son motif ne change pas", async () => {
    await eraseReseauApporteurForEmail("c@e.fr");
    await eraseReseauApporteurForEmail("c@e.fr");
    expect(h.primes.map((p) => [p["statut"], p["motif"]])).toEqual([
      ["validee", "effacement RGPD"],
      ["validee", "[reprise abandonnée] essai (effacement RGPD)"],
      ["refusee", "effacement RGPD"],
      ["validee", null],
    ]);
  });
});

describe("effacement : correction d'une prime et décisions sur les Journées (lot 5-D12)", () => {
  it("le motif de correction est remplacé, le montant reste", async () => {
    Object.assign(h.primes[0]!, { montantCorrigeHtCents: 15_000, correctionMotif: "texte libre" });
    await eraseReseauApporteurForEmail("c@e.fr");
    expect(h.primes[0]).toMatchObject({
      montantCorrigeHtCents: 15_000,
      correctionMotif: "effacement RGPD",
    });
    expect(h.primes[1]!["correctionMotif"] ?? null).toBeNull();
  });

  it("le motif d'une décision est remplacé, la décision reste ; l'autre personne est intacte", async () => {
    await eraseReseauApporteurForEmail("c@e.fr");
    expect(h.decisions).toMatchObject([
      { decision: "ecarter", motif: "effacement RGPD" },
      { decision: "compter", motif: "autre texte" },
    ]);
  });
});
