/**
 * Déduction de la Journée IA : câblage de la modification d'un brouillon classique. La règle réelle
 * tourne ; seuls Prisma, la lecture des journées et l'interrupteur sont simulés.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JOURNEE_IA_TIER } from "@/content/pricing";

const m = vi.hoisted(() => ({
  devisFindUnique: vi.fn(),
  devisUpdateMany: vi.fn(),
  settingFindUnique: vi.fn(),
  dedFindMany: vi.fn(),
  dedCreate: vi.fn(),
  dedUpdateMany: vi.fn(),
  dedCount: vi.fn(),
  journees: vi.fn(),
  config: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const racine = {
    devis: { findUnique: m.devisFindUnique, updateMany: m.devisUpdateMany },
    client: { findUnique: vi.fn().mockResolvedValue({ idcc: null }) },
    emailOutbox: { findFirst: vi.fn().mockResolvedValue(null) },
    setting: { findUnique: m.settingFindUnique },
    clientTestInterne: { findUnique: vi.fn().mockResolvedValue(null) },
    deductionJourneeIa: {
      findMany: m.dedFindMany,
      create: m.dedCreate,
      updateMany: m.dedUpdateMany,
      count: m.dedCount,
    },
    $transaction: async (fn: (t: unknown) => unknown) => fn(racine),
  };
  return { prisma: racine };
});
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: m.config }));
vi.mock("@/server/qualiopi/devis/deduction-journee-ia/sources", () => ({
  journeesDuClient: m.journees,
}));

import { modifierDevisClassiqueBrouillonAction } from "./devis-classique-modifier";

const CLIENT = "550e8400-e29b-41d4-a716-446655440001";
const DEVIS = "550e8400-e29b-41d4-a716-446655440002";
const JOURNEE = "550e8400-e29b-41d4-a716-446655440003";
const MAJ = "2026-12-08T10:00:00.000Z";
const PRIX = Math.round((JOURNEE_IA_TIER.priceFlat ?? 0) * 100);

const ligneMep = {
  designation: "Automatisation des devis",
  quantite: 1,
  prixUnitaireHtCents: 650_000,
};
const ligneDeduction = {
  designation: "Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7",
  quantite: 1,
  prixUnitaireHtCents: -PRIX,
  type: "deduction_journee_ia" as const,
  journeeDevisId: JOURNEE,
};
const appeler = (lignes: unknown[], extra: Record<string, unknown> = {}) =>
  modifierDevisClassiqueBrouillonAction({
    id: DEVIS,
    attenduMajLe: MAJ,
    input: { clientId: CLIENT, lignes: lignes as never, activite: "implementation", ...extra },
  });

beforeEach(() => {
  vi.clearAllMocks();
  m.devisFindUnique.mockResolvedValue({
    id: DEVIS,
    clientId: CLIENT,
    statut: "brouillon",
    offreSha256: null,
    updatedAt: new Date(MAJ),
    dateValidite: new Date("2027-01-08T10:00:00.000Z"),
    conditionsParticulieres: null,
    journeeIa: false,
  });
  m.devisUpdateMany.mockResolvedValue({ count: 1 });
  m.config.mockResolvedValue("assujetti");
  m.settingFindUnique.mockResolvedValue({ value: { etat: "actif" } });
  m.dedFindMany.mockResolvedValue([]);
  m.dedCount.mockResolvedValue(0);
  m.dedCreate.mockResolvedValue({ id: "ded1" });
  m.dedUpdateMany.mockResolvedValue({ count: 1 });
  m.journees.mockResolvedValue([
    {
      journeeDevisId: JOURNEE,
      numero: "AXI-DEV-2026-041",
      dateJournee: "2026-11-14",
      origineDate: "mission",
      realisee: true,
      prixHtCents: PRIX,
      remboursee: false,
      dejaDeduite: null,
    },
  ]);
});

describe("modifierDevisClassiqueBrouillonAction : déduction de la Journée IA", () => {
  it("interrupteur allumé : le brouillon et la déduction s'écrivent, total HT réduit", async () => {
    const r = await appeler([ligneMep, ligneDeduction]);
    expect("data" in r).toBe(true);
    expect(m.devisUpdateMany.mock.calls[0]?.[0].data.montantTotalHtCents).toBe(650_000 - PRIX);
    expect(m.dedCreate.mock.calls[0]?.[0].data).toMatchObject({
      devisId: DEVIS,
      journeeDevisId: JOURNEE,
      montantRetenuCents: PRIX,
      statut: "proposee",
    });
  });

  it("interrupteur ÉTEINT : ligne de déduction refusée, aucune écriture", async () => {
    m.settingFindUnique.mockResolvedValue(null);
    const r = await appeler([ligneMep, ligneDeduction]);
    expect(r).toEqual({ error: "La déduction du prix de la Journée IA n'est pas activée." });
    expect(m.dedCreate).not.toHaveBeenCalled();
  });

  it("interrupteur éteint et aucune ligne : chemin historique, aucune lecture de déduction", async () => {
    m.settingFindUnique.mockResolvedValue(null);
    const r = await appeler([ligneMep]);
    expect("data" in r).toBe(true);
    expect(m.dedCount).not.toHaveBeenCalled();
    expect(m.dedCreate).not.toHaveBeenCalled();
  });

  it("la règle est rejouée côté serveur : journée remboursée, refus", async () => {
    m.journees.mockResolvedValue([
      {
        journeeDevisId: JOURNEE,
        numero: "AXI-DEV-2026-041",
        dateJournee: "2026-11-14",
        origineDate: "mission",
        realisee: true,
        prixHtCents: PRIX,
        remboursee: true,
        dejaDeduite: null,
      },
    ]);
    const r = await appeler([ligneMep, ligneDeduction]);
    expect(r).toMatchObject({ error: expect.stringContaining("remboursée") });
    expect(m.dedCreate).not.toHaveBeenCalled();
  });

  it("ligne de déduction retirée sans motif : refus ; avec motif : `retiree`", async () => {
    m.dedCount.mockResolvedValue(1);
    m.dedFindMany.mockResolvedValue([{ id: "a", journeeDevisId: JOURNEE, motif: null }]);
    const sans = await appeler([ligneMep]);
    expect(sans).toMatchObject({ error: expect.stringContaining("motif") });
    const avec = await appeler([ligneMep], { motifDeduction: "Le client renonce à la déduction" });
    expect("data" in avec).toBe(true);
    expect(m.dedUpdateMany.mock.calls.at(-1)?.[0].data).toMatchObject({ statut: "retiree" });
  });

  it("montant différent de celui proposé sans motif : refus", async () => {
    const r = await appeler([ligneMep, { ...ligneDeduction, prixUnitaireHtCents: -50_000 }]);
    expect(r).toMatchObject({ error: expect.stringContaining("motif") });
  });
});

describe("audit des gestes de déduction", () => {
  it("modification : un événement qualiopi.devis.deduction_journee_ia.proposee est journalisé", async () => {
    const { logQualiopiActivity } = await import("@/server/actions/qualiopi/_guards");
    await appeler([ligneMep, ligneDeduction]);
    expect(vi.mocked(logQualiopiActivity).mock.calls.map((c) => c[0].action)).toContain(
      "qualiopi.devis.deduction_journee_ia.proposee",
    );
  });
});
