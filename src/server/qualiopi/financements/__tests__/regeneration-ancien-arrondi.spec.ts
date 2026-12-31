// @vitest-environment node

/**
 * Une pièce émise avec l'ancien arrondi (`Math.round`, demi-centime vers +∞) a en base un HT qui
 * diffère d'un centime du calcul actuel : son PDF n'est pas régénéré. Montants fictifs.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const m = {
    facture: vi.fn(),
    maj: vi.fn(async () => ({})),
    origine: vi.fn(),
    generer: vi.fn(async (_input: unknown) => ({ id: "doc-neuf" })),
  };
  const prisma = {
    factureFormation: {
      findUnique: (...a: unknown[]) => m.facture(...a),
      update: (...a: unknown[]) => (m.maj as (...x: unknown[]) => unknown)(...a),
    },
    trainingSession: { findUnique: vi.fn(async () => null) },
    documentGenere: { findFirst: vi.fn(async () => null) },
  };
  return { m, prisma };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (input: unknown) => h.m.generer(input),
}));
vi.mock("@/server/qualiopi/documents/version-piece-origine", () => ({
  versionGabaritDeLaPieceOrigine: vi.fn(async () => undefined),
}));
vi.mock("@/server/qualiopi/financements/avoir-instantane-origine", () => ({
  lireAvoirOrigine: (...a: unknown[]) => h.m.origine(...a),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn(async () => ({})),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn(async () => 20),
}));
vi.mock("@/lib/legal-identity", () => ({ resolveRibFacture: vi.fn(async () => null) }));

import {
  genererPdfFactureFormation,
  montantPorteAncienArrondi,
} from "../facture-formation-emission";

const L = (quantite: number, prixUnitaireHtCents: number) => ({
  designation: "Ligne fictive",
  quantite,
  prixUnitaireHtCents,
});

const REFUS_AVEC_PDF =
  "PDF non régénéré : cette pièce a été émise avec l'ancien arrondi, le PDF d'origine fait foi. Rien n'a été produit.";

function piece(over: Record<string, unknown>) {
  return {
    id: "fac-1",
    numero: "FICTIF-1",
    destinataireNom: "Client fictif",
    destinataireSiret: null,
    destinataireAdresse: null,
    destinataireTvaIntracom: null,
    refClient: null,
    regimeTva: "assujetti",
    subrogation: false,
    numeroDossierOpco: null,
    documentId: "doc-origine",
    emiseAt: new Date("2026-01-15T10:00:00Z"),
    echeanceAt: null,
    sessionId: null,
    destinataire: null,
    session: null,
    avoirDeId: null,
    avoirDe: null,
    clientId: "client-1",
    ...over,
  };
}

const avoir = (montantHtCents: number, lignes: unknown) =>
  piece({
    avoirDeId: "fac-0",
    avoirDe: { numero: "FICTIF-0" },
    montantHtCents,
    lignes,
  });

async function regenerer(p: Record<string, unknown>) {
  h.m.facture.mockResolvedValue(p);
  return genererPdfFactureFormation("fac-1");
}

function rienProduit() {
  expect(h.m.generer).not.toHaveBeenCalled();
  expect(h.m.maj).not.toHaveBeenCalled();
}

beforeEach(() => {
  h.m.generer.mockClear();
  h.m.maj.mockClear();
  h.m.origine.mockReset();
  h.m.origine.mockResolvedValue({
    motifAvoir: "motif fictif",
    avoirSurNumero: "FICTIF-0",
    documentId: "doc-origine",
  });
});

describe("montantPorteAncienArrondi", () => {
  it("vrai seulement pour l'écart propre à l'ancien arrondi", () => {
    const lignes = [L(1.5, -33_333)];
    expect(montantPorteAncienArrondi(-49_999, lignes)).toBe(true);
    expect(montantPorteAncienArrondi(-50_000, lignes)).toBe(false);
    expect(montantPorteAncienArrondi(-12_345, lignes)).toBe(false);
  });

  it("faux si le montant ou les lignes sont absents, vides ou illisibles", () => {
    expect(montantPorteAncienArrondi(null, [L(1.5, -33_333)])).toBe(false);
    expect(montantPorteAncienArrondi(0, null)).toBe(false);
    expect(montantPorteAncienArrondi(0, [])).toBe(false);
    expect(montantPorteAncienArrondi(-49_999, "x")).toBe(false);
    expect(montantPorteAncienArrondi(-49_999, [null])).toBe(false);
    expect(montantPorteAncienArrondi(-49_999, [L(1.5, -33_333), { quantite: "1" }])).toBe(false);
  });
});

describe("régénération et ancien arrondi", () => {
  it("avoir émis avec l'ancien arrondi : refusé, rien produit ni écrit", async () => {
    const r = await regenerer(avoir(-49_999, [L(1.5, -33_333)]));
    expect(r).toStrictEqual({ error: REFUS_AVEC_PDF });
    rienProduit();
    expect(h.m.origine).not.toHaveBeenCalled();
  });

  it("avoir au nouvel arrondi : accepté", async () => {
    const r = await regenerer(avoir(-50_000, [L(1.5, -33_333)]));
    expect(r).toStrictEqual({ data: { factureId: "fac-1", documentId: "doc-neuf" } });
  });

  it("avoir à quantité entière : accepté", async () => {
    const r = await regenerer(avoir(-66_666, [L(2, -33_333)]));
    expect("error" in r).toBe(false);
  });

  it("facture à remise négative décimale émise avec l'ancien arrondi : refusée", async () => {
    const r = await regenerer(
      piece({ montantHtCents: 50_001, lignes: [L(1, 100_000), L(1.5, -33_333)] }),
    );
    expect(r).toStrictEqual({ error: REFUS_AVEC_PDF });
    rienProduit();
  });

  it("facture importée aux totaux sans rapport avec ses lignes : acceptée comme avant", async () => {
    const r = await regenerer(
      piece({ montantHtCents: 123_456, lignes: [L(1, 100_000), L(1.5, -33_333)] }),
    );
    expect("error" in r).toBe(false);
    expect(h.m.generer).toHaveBeenCalledTimes(1);
  });

  it("aucun PDF d'origine : refusée sans prétendre qu'un PDF d'origine existe", async () => {
    const r = await regenerer(
      piece({
        documentId: null,
        montantHtCents: 50_001,
        lignes: [L(1, 100_000), L(1.5, -33_333)],
      }),
    );
    expect("error" in r).toBe(true);
    if (!("error" in r)) return;
    expect(r.error).toContain("ancien arrondi");
    expect(r.error).not.toMatch(/origine|fait foi/);
    rienProduit();
  });
});
