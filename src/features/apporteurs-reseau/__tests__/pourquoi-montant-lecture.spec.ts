/**
 * DS-24 — la lecture du figé : filtre par apporteur, ne lit que des colonnes enregistrées,
 * n'appelle aucun calcul, rend null pour une commission d'un autre apporteur.
 */
import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  commission: vi.fn(),
  facture: vi.fn(),
  virement: vi.fn(),
  paiements: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: { findFirst: m.commission },
    factureFormation: { findUnique: m.facture },
    apporteurVirementCompte: { findFirst: m.virement },
  },
}));
vi.mock("../paiement-integral", () => ({
  paiementsIntegrauxParFacture: m.paiements,
}));

import { lireCommissionFigee } from "../pourquoi-montant-lecture";

const ligne = {
  activite: "audit",
  palier: null,
  parrainage: false,
  statut: "versee",
  factureId: "f1",
  factureHtCents: 100_000,
  prixPublicHtCents: null,
  montantCents: 30_000,
  regleAppliquee: "taux_ht",
  versionContrat: "2.8",
  litigeDepuis: null,
  litigeMotif: null,
  autofactureNumero: "AXI-APP-2026-0001",
  autofactureEmiseAt: new Date("2026-12-01T00:00:00Z"),
  autofactureAttenteMotif: null,
  avoirNumero: null,
  verseeAt: new Date("2026-12-05T00:00:00Z"),
  motifNul: null,
  presentation: { denomination: "Entreprise X" },
};

beforeEach(() => {
  vi.clearAllMocks();
  m.commission.mockResolvedValue(ligne);
  m.facture.mockResolvedValue({ numero: "F-1" });
  m.virement.mockResolvedValue({ ibanFin4: "9876" });
  m.paiements.mockResolvedValue(new Map([["f1", new Date("2026-11-30T00:00:00Z")]]));
});

describe("lireCommissionFigee", () => {
  it("filtre TOUJOURS par apporteur (un objet d'un autre apporteur = absent)", async () => {
    m.commission.mockResolvedValue(null);
    expect(await lireCommissionFigee("c1", "a-autre")).toBeNull();
    expect(m.commission.mock.calls[0]![0].where).toEqual({ id: "c1", apporteurId: "a-autre" });
    expect(m.facture).not.toHaveBeenCalled();
  });

  it("assemble les colonnes enregistrées", async () => {
    const r = (await lireCommissionFigee("c1", "a1"))!;
    expect(r.montantCents).toBe(30_000);
    expect(r.numeroCommande).toBe("F-1");
    expect(r.origineDenomination).toBe("Entreprise X");
    expect(r.virementIbanFin4).toBe("9876");
    expect(r.paiementIntegralLe).toEqual(new Date("2026-11-30T00:00:00Z"));
    expect(r.verseeLe).toEqual(ligne.verseeAt);
  });

  it("n'interroge le virement que pour une commission versée avec numéro", async () => {
    m.commission.mockResolvedValue({ ...ligne, statut: "due", verseeAt: null });
    const r = (await lireCommissionFigee("c1", "a1"))!;
    expect(m.virement).not.toHaveBeenCalled();
    expect(r.virementIbanFin4).toBeNull();
  });

  it("aucune écriture ni calcul dans la source", () => {
    const src = readFileSync("src/features/apporteurs-reseau/pourquoi-montant-lecture.ts", "utf8");
    expect(src).not.toMatch(/calculer/i);
    expect(src).not.toMatch(/\.(create|update|upsert|delete)(Many)?\(/);
    expect(src).not.toMatch(/from "\.\/(commissions|facturation)"/);
  });
});
