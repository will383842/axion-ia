// M8 : l'alerte « à régler à part » ne dit pas « à virer sans attendre » quand une reprise attend.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alerte: vi.fn(async (_a: unknown) => true), lu: null as unknown }));
vi.mock("../alerte-interne", () => ({ alerteInterne: h.alerte }));
vi.mock("../alerte-virement-gele", () => ({ alerterVirementsGeles: vi.fn() }));
vi.mock("../interrupteur-versement-mensuel", () => ({ versementMensuelActif: () => true }));
vi.mock("../versement-du-mois", () => ({ lireVersementDuMois: async () => h.lu }));
vi.mock("../versements-en-examen", () => ({ lireVersementsEnExamen: async () => [] }));

import { passerAlertesVersement } from "../versement-alertes";

const lire = (repriseEnAttenteCents: number, o: Record<string, unknown> = {}) => ({
  mois: "2027-01",
  moisVersement: "2027-02",
  personnes: [],
  primesAValider: 0,
  aPart: [
    {
      gelee: false,
      repriseEnAttenteCents,
      piece: {
        numero: "AXI-APP-1",
        apporteur: "Camille Essai",
        apporteurId: "a1",
        totalCents: 1_000,
        echeance: new Date("2027-01-20T12:00:00Z"),
        echeanceDepassee: false,
        recue: false,
        ...o,
      },
    },
  ],
});
const message = async () => {
  await passerAlertesVersement(new Date("2027-01-15T09:00:00Z"));
  return (h.alerte.mock.calls[0]![0] as { message: string }).message;
};

describe("alerte « à régler à part » et reprise en attente", () => {
  beforeEach(() => h.alerte.mockClear());

  it("reprise en attente : ne pas virer encore", async () => {
    h.lu = lire(500);
    const m = await message();
    expect(m).toContain("Ne virez pas encore : une reprise attend d'être déduite.");
    expect(m).not.toContain("À virer sans attendre");
  });

  it.each([
    ["sans reprise", 0, {}],
    ["facture de la personne", 500, { recue: true }],
    ["sous accord", 500, { sousAccord: true }],
  ])("%s : l'alerte d'avant", async (_t, reprise, o) => {
    h.lu = lire(reprise as number, o as Record<string, unknown>);
    expect(await message()).toContain("À virer sans attendre");
  });
});
