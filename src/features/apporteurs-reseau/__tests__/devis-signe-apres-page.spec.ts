// Demande venue d'une page : un devis signé APRÈS la transmission est signalé à part, l'équipe juge ; un devis
// signé avant reste « déjà connue ». Extension : un solde annulé par avoir compte comme non facturé. Inventé.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { devisFindMany } = vi.hoisted(() => ({ devisFindMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findMany: async () => [],
      findUnique: async () => ({ siren: "649690104", apporteurId: "a1" }),
    },
    presentationEtablissement: { findMany: async () => [] },
    client: { findMany: async () => [{ id: "c1", siret: null, statut: "prospect" }] },
    factureFormation: { count: async () => 0 },
    devis: { count: async () => 0, findMany: (...a: unknown[]) => devisFindMany(...a) },
  },
}));
vi.mock("../reservation-presentation", () => ({
  lireIdsEnGrace: async () => [],
  lireReservations: async () => new Map(),
}));

import { exclusionsDeLExtension } from "../etablissement-presentation";
import { libelleSignalement } from "../presentations";
import { lireSignalements, signalementDejaConnue } from "../signalements-presentation";

const MAINT = new Date("2026-12-21T10:00:00Z");
const PAGE = new Date("2026-02-01T10:00:00Z");
const devis = (signeLe: string, ...factures: unknown[]) => ({
  acceptedAt: new Date(signeLe),
  montantTotalHtCents: 100_000,
  facturesFormation: factures,
});
const facture = (montantHtCents: number, avoirHtCents?: number) => ({
  statut: "emise",
  montantHtCents,
  avoirs: avoirHtCents
    ? [{ statut: "emise", montantHtCents: avoirHtCents, gesteCommercial: false }]
    : [],
  payments: [],
});
const lire = () => lireSignalements("649690104", MAINT, undefined, undefined, { ouverteAt: PAGE });

beforeEach(() => devisFindMany.mockReset());

describe("devis signé et date de transmission d'une page", () => {
  it("signé après : à part, avec la date, jamais « déjà connue » d'office", async () => {
    devisFindMany.mockResolvedValue([devis("2026-03-01T10:00:00Z", facture(30_000))]);
    const s = await lire();
    expect(s).toEqual([{ type: "devis_signe_non_facture", nombre: 1, posterieurA: PAGE }]);
    expect(s.some(signalementDejaConnue)).toBe(false);
    expect(libelleSignalement(s[0]!)).toContain("postérieur à la transmission");
  });

  it("signé avant, ou à l'instant de la transmission : déjà connue", async () => {
    devisFindMany.mockResolvedValue([
      devis("2026-01-01T10:00:00Z", facture(30_000)),
      devis(PAGE.toISOString(), facture(30_000)),
    ]);
    const s = await lire();
    expect(s).toEqual([{ type: "devis_signe_non_facture", nombre: 2 }]);
    expect(s.some(signalementDejaConnue)).toBe(true);
  });
});

describe("extension à toute l'entreprise", () => {
  const raisons = async () =>
    (await exclusionsDeLExtension("p1", MAINT))?.exclusions.map((x) => x.raison);

  it("solde annulé par avoir : exclu, avec sa raison", async () => {
    devisFindMany.mockResolvedValue([
      devis("2024-01-10T10:00:00Z", facture(30_000), facture(70_000, -70_000)),
    ]);
    expect(await raisons()).toEqual(["solde annulé par avoir"]);
  });

  it("un autre devis non facturé sans avoir : la raison ordinaire l'emporte", async () => {
    devisFindMany.mockResolvedValue([
      devis("2024-01-10T10:00:00Z", facture(30_000), facture(70_000, -70_000)),
      devis("2024-01-10T10:00:00Z", facture(30_000)),
    ]);
    expect(await raisons()).toEqual(["devis signé non entièrement facturé"]);
  });

  it("avoir partiel : exclu si rien n'est encaissé, rien à facturer si le solde est payé", async () => {
    const solde = facture(70_000, -50_000);
    devisFindMany.mockResolvedValue([devis("2024-01-10T10:00:00Z", facture(30_000), solde)]);
    expect(await raisons()).toEqual(["devis signé non entièrement facturé"]);
    const paye = { ...solde, statut: "payee", payments: [{ status: "succeeded" }] };
    devisFindMany.mockResolvedValue([devis("2024-01-10T10:00:00Z", facture(30_000), paye)]);
    expect(await raisons()).toEqual([]);
  });

  it("entièrement facturé : rien n'est exclu", async () => {
    devisFindMany.mockResolvedValue([devis("2024-01-10T10:00:00Z", facture(100_000))]);
    expect(await raisons()).toEqual([]);
  });
});
