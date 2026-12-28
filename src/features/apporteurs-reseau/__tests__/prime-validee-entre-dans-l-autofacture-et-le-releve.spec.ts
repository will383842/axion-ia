// PR J (fiche 2464) : de bout en bout, sur données simulées. La prime validée par `validerPrime` devient
// une commission `prime_challenge` qui part dans l'autofacture (ligne distincte, TVA figée) et que
// le relevé mensuel reprend (« Prime exceptionnelle », règle `prime_challenge`). Aucune donnée réelle.
import { beforeEach, describe, expect, it, vi } from "vitest";

const captures = vi.hoisted(() => ({ donnees: [] as Array<Record<string, unknown>> }));
const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const APP = "APP1";

// ⚠️ Les littéraux sont RECOPIÉS ici : `vi.hoisted` s'exécute avant l'initialisation des `const`.
const p = vi.hoisted(() => ({
  prime: {
    id: "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21",
    challengeId: "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10",
    apporteurId: "APP1",
    statut: "a_valider",
    atteintLe: new Date("2026-10-01T00:00:00Z"),
    nbJournees: 10,
    preuves: [],
    commissionId: null,
    decideePar: null,
    decideeAt: null,
    motif: null,
  } as Record<string, unknown>,
  challenge: {
    id: "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10",
    titre: "Challenge de décembre",
    debutLe: new Date("2026-10-01T00:00:00Z"),
    finLe: new Date("2026-10-31T00:00:00Z"),
    paiementJusquAu: new Date("2026-11-30T00:00:00Z"),
    seuil: 10,
    primeHtCents: 200_000,
    reglement: "Règlement d'essai.",
    statut: "publie",
  } as Record<string, unknown>,
}));

// Ces tests simulent la base : les tables de l'examen d'appel n'y existent pas. « Aucun examen » = comportement d'avant.
vi.mock("../examen-commission", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  examenDisponible: async () => false,
}));
vi.mock("@/lib/prisma", async () => {
  const h = await import("./simulateur-tva");
  const prisma = {
    ...h.prisma,
    apporteurAvenant: { findMany: async () => [] },
    challengePrime: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === p.prime["id"] ? p.prime : null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; statut: string };
        data: Record<string, unknown>;
      }) => {
        if (where.id === p.prime["id"] && where.statut === p.prime["statut"]) {
          Object.assign(p.prime, data);
          return { count: 1 };
        }
        return { count: 0 };
      },
    },
    challengeApporteur: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === p.challenge["id"] ? p.challenge : null,
      findMany: async (a: { where: { id: { in: string[] } } }) =>
        a.where.id.in.includes(CH) ? [{ id: CH, titre: "Challenge de décembre" }] : [],
    },
  };
  // Le `$transaction` du simulateur passe SON client (sans challengePrime) : on le remplace.
  return {
    prisma: {
      ...prisma,
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
    },
  };
});
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true },
  })),
  lireRegistre: vi.fn(async (siret: string) => ({
    ok: true,
    entreprise: { siret, active: true },
  })),
}));
vi.mock("../challenge-constat", () => ({
  recompterPrime: vi.fn(async () => ({
    nbJournees: 10,
    atteintLe: "2026-10-01",
    preuves: [
      {
        factureId: "F1",
        numero: "FA-1",
        jourFacture: "2026-10-01",
        journees: 10,
        payeeIntegralementLe: "2026-10-05",
      },
    ],
  })),
}));
// Aucune version réelle ne prévoit encore les primes : on en simule une qui les couvre (« 2.8 »).
vi.mock("../contrat-primes", () => ({
  contratCouvreLesPrimes: (v: string | null) => v === "2.8",
}));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "will@interne",
}));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async () => "envoye"),
  envoyerConfirmationVirement: vi.fn(async () => "envoye"),
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(async () => ({ enqueued: true })),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Axion IA" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (el: { props: { data: Record<string, unknown> } }) => {
    captures.donnees.push(el.props.data);
    return { buffer: Buffer.from("pdf") };
  },
  storeAndSignPdf: vi.fn(async () => "https://signe"),
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));

import * as h from "./simulateur-tva";
import { validerPrime } from "../actions-primes-console";
import { facturerApporteur } from "../facturation";
import { calculerReleve } from "../releve-mensuel/calcul";
import type { CommissionLue, PieceLue } from "../releve-mensuel/types";
import { oublierLitigeDisponible } from "../litige";
import { oublierPiecesFigeesDisponible } from "../tva-pieces";

