/**
 * B1.4 — acompte et option de prix partenaire sur un BROUILLON classique.
 * Mêmes simulations que `devis-classique-modifier.spec.ts`. Données fictives.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  devisFindUnique: vi.fn(),
  devisUpdateMany: vi.fn(),
  devisUpdate: vi.fn(),
  devisDelete: vi.fn(),
  devisDeleteMany: vi.fn(),
  devisCreate: vi.fn(),
  devisFindMany: vi.fn(),
  clientFindUnique: vi.fn(),
  transaction: vi.fn(),
  outboxFindFirst: vi.fn(),
  estimate: vi.fn(),
  config: vi.fn(),
  log: vi.fn(),
  enqueueEmail: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    devis: {
      findUnique: m.devisFindUnique,
      updateMany: m.devisUpdateMany,
      update: m.devisUpdate,
      delete: m.devisDelete,
      deleteMany: m.devisDeleteMany,
    },
    client: { findUnique: m.clientFindUnique },
    emailOutbox: { findFirst: m.outboxFindFirst },
    $transaction: m.transaction,
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-1", role: "super_admin" }),
  logQualiopiActivity: m.log,
}));
vi.mock("@/server/qualiopi/crm/devis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/crm/devis")>()),
  estimateOpcoCoverage: m.estimate,
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: m.config }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/server/actions/qualiopi/documents", () => ({ genererConventionAction: vi.fn() }));

import { Prisma } from "../../../../prisma/generated/client";
import { modifierDevisClassiqueBrouillonAction } from "./devis-classique-modifier";

const CLIENT = "550e8400-e29b-41d4-a716-446655440001";
const DEVIS = "550e8400-e29b-41d4-a716-446655440002";
const MAJ = "2026-11-08T10:00:00.000Z";

const EXISTANT = {
  id: DEVIS,
  clientId: CLIENT,
  statut: "brouillon",
  offreSha256: null,
  updatedAt: new Date(MAJ),
  dateValidite: new Date("2026-12-08T10:00:00.000Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
  m.devisFindUnique.mockResolvedValue(EXISTANT);
  m.devisUpdateMany.mockResolvedValue({ count: 1 });
  m.outboxFindFirst.mockResolvedValue(null);
  m.config.mockResolvedValue("assujetti");
});

const LIGNES = [{ designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 149000 }];
const OPTION = {
  libelle: "Offre partenaire",
  ligneIndex: 0,
  prixRemiseHtEuros: 990,
  engagements: ["Trois entretiens rapides", "Article invité"],
  atouts: ["Un atout"],
};
const appeler = (extra: Record<string, unknown>) =>
  modifierDevisClassiqueBrouillonAction({
    id: DEVIS,
    attenduMajLe: MAJ,
    input: { clientId: CLIENT, lignes: LIGNES, ...extra },
  });
const ecrit = () => m.devisUpdateMany.mock.calls[0]?.[0].data;

describe("acompte et option : écriture sur brouillon classique", () => {
  it("écrit acompte et option (euros → centimes côté serveur, figée v1)", async () => {
    const r = await appeler({ acompte: { pct: 40, delaiJours: 8 }, optionPartenaire: OPTION });
    expect("data" in r).toBe(true);
    expect(ecrit().acomptePct).toBe(40);
    expect(ecrit().acompteDelaiJours).toBe(8);
    expect(ecrit().optionPrix).toMatchObject({
      v: 1,
      ligneIndex: 0,
      prixUnitaireRemiseHtCents: 99000,
    });
  });
  it("clés absentes : colonnes intactes ; null : effacées", async () => {
    await appeler({});
    expect(ecrit()).not.toHaveProperty("acomptePct");
    expect(ecrit()).not.toHaveProperty("optionPrix");
    m.devisUpdateMany.mockClear();
    await appeler({ acompte: null, optionPartenaire: null });
    expect(ecrit().acomptePct).toBeNull();
    expect(ecrit().acompteDelaiJours).toBeNull();
    expect(ecrit().optionPrix).toBe(Prisma.DbNull);
  });
  it("statut non brouillon : refus, aucune écriture", async () => {
    m.devisFindUnique.mockResolvedValue({ ...EXISTANT, statut: "envoye" });
    const r = await appeler({ acompte: { pct: 40, delaiJours: 8 } });
    expect("error" in r).toBe(true);
    expect(m.devisUpdateMany).not.toHaveBeenCalled();
  });
  it("centimes non entiers refusés (990,005 €)", async () => {
    const r = await appeler({ optionPartenaire: { ...OPTION, prixRemiseHtEuros: 990.005 } });
    expect("error" in r).toBe(true);
    expect(m.devisUpdateMany).not.toHaveBeenCalled();
  });
  it("remise >= prix, ligne hors limites, quantité != 1 : refus", async () => {
    for (const opt of [
      { ...OPTION, prixRemiseHtEuros: 1490 },
      { ...OPTION, ligneIndex: 4 },
    ]) {
      expect("error" in (await appeler({ optionPartenaire: opt }))).toBe(true);
    }
    const r = await modifierDevisClassiqueBrouillonAction({
      id: DEVIS,
      attenduMajLe: MAJ,
      input: {
        clientId: CLIENT,
        lignes: [{ designation: "x", quantite: 2, prixUnitaireHtCents: 149000 }],
        optionPartenaire: OPTION,
      },
    });
    expect("error" in r).toBe(true);
    expect(m.devisUpdateMany).not.toHaveBeenCalled();
  });
  it("pourcentage hors 1–90 ou délai hors 1–60 : refus", async () => {
    expect("error" in (await appeler({ acompte: { pct: 95, delaiJours: 8 } }))).toBe(true);
    expect("error" in (await appeler({ acompte: { pct: 40, delaiJours: 90 } }))).toBe(true);
  });
});
