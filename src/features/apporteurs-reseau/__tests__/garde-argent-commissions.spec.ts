import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  presentations: [] as unknown[],
  payees: [] as unknown[],
  lignes: [] as unknown[],
  avoirs: [] as unknown[],
  commissions: [] as unknown[],
  reprises: [] as unknown[],
  crees: [] as Array<Record<string, unknown>>,
  blocages: [] as Array<Record<string, unknown>>,
  alertes: [] as Array<Record<string, unknown>>,
}));

// Contrat 2.6 : présentations d'avant la 2.6 (sans établissement), elles couvrent l'entreprise.
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
  };
});
// Étape « avoirs-clients » (art. 4.5) : testée à part (avoir-client.spec.ts).
vi.mock("../avoir-client", () => ({ reprendreApresAvoirsClients: vi.fn(async () => ({})) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("../alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: Record<string, unknown>) => {
    etat.alertes.push(a);
    return true;
  }),
}));
vi.mock("../envois", () => ({ envoyer: vi.fn(async () => "envoye") }));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../alerte-vigilance", () => ({ alerterPiecesVigilanceDeposees: vi.fn(async () => 0) }));
vi.mock("../commissions", () => ({
  libererSiPiecesValides: vi.fn(async () => 0),
  relancerVigilance: vi.fn(async () => false),
  demanderVigilance: vi.fn(async () => "deja"),
  dejaEnvoye: vi.fn(async () => true),
  piecesVigilanceValides: vi.fn(async () => true),
  statutApresVigilance: vi.fn(async () => ({ statut: "due", demander: false })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findMany: vi.fn(async (a: { where: { statut?: unknown } }) =>
        typeof a.where.statut === "string" ? [] : etat.presentations,
      ),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    factureFormation: {
      findMany: vi.fn(async (a: { where: { statut?: string; avoirDeId?: unknown } }) => {
        if (a.where.statut === "payee") return etat.payees;
        if (a.where.avoirDeId === null) return etat.lignes;
        return etat.avoirs;
      }),
    },
    commissionApporteur: {
      findMany: vi.fn(async (a?: { where?: { palier?: unknown } }) =>
        a?.where?.palier
          ? etat.reprises
          : // Les lignes existantes sont nées au paiement de la première facture (10/09), avant
            // toute facture refaite : c'est leur date de création qui borne la commande « rendue ».
            etat.commissions.map((c) => ({
              creeAt: new Date("2026-09-10T00:00:00Z"),
              ...(c as Record<string, unknown>),
            })),
      ),
      groupBy: vi.fn(async () => []),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        etat.crees.push(a.data);
        return a.data;
      }),
    },
    apporteurBlocageDeclaration: {
      findFirst: vi.fn(
        async (a: {
          where: {
            apporteurId: string;
            siren: string;
            leveAt: null;
            debutAt: { lte: Date };
            finAt: { gte: Date };
          };
        }) =>
          etat.blocages.find(
            (b) =>
              b.apporteurId === a.where.apporteurId &&
              b.siren === a.where.siren &&
              b.leveAt === null &&
              (b.debutAt as Date) <= a.where.debutAt.lte &&
              (b.finAt as Date) >= a.where.finAt.gte,
          ) ?? null,
      ),
    },
    presentationReservation: { findMany: vi.fn(async () => []) },
    apporteurAvenant: { findMany: vi.fn(async () => []) },
    pieceApporteur: { findMany: vi.fn(async () => []) },
    devis: { findMany: vi.fn(async () => []) },
    apporteurReseau: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => ({ signatureApporteur: { version: "2.6" } })),
    },
  },
}));

import { passerReseauApporteurs } from "../passage-quotidien";