const MARDI = new Date("2026-10-06T09:00:00Z");

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  h.remettreAZero();
  captures.donnees.length = 0;
  oublierPiecesFigeesDisponible();
  oublierLitigeDisponible();
  p.prime = {
    id: PRIME,
    challengeId: CH,
    apporteurId: APP,
    statut: "a_valider",
    atteintLe: new Date("2026-10-01T00:00:00Z"),
    nbJournees: 10,
    preuves: [],
    commissionId: null,
    decideePar: null,
    decideeAt: null,
    motif: null,
  };
  h.etat.apporteurs[APP] = {
    regimeTva: "franchise_293b",
    numeroTva: null,
    signatureApporteur: { version: "2.8" },
  };
});

describe("prime validée : autofacture et relevé mensuel", () => {
  it("la commission créée au clic part sur l'autofacture et dans le relevé", async () => {
    const validation = await validerPrime(PRIME, true);
    expect(validation).toEqual({ ok: true });
    expect(p.prime["statut"]).toBe("validee");

    // La commission `prime_challenge` est en base, due, prête à facturer.
    expect(h.etat.lignes).toHaveLength(1);
    expect(h.etat.lignes[0]).toMatchObject({
      activite: "prime_challenge",
      palier: `challenge:${CH}`,
      factureHtCents: 0,
      montantCents: 200_000,
      statut: "due",
      regleAppliquee: "prime_challenge",
      versionContrat: "2.8",
    });

    // Passage horaire suivant : l'autofacture porte la prime sur une LIGNE DISTINCTE, TVA figée.
    const r = await facturerApporteur(APP, MARDI);
    expect(r).toMatchObject({ ok: true, totalCents: 200_000, commissions: 1 });
    const lignes = captures.donnees[0]!["lignes"] as Array<{
      designation: string;
      montantHtCents: number;
    }>;
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toEqual({
      designation: "Prime exceptionnelle — Challenge de décembre (complément de commission)",
      montantHtCents: 200_000,
    });
    expect(h.etat.pieces[0]).toMatchObject({
      genre: "facture",
      regimeTva: "franchise_293b",
      numeroTva: null,
      totalHtCents: 200_000,
      totalTvaCents: 0,
      totalTtcCents: 200_000,
    });

    // Le relevé mensuel reprend la prime, sans anomalie de règle.
    const ligne = h.etat.lignes[0]!;
    const commissionLue: CommissionLue = {
      id: ligne.id,
      activite: ligne.activite,
      palier: ligne.palier,
      parrainage: ligne.parrainage,
      statut: ligne.statut,
      montantCents: ligne.montantCents,
      factureHtCents: ligne.factureHtCents,
      prixPublicHtCents: ligne.prixPublicHtCents,
      entreprise: null,
      factureClientNumero: null,
      factureClientDate: null,
      encaissementIntegralAt: null,
      autofactureNumero: ligne.autofactureNumero,
      autofactureEmiseAt: ligne.autofactureEmiseAt,
      avoirNumero: null,
      autofactureAttenteMotif: null,
      autofactureAttenteDepuis: null,
      litigeDepuis: null,
      verseeAt: null,
      creeAt: ligne.creeAt ?? new Date("2026-10-01T00:00:00Z"),
      majAt: ligne.majAt,
      regleAppliquee: "prime_challenge",
      versionContrat: "2.8",
    };
    const piecesLues: PieceLue[] = h.etat.pieces.map((pi) => ({
      numero: pi.numero,
      genre: pi.genre,
      regimeTva: pi.regimeTva,
      totalHtCents: pi.totalHtCents,
      totalTvaCents: pi.totalTvaCents,
      totalTtcCents: pi.totalTtcCents,
      factureRectifiee: pi.factureRectifiee,
      emiseAt: pi.emiseAt,
    }));
    const { contenu, anomalies } = calculerReleve({
      periode: "2026-10",
      preparationAt: new Date("2026-11-02T08:00:00Z"),
      commissions: [commissionLue],
      pieces: piecesLues,
    });
    const releveLigne = contenu.facturees.lignes[0]!;
    expect(releveLigne.prestation).toBe("Prime exceptionnelle");
    expect(releveLigne.regle).toMatchObject({ code: "prime_challenge" });
    expect(anomalies.filter((a) => a.code === "regle_inconnue")).toEqual([]);
  });
});
