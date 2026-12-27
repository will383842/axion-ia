// Statistiques de l'espace et « Mes commissions » : même total versé, parrainage compris, jamais la
// commission d'un autre apporteur. Prisma simulé, données FICTIVES.
import { describe, expect, it, vi } from "vitest";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const AUTRE = "bbbbbbbb-0000-4000-8000-000000000002";
const NOW = new Date("2026-11-15T12:00:00Z");
const VERSEE = new Date("2026-11-05T10:00:00Z");

const h = vi.hoisted(() => ({ commissions: [] as Array<Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("../paiement-integral", () => ({
  paiementIntegralLe: async () => null,
  paiementsIntegrauxParFacture: async () => new Map(),
}));
vi.mock("../examen-commission", () => ({
  detailExamenPresentations: async () => ({
    enExamen: new Set(),
    nonRetenues: new Set(),
    maintenues: new Set(),
    ouvertLe: new Map(),
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: async () => [] },
    apporteurAvenant: { findMany: async () => [] },
    challengePrime: { findUnique: async () => null },
    challengePrimeVersement: { findUnique: async () => null },
    presentationEntreprise: {
      findMany: async ({ where }: { where: { apporteurId: string } }) =>
        where.apporteurId === MOI
          ? [
              {
                id: "p-moi",
                denomination: "Entreprise fictive",
                recueAt: new Date("2026-10-01T10:00:00Z"),
                statut: "terminee",
                confirmeeAt: null,
                contactEnvoyeAt: null,
                protegeeJusquAt: null,
              },
            ]
          : [],
    },
    presentationReservation: { findMany: async () => [] },
    commissionApporteur: {
      findMany: async ({ where }: { where: { apporteurId: string } }) =>
        h.commissions.filter((c) => c["apporteurId"] === where.apporteurId),
    },
  },
}));

import { lireEspaceCommissions } from "../espace-commissions";
import { lireStatsEspace } from "../stats-espace-lecture";

const ligne = (id: string, o: Record<string, unknown>) => ({
  id,
  apporteurId: MOI,
  factureId: `f-${id}`,
  presentationId: "p-moi",
  presentation: { apporteurId: MOI },
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "versee",
  releveMois: "2026-11",
  autofactureNumero: `AXI-APP-2026-${id}`,
  autofactureEmiseAt: new Date("2026-11-01T10:00:00Z"),
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: VERSEE,
  majAt: VERSEE,
  ...o,
});

h.commissions = [
  ligne("0001", {}),
  // Parrainage : la présentation est celle du FILLEUL, la commission est à moi.
  ligne("0002", {
    parrainage: true,
    presentationId: "p-filleul",
    presentation: { apporteurId: AUTRE },
    montantCents: 1_000,
  }),
  ligne("0003", {
    activite: "prime_challenge",
    presentationId: null,
    presentation: null,
    montantCents: 200_000,
  }),
  ligne("0004", { statut: "reprise", montantCents: -3_000, verseeAt: null }),
  ligne("0005", { apporteurId: AUTRE, montantCents: 77_700 }),
  ligne("0006", {
    apporteurId: AUTRE,
    parrainage: true,
    presentationId: "p-moi",
    montantCents: 88_800,
  }),
];

describe("reprise déduite, à deux apporteurs", () => {
  it("retire seulement la sienne du « Versé »", async () => {
    const avant = h.commissions;
    const deduite = { statut: "reprise", activite: "reprise", releveMois: "2026-11" };
    h.commissions = [
      ...avant,
      ligne("0007", { ...deduite, montantCents: -3_000 }),
      ligne("0008", {
        ...deduite,
        apporteurId: AUTRE,
        presentationId: null,
        presentation: null,
        montantCents: -5_000,
      }),
    ];
    const moi = await lireStatsEspace(MOI, NOW, 6);
    const autre = await lireStatsEspace(AUTRE, NOW, 6);
    h.commissions = avant;
    expect(moi).toMatchObject({ reprisesCentsPeriode: 3_000, verseCentsPeriode: 208_000 });
    expect(autre.reprisesCentsPeriode).toBe(5_000);
  });
});

describe("total versé : statistiques = « Mes commissions »", () => {
  it("parrainage et prime comptés, reprise et autre apporteur jamais", async () => {
    const vue = await lireEspaceCommissions({ id: MOI, regimeTva: "franchise_293b" }, NOW);
    const verseEspace = [...vue.entreprises.flatMap((e) => e.commissions), ...vue.horsEntreprise]
      .filter((c) => c.etat === "versee")
      .reduce((s, c) => s + (c.montantCents ?? 0), 0);
    const stats = await lireStatsEspace(MOI, NOW, 6);
    expect(verseEspace).toBe(211_000);
    expect(stats.verseCentsPeriode).toBe(verseEspace);
    expect(stats.parType.find((t) => t.libelle === "Parrainage")).toMatchObject({
      cents: 1_000,
      nombre: 1,
    });
    // La part de parrainage reste hors parcours d'une présentation.
    expect(stats.entonnoir).toMatchObject({ declarees: 1, reglees: 1, versees: 1 });
  });
});