// Lot L4 (plan § 7) : l'argent pendant un blocage. Aucun montant réel : des données inventées.
const MAINTENANT = new Date("2026-10-05T08:00:00Z");
const protegee = {
  id: "P1",
  apporteurId: "APP1",
  siren: "123456782",
  denomination: "Acme",
  recueAt: new Date("2026-08-01T00:00:00Z"),
  confirmeeAt: new Date("2026-08-05T00:00:00Z"),
  protegeeJusquAt: new Date("2027-02-05T00:00:00Z"),
  apporteur: {
    prenom: "A",
    nom: "B",
    email: "a@b.fr",
    parrainId: null as string | null,
    signeParSocieteAt: null as Date | null,
    signatureApporteur: { version: "2.8" } as unknown,
  },
};
const fac = (o: Record<string, unknown>) => ({
  id: "F",
  devisId: "D1",
  statut: "payee",
  avoirDeId: null,
  activite: "audit",
  montantHtCents: 100_000,
  emiseAt: new Date("2026-09-01T00:00:00Z"),
  devis: { acceptedAt: new Date("2026-08-20T00:00:00Z") },
  client: { siren: "123456782" },
  ...o,
});
const blocage = (o: Record<string, unknown> = {}) => ({
  id: "B1",
  apporteurId: "APP1",
  siren: "123456782",
  motif: "sans_clic",
  debutAt: new Date("2026-08-10T00:00:00Z"),
  finAt: new Date("2026-10-24T00:00:00Z"),
  leveAt: null,
  ...o,
});

beforeEach(() => {
  etat.presentations = [protegee];
  etat.payees = [{ id: "F", devisId: "D1" }];
  etat.lignes = [fac({})];
  etat.avoirs = [];
  etat.commissions = [];
  etat.reprises = [];
  etat.crees = [];
  etat.blocages = [];
  etat.alertes = [];
});

const alertesBlocage = () => etat.alertes.filter((a) => a.code === "apporteur_commission_bloquee");

describe("argent : blocage de déclaration (régime garde)", () => {
  it("référence : sans blocage, la commande donne une commission normale", async () => {
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(alertesBlocage()).toHaveLength(0);
  });

  it("reprise puis commande pendant le blocage : 0 commission et 1 alerte", async () => {
    etat.blocages = [blocage()];
    const bilan = await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(bilan.commissionsCreees).toBe(0);
    expect(alertesBlocage()).toHaveLength(1);
    expect(alertesBlocage()[0]).toMatchObject({
      jobId: "apporteur-commission-bloquee-F-APP1",
      cibleId: "F",
    });
  });

  it("pendant le blocage : pas de part de parrain non plus (pas de commission, pas de part)", async () => {
    etat.blocages = [blocage()];
    etat.presentations = [
      {
        ...protegee,
        apporteur: {
          ...protegee.apporteur,
          parrainId: "PARRAIN",
          signeParSocieteAt: new Date("2026-07-01T00:00:00Z"),
        },
      },
    ];
    const bilan = await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    expect(bilan.partsParrainage).toBe(0);
  });

  it("commande APRÈS fin_at et déclaration régulière : commission normale", async () => {
    etat.blocages = [blocage({ finAt: new Date("2026-08-15T00:00:00Z") })];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(alertesBlocage()).toHaveLength(0);
  });

  it("commande passée AVANT le début du blocage : commission normale", async () => {
    etat.blocages = [blocage({ debutAt: new Date("2026-09-20T00:00:00Z") })];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("dérogation (blocage levé) : commission normale", async () => {
    etat.blocages = [blocage({ leveAt: new Date("2026-09-15T00:00:00Z") })];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(alertesBlocage()).toHaveLength(0);
  });

  it("fausse déclaration : 0 commission", async () => {
    etat.blocages = [blocage({ motif: "fausse_declaration" })];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
  });

  it("blocage d'un AUTRE apporteur ou d'une autre entreprise : rien ne change", async () => {
    etat.blocages = [blocage({ apporteurId: "APP2" }), blocage({ siren: "999999999" })];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
  });

  it("apporteur sans avenant (aucune ligne de blocage) : droits actuels intacts", async () => {
    etat.blocages = [];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toHaveLength(1);
    expect(etat.crees[0]).toMatchObject({ factureId: "F", apporteurId: "APP1" });
  });

  it("deux apporteurs sur le même SIREN : l'alerte « deux apporteurs » reste celle d'avant", async () => {
    etat.blocages = [blocage()];
    etat.commissions = [{ factureId: "F", apporteurId: "APP2", parrainage: false }];
    await passerReseauApporteurs(MAINTENANT);
    expect(etat.crees).toEqual([]);
    // La garde vient APRÈS ce contrôle : pas d'alerte de blocage en plus.
    expect(alertesBlocage()).toHaveLength(0);
  });
});
