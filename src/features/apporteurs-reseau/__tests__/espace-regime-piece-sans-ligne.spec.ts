// Une autofacture sans régime enregistré : l'espace applique la règle de la console (régime du jour
// d'émission, pas celui de la fiche d'aujourd'hui). Prisma simulé, données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const NOW = new Date("2026-11-15T12:00:00Z");

interface Changement {
  regimeTva: "assujetti" | "franchise_293b";
  numeroTva: string | null;
  regimeAvant: "assujetti" | "franchise_293b" | null;
  numeroTvaAvant: string | null;
  effetAu: Date;
  saisiAt: Date;
}

const h = vi.hoisted(() => ({
  commissions: [] as Array<Record<string, unknown>>,
  changements: [] as Changement[],
  lectures: [] as string[],
}));

const tries = (l: Changement[]) =>
  [...l].sort(
    (a, b) =>
      a.effetAu.getTime() - b.effetAu.getTime() || a.saisiAt.getTime() - b.saisiAt.getTime(),
  );

vi.mock("server-only", () => ({}));
vi.mock("../paiement-integral", () => ({
  paiementIntegralLe: async () => null,
  paiementsIntegrauxParFacture: async () => new Map(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePrime: { findFirst: async () => null, findUnique: async () => null },
    challengePrimeVersement: { findFirst: async () => null, findUnique: async () => null },
    presentationEntreprise: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => h.commissions },
    pieceAutofactureApporteur: { findFirst: async () => null, findMany: async () => [] },
    apporteurReseau: {
      findUnique: async () => ({ regimeTva: "assujetti", numeroTva: null }),
      findMany: async () => [],
    },
    apporteurAvenant: { findMany: async () => [] },
    apporteurChangementIban: { findMany: async () => [] },
    apporteurRegimeTvaChangement: {
      findFirst: async ({ where }: { where: { effetAu: { lte: Date } } }) => {
        h.lectures.push("findFirst");
        return (
          tries(h.changements)
            .filter((c) => c.effetAu <= where.effetAu.lte)
            .at(-1) ?? null
        );
      },
      findMany: async () => {
        h.lectures.push("findMany");
        return tries(h.changements);
      },
    },
  },
}));

import { lireEspaceCommissions } from "../espace-commissions";
import {
  lectureGroupeeDesRegimes,
  oublierPiecesFigeesDisponible,
  regimeAuJourDEmission,
} from "../tva-pieces";

const ligne = (n: string, emise: string) => ({
  id: n,
  factureId: `f-${n}`,
  presentationId: null,
  presentation: null,
  parrainage: false,
  activite: "prime_challenge",
  palier: null,
  montantCents: 10_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: `AXI-APP-2026-${n}`,
  autofactureEmiseAt: new Date(emise),
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: new Date(emise),
});

const changement = (effet: string, o: Partial<Changement> = {}): Changement => ({
  regimeTva: "assujetti",
  numeroTva: "FR00000000000",
  regimeAvant: "franchise_293b",
  numeroTvaAvant: null,
  effetAu: new Date(`${effet}T12:00:00Z`),
  saisiAt: new Date(`${effet}T08:00:00Z`),
  ...o,
});

beforeEach(() => {
  delete process.env.DATABASE_URL;
  oublierPiecesFigeesDisponible();
  h.lectures = [];
  h.changements = [changement("2026-11-01")];
  h.commissions = [ligne("0001", "2026-10-05T10:00:00Z"), ligne("0002", "2026-11-05T10:00:00Z")];
});

describe("virement à venir d'une pièce sans régime enregistré", () => {
  it("prend le régime du jour d'émission, avec UNE seule lecture d'historique", async () => {
    const vue = await lireEspaceCommissions({ id: MOI, regimeTva: "assujetti" }, NOW);
    expect(vue.virements.map((v) => [v.numero, v.regime, v.montants?.ttcCents])).toEqual([
      ["AXI-APP-2026-0001", "franchise_293b", 10_000],
      ["AXI-APP-2026-0002", "assujetti", 12_000],
    ]);
    expect(h.lectures).toEqual(["findMany"]);
  });

  it("le jour d'effet exact prend déjà le NOUVEAU régime, la veille garde l'ancien", async () => {
    h.changements = [
      changement("2026-03-01"),
      changement("2026-11-01", { regimeTva: "franchise_293b", regimeAvant: "assujetti" }),
    ];
    h.commissions = [ligne("0001", "2026-10-31T10:00:00Z"), ligne("0002", "2026-11-01T10:00:00Z")];
    const vue = await lireEspaceCommissions({ id: MOI, regimeTva: "assujetti" }, NOW);
    expect(vue.virements.map((v) => [v.numero, v.regime])).toEqual([
      ["AXI-APP-2026-0001", "assujetti"],
      ["AXI-APP-2026-0002", "franchise_293b"],
    ]);
  });

  it("la lecture groupée donne, jour par jour, le même régime que la lecture de la console", async () => {
    h.changements = [
      changement("2026-03-01"),
      changement("2026-06-01", { regimeTva: "franchise_293b", regimeAvant: "assujetti" }),
      changement("2026-06-01", { saisiAt: new Date("2026-06-02T08:00:00Z") }),
    ];
    const groupee = lectureGroupeeDesRegimes(MOI, "assujetti");
    for (const jour of ["2026-01-15", "2026-03-01", "2026-05-31", "2026-06-01", "2026-12-01"]) {
      const le = new Date(`${jour}T10:00:00Z`);
      expect(await regimeAuJourDEmission(MOI, le, groupee), jour).toBe(
        await regimeAuJourDEmission(MOI, le),
      );
    }
  });
});
