/**
 * Inter-entreprises : convention, kit OPCO et factures par inscription annoncent le MÊME total, et
 * une facture n'est jamais adressée au client de la session à la place d'un employeur inconnu.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type React from "react";

const m = vi.hoisted(() => ({
  session: vi.fn(),
  inscription: vi.fn(),
  creer: vi.fn(),
  numeros: vi.fn(),
  fusions: vi.fn(),
  generer: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    $queryRaw: async () => [{ acquis: true }],
    trainingSession: {
      findUnique: (...a: unknown[]) => m.session(...a),
      findMany: async () => [],
    },
    enrollment: { findUnique: (...a: unknown[]) => m.inscription(...a) },
    devis: { findUnique: async () => null, findMany: async () => [] },
    clientFusion: { findMany: (...a: unknown[]) => m.fusions(...a) },
    factureFormation: {
      findFirst: async () => null,
      findMany: (...a: unknown[]) => m.numeros(...a),
      create: (...a: unknown[]) => m.creer(...a),
    },
  };
  return { prisma };
});
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: vi.fn(async () => ({ userId: "u", role: "admin" })),
  requireAdminWrite: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/partners-sync/producteurs/facturation", () => ({
  emettreFaitFacture: vi.fn(),
  transactionFaitFacturation: async (db: unknown, f: (tx: unknown) => unknown) => f(db),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn(async () => null),
}));
vi.mock("@/server/qualiopi/documents/conformite", async (original) => ({
  ...(await original<typeof import("@/server/qualiopi/documents/conformite")>()),
  champsIdentiteManquants: () => [],
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Organisme test", qualiopi: "" }),
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => m.generer(...a),
}));
vi.mock("@/server/qualiopi/financements/dossier-pret-a-deposer-lecture", () => ({
  chargerDossierPretADeposer: vi.fn(async () => null),
}));

import { genererFactureParInscriptionAction } from "@/server/actions/qualiopi/factures-inter";
import {
  produireConvention,
  produireConventionTripartite,
  produireKitOpco,
} from "@/server/qualiopi/documents/production/producteurs";

const ID = "22222222-2222-4222-8222-222222222222";
const CLIENT_A = {
  raisonSociale: "Entreprise A",
  siret: "00000000000001",
  adresse: "3 rue du Client",
  contactNom: null,
  contactEmail: null,
  opco: null,
  opcoIdentifie: null,
  opcoNumeroAdherent: null,
  delaiPaiementJours: null,
};

const inscrit = (nom: string, clientId: string | null, over: Record<string, unknown> = {}) => ({
  id: ID,
  estTestInterne: false,
  statut: "planifiee",
  clientId,
  financementType: null as string | null,
  numeroDossierOpco: null,
  edofVerifieAt: null,
  ftDispositif: null,
  montantHtCents: null as number | null,
  trainee: { nom, prenom: "Alex", fonction: null },
  client: clientId === null ? null : { ...CLIENT_A, raisonSociale: `Entreprise ${clientId}` },
  session: {
    dureeReelleHeures: 7,
    formationSnapshot: null,
    formation: { dureeHeures: 7 },
  },
  ...over,
});

const SESSION = {
  id: "s-1",
  estTestInterne: false,
  clientId: "A",
  client: CLIENT_A,
  interEntreprises: true,
  financementType: "direct",
  titreSession: "Formation test",
  dateDebut: new Date("2027-01-11T08:00:00Z"),
  dateFin: new Date("2027-01-11T16:00:00Z"),
  modalite: "presentiel",
  lieuType: "sur_site",
  lieuIntitule: "Salle de test",
  lieuAdresse: "2 avenue de l'Exemple",
  lieuCodePostal: "00000",
  lieuVille: "Ville",
  lieuSalle: null,
  lieuVisioUrl: null,
  nbParticipantsPrevus: 8,
  montantHtCents: 150_000,
  opcoSubrogation: false,
  numeroDossierOpco: null,
  edofVerifieAt: null,
  ftDispositif: null,
  priseEnChargeMontantCents: null,
  priseEnChargeUnite: null,
  priseEnChargePlafondFormationCents: null,
  priseEnChargePlafondAnnuelCents: null,
  devis: null,
  formationSnapshot: null,
  formation: {
    objectifsPedagogiques: ["Utiliser l'IA"],
    dureeHeures: 7,
    offreSite: { publicViseFr: "Dirigeants" },
  },
};

let piece: Record<string, unknown> = {};
beforeEach(() => {
  vi.clearAllMocks();
  m.numeros.mockResolvedValue([]);
  m.fusions.mockResolvedValue([]);
  m.creer.mockImplementation(async (q: { data: { numero: string } }) => ({
    id: "f-1",
    numero: q.data.numero,
  }));
  m.generer.mockImplementation(async (i: { buildElement: (n: string) => React.ReactElement }) => {
    piece = (i.buildElement("N-1").props as { data: Record<string, unknown> }).data;
    return { id: "doc-1", numero: "N-1" };
  });
});

async function facturer(inscription: ReturnType<typeof inscrit>, over = {}) {
  const session = { ...SESSION, ...over };
  m.session.mockResolvedValue(session);
  m.inscription.mockResolvedValue({ ...inscription, sessionId: session.id, session });
  return genererFactureParInscriptionAction({ enrollmentId: ID });
}
const factureCreee = () =>
  m.creer.mock.lastCall![0].data as { montantHtCents: number; destinataireNom: string };

describe("un seul prix par entreprise en inter", () => {
  it("🔴 conventions, kit et factures par inscription donnent le même total", async () => {
    const siens = [
      inscrit("Dupont", "A"),
      inscrit("Martin", "A", { montantHtCents: 120_050 }),
      inscrit("Leroy", "A", { montantHtCents: 0 }),
    ];
    m.session.mockResolvedValue({ ...SESSION, enrollments: [...siens, inscrit("Durand", "B")] });

    await produireConvention("s-1");
    const bipartite = Math.round((piece["prixHt"] as number) * 100);
    await produireConventionTripartite("s-1");
    const tripartite = Math.round((piece["prixHt"] as number) * 100);
    await produireKitOpco("s-1");
    const kit =
      (piece["totalPrisEnChargeCents"] as number) + (piece["totalResteAChargeCents"] as number);
    let factures = 0;
    for (const i of siens.filter((s) => s.montantHtCents !== 0)) {
      expect("data" in (await facturer(i))).toBe(true);
      factures += factureCreee().montantHtCents;
    }

    expect(factures).toBe(270_050);
    expect([bipartite, tripartite, kit]).toEqual([factures, factures, factures]);
  });
});

describe("facture par inscription : l'employeur", () => {
  it.each([
    ["direct", "planifiee"],
    ["opco", "planifiee"],
    ["mixte", "planifiee"],
    // Un inscrit sorti peut encore être facturé : l'employeur reste exigé.
    ["direct", "abandon"],
  ])("🔴 sans employeur, financement %s (%s) → refus avant numérotation", async (f, statut) => {
    const r = await facturer(inscrit("Petit", null, { financementType: f, statut }));
    expect("error" in r && r.error).toContain("Indiquez l'entreprise de : Alex Petit");
    expect(m.numeros).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it.each([
    ["cpf", "Alex Petit"],
    ["france_travail", "France Travail"],
  ])("sans employeur, financement %s → permis, adressée à %s", async (f, nom) => {
    const r = await facturer(
      inscrit("Petit", null, { financementType: f, edofVerifieAt: new Date() }),
    );
    expect("data" in r).toBe(true);
    expect(factureCreee().destinataireNom).toBe(nom);
  });

  it("constat #5 : un particulier avec sa propre fiche, même sans raison sociale, est facturé", async () => {
    const r = await facturer(
      inscrit("Petit", "P", { client: { ...CLIENT_A, raisonSociale: null } }),
    );
    expect("data" in r).toBe(true);
    expect(factureCreee().destinataireNom).not.toBe("Entreprise A");
  });
});

describe("facture à l'OPCO : celui de l'employeur, avec SON dossier", () => {
  const OPCO_A = { ...CLIENT_A, opco: "akto" };
  const SUBROGEE = {
    financementType: "opco",
    opcoSubrogation: true,
    numeroDossierOpco: "DOSSIER-A",
    client: OPCO_A,
  };
  const deB = (over: Record<string, unknown> = {}) =>
    inscrit("Durand", "B", {
      client: { ...CLIENT_A, raisonSociale: "Entreprise B", opco: "atlas" },
      ...over,
    });

  it("🔴 le dossier du client de la session ne sert pas à un salarié d'une autre entreprise", async () => {
    const r = await facturer(deB(), SUBROGEE);
    expect("error" in r && r.error).toContain("n° de dossier obligatoire");
    expect(m.numeros).not.toHaveBeenCalled();
  });

  it("🔴 employeur sans OPCO connu → refus avant numérotation, jamais l'OPCO d'un autre", async () => {
    const r = await facturer(inscrit("Durand", "B", { numeroDossierOpco: "DOSSIER-B" }), SUBROGEE);
    expect("error" in r && r.error).toContain("Entreprise B n'est pas renseigné");
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("employeur avec son OPCO et son dossier → facture adressée à son OPCO", async () => {
    expect("data" in (await facturer(deB({ numeroDossierOpco: "DOSSIER-B" }), SUBROGEE))).toBe(
      true,
    );
    expect(factureCreee().destinataireNom).toMatch(/atlas/i);
  });

  it("salarié du client de la session, même par une fiche fusionnée → dossier et OPCO repris", async () => {
    m.fusions.mockImplementation(async (q: { where: { absorbeId: { in: string[] } } }) =>
      q.where.absorbeId.in.includes("A2") ? [{ absorbeId: "A2", absorbantId: "A" }] : [],
    );
    for (const id of ["A", "A2"]) {
      expect("data" in (await facturer(inscrit("Dupont", id), SUBROGEE))).toBe(true);
      expect(factureCreee().destinataireNom).toMatch(/akto/i);
    }
  });
});
