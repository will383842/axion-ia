/** Une facture annulée en entier rend sa part au dossier, selon la décision déjà rendue. Centimes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  statut: "refuse",
  accorde: null as number | null,
  avoirs: [] as Array<{ statut: string; montantHtCents: number; gesteCommercial: boolean }>,
  ecrites: null as null | Array<{ payeurType: string; montantAttenduCents: number }>,
  ordre: [] as string[],
}));

vi.mock("@/lib/prisma", () => {
  const client = { id: "c-1", raisonSociale: "Acme", opco: null, opcoIdentifie: "atlas" };
  const facture = () => ({
    statut: "emise",
    montantHtCents: 100_000,
    avoirs: m.avoirs,
    dossierPayeurs: [{ dossierId: "d-1" }],
  });
  const prisma = {
    factureFormation: { findUnique: vi.fn(async () => facture()) },
    dossierFinancement: {
      findUnique: vi.fn(async () => {
        m.ordre.push("lecture");
        return {
          statut: m.statut,
          montantDemandeCents: 100_000,
          montantAccordeCents: m.accorde,
          trainingSession: {
            id: "s-1",
            clientId: "c-1",
            montantHtCents: 100_000,
            interEntreprises: false,
            financementType: "opco",
            opcoSubrogation: true,
            priseEnChargeMontantCents: null,
            priseEnChargeUnite: null,
            formation: { dureeHeures: 7 },
            client,
            enrollments: [],
          },
        };
      }),
    },
    dossierPayeur: {
      findMany: vi.fn(async () => [
        {
          payeurType: "opco_subroge",
          payeurNom: "Atlas",
          montantAttenduCents: 100_000,
          factureFormationId: "f-1",
          factureFormation: facture(),
        },
      ]),
      deleteMany: vi.fn(async () => ({ count: 1 })),
      createMany: vi.fn(async (a: { data: NonNullable<typeof m.ecrites> }) => {
        m.ecrites = a.data;
      }),
    },
    $executeRaw: vi.fn(async (sql: TemplateStringsArray) => {
      if (sql.join("").includes("pg_advisory_xact_lock")) m.ordre.push("verrou");
      return 1;
    }),
    $transaction: vi.fn(async (travail: (tx: unknown) => unknown) => travail(prisma)),
  };
  return { prisma };
});

import { prisma } from "@/lib/prisma";
import { reventilerApresAvoir } from "./dossier-financement";

const TOTAL = { statut: "emise", montantHtCents: -100_000, gesteCommercial: false };
const ecrites = () => m.ecrites?.map((l) => [l.payeurType, l.montantAttenduCents]) ?? null;

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(m, { statut: "refuse", accorde: null, avoirs: [TOTAL], ecrites: null, ordre: [] });
});

describe("reventilerApresAvoir", () => {
  it("dossier refusé : tout à l'entreprise ; la décision est relue sous le verrou", async () => {
    expect(await reventilerApresAvoir("f-1")).toBe(true);
    expect(ecrites()).toEqual([["entreprise", 100_000]]);
    expect(m.ordre).toEqual(["lecture", "verrou", "lecture"]);
  });

  it.each(["accord_recu", "facture", "paiement_recu"])(
    "accord à 600 €, dossier « %s » : 600 € à l'OPCO, 400 € à l'entreprise",
    async (statut) => {
      Object.assign(m, { statut, accorde: 60_000 });
      expect(await reventilerApresAvoir("f-1")).toBe(true);
      expect(ecrites()).toEqual([
        ["opco_subroge", 60_000],
        ["entreprise", 40_000],
      ]);
    },
  );

  it.each(["facture", "paiement_recu"])(
    "dossier « %s » sans montant accordé : rien n'est inventé, l'appelant doit le dire",
    async (statut) => {
      const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
      m.statut = statut;
      expect(await reventilerApresAvoir("f-1")).toBe(false);
      expect(ecrites()).toBeNull();
      expect(prisma.dossierPayeur.deleteMany).not.toHaveBeenCalled();
      journal.mockRestore();
    },
  );

  it.each([
    ["geste commercial total", [{ ...TOTAL, gesteCommercial: true }]],
    ["avoir partiel", [{ ...TOTAL, montantHtCents: -40_000 }]],
    ["avoir total annulé", [{ ...TOTAL, statut: "annulee" }]],
  ])("%s : la facture vit encore, rien n'est écrit", async (_nom, avoirs) => {
    m.avoirs = avoirs;
    expect(await reventilerApresAvoir("f-1")).toBe(true);
    expect(ecrites()).toBeNull();
  });

  it.each(["a_monter", "envoye", "clos"])("dossier « %s » : rien n'est écrit", async (statut) => {
    m.statut = statut;
    expect(await reventilerApresAvoir("f-1")).toBe(true);
    expect(ecrites()).toBeNull();
  });

  it("échec : rendu à l'appelant et journalisé, jamais levé", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(prisma.$transaction).mockRejectedValueOnce(new Error("verrou non obtenu"));
    expect(await reventilerApresAvoir("f-1")).toBe(false);
    expect(journal).toHaveBeenCalledOnce();
    journal.mockRestore();
  });
});
