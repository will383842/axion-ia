// @vitest-environment node
/**
 * Un seul acompte actif par devis : refus à la lecture (plan pur) ET sous verrou du devis, dans la
 * transaction de création (deux clics simultanés).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  devisFind: vi.fn(),
  genererFactureLibre: vi.fn(),
  garde: vi.fn(),
  txOpts: vi.fn(),
  tx: { marqueur: "tx" },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    devis: { findUnique: (...a: unknown[]) => h.devisFind(...a) },
    $transaction: async (fn: (tx: unknown) => unknown, opts?: unknown) => {
      h.txOpts(opts);
      return fn(h.tx);
    },
    documentSignature: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/financements/facture-libre", () => ({
  genererFactureLibre: (...a: unknown[]) => h.genererFactureLibre(...a),
  genererAvoirFacture: vi.fn(),
  enregistrerPaiementFacture: vi.fn(),
  garderUnSeulAcompte: (...a: unknown[]) => h.garde(...a),
}));
vi.mock("@/server/qualiopi/financements/dossier-financement", () => ({
  transitionnerDossier: vi.fn(),
  creerDossierDepuisSession: vi.fn(),
}));

import { genererFactureDepuisDevisAction } from "./facturation-hub";

const DEVIS_ID = "33333333-3333-4333-8333-333333333333";

function devis(factures: unknown[] = []) {
  return {
    id: DEVIS_ID,
    numero: "AXI-DEV-2030-001",
    statut: "accepte",
    activite: "implementation",
    refClient: null,
    clientId: "cli-1",
    lignes: [{ designation: "L", quantite: 1, prixUnitaireHtCents: 100_000, tauxTvaPercent: 20 }],
    acceptedAt: new Date("2030-01-01T00:00:00Z"),
    client: { type: "entreprise" },
    offre: null,
    formuleRetenue: null,
    facturesFormation: factures,
  };
}

const acompte = {
  numero: "AXI-FACT-2030-001",
  montantHtCents: 30_000,
  montantTvaCents: 6_000,
  lignes: [{ designation: "Acompte de 30 % — devis AXI-DEV-2030-001" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  h.genererFactureLibre.mockResolvedValue({ factureId: "f", numero: "N", chorusProRequis: false });
});

describe("deuxième acompte sur un devis", () => {
  it("🔴 refusé quand une facture d'acompte active existe déjà", async () => {
    h.devisFind.mockResolvedValue(devis([acompte]));
    const r = await genererFactureDepuisDevisAction({ devisId: DEVIS_ID, acomptePercent: 30 });
    expect(r).toMatchObject({ error: expect.stringContaining("AXI-FACT-2030-001") });
    expect(h.genererFactureLibre).not.toHaveBeenCalled();
  });

  it("le premier acompte passe : garde sous verrou du devis, PUIS création, dans la même transaction englobante", async () => {
    h.devisFind.mockResolvedValue(devis());
    const ordre: string[] = [];
    h.garde.mockImplementation(async () => void ordre.push("garde"));
    h.genererFactureLibre.mockImplementation(async () => {
      ordre.push("creation");
      return { factureId: "f", numero: "N", chorusProRequis: false };
    });
    const r = await genererFactureDepuisDevisAction({ devisId: DEVIS_ID, acomptePercent: 30 });
    expect(r).toHaveProperty("data");
    expect(h.garde).toHaveBeenCalledWith(h.tx, DEVIS_ID);
    expect(ordre).toEqual(["garde", "creation"]);
    expect(h.txOpts).toHaveBeenCalledWith(expect.objectContaining({ timeout: 120_000 }));
  });

  it("🔴 course : si la garde refuse (l'autre clic a créé l'acompte), rien n'est créé et le message est rendu", async () => {
    h.devisFind.mockResolvedValue(devis());
    h.garde.mockRejectedValue(new Error("Ce devis a déjà une facture d'acompte (AXI-FACT-9)."));
    const r = await genererFactureDepuisDevisAction({ devisId: DEVIS_ID, acomptePercent: 30 });
    expect(r).toMatchObject({ error: expect.stringContaining("AXI-FACT-9") });
    expect(h.genererFactureLibre).not.toHaveBeenCalled();
  });

  it("un solde (sans acompte demandé) n'est pas concerné", async () => {
    h.devisFind.mockResolvedValue(devis([acompte]));
    const r = await genererFactureDepuisDevisAction({ devisId: DEVIS_ID });
    expect(r).toHaveProperty("data");
    expect(h.garde).not.toHaveBeenCalled();
  });
});
