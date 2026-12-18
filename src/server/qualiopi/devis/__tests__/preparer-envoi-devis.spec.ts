/**
 * Le service extrait de `sendDevisAction` : il fait TOUT sauf l'e-mail et n'écrit jamais « envoyé ».
 * (Le comportement de l'action elle-même est verrouillé par ses propres tests, restés verts.)
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  generateDocument: vi.fn(),
  creerToken: vi.fn(),
  verrou: vi.fn(),
  enAttente: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({ logQualiopiActivity: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => h.generateDocument(...a),
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  creerTokenDocument: (...a: unknown[]) => h.creerToken(...a),
}));
vi.mock("@/server/qualiopi/devis/marquer-devis-envoye", () => ({
  prendreVerrouEnvoiDevis: (...a: unknown[]) => h.verrou(...a),
}));
vi.mock("@/server/qualiopi/devis/email-devis-en-attente", () => ({
  emailDevisEnAttente: (...a: unknown[]) => h.enAttente(...a),
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: async () => false,
}));
vi.mock("@/server/qualiopi/documents/donnees-pdf-devis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/documents/donnees-pdf-devis")>()),
  lireContextePdfDevis: vi.fn(async () => ({})),
  donneesPdfDevis: vi.fn(() => ({
    identite: {},
    formules: undefined,
    lignes: [{ designation: "Journée", quantite: 1, prixUnitaireHtCents: 100000 }],
    regimeTva: "assujetti",
    tauxTvaStandardPercent: 20,
  })),
}));

import { EnvoiRefuse, preparerEnvoiDevis } from "../preparer-envoi-devis";

const ID = "11111111-1111-4111-8111-111111111111";
const tx = { devis: { findUnique: (...a: unknown[]) => h.findUnique(...a) } } as never;
const etat = () => ({
  documentGenereId: null,
  fichierPdfUrl: null,
  jetonCree: false,
  numeroDevis: "",
});

function devis(over: Record<string, unknown> = {}) {
  return {
    id: ID,
    numero: "AXI-DEV-2026-001",
    clientId: "c1",
    statut: "brouillon",
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    lignes: [],
    journeeIa: false,
    replacesDevisId: null,
    replacesDevis: null,
    offre: null,
    offreSha256: null,
    montantTotalHtCents: 100000,
    dateValidite: new Date("2026-12-31T00:00:00Z"),
    client: {
      type: "entreprise",
      raisonSociale: "Client SA",
      contactNom: "Camille",
      contactEmail: "client@example.test",
      contactFonction: null,
    },
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.verrou.mockResolvedValue(true);
  h.enAttente.mockResolvedValue(false);
  h.findUnique.mockResolvedValue(devis());
  h.generateDocument.mockResolvedValue({ id: "piece-1", numero: "DOC-1" });
  h.creerToken.mockResolvedValue({ token: "tok-secret" });
});

describe("preparerEnvoiDevis", () => {
  it("rend lien, PDF, numéro et montant TTC, sans code de signature ni écriture", async () => {
    const e = etat();
    const r = await preparerEnvoiDevis(tx, ID, e);
    expect(r.numero).toBe("AXI-DEV-2026-001");
    expect(r.montantTtcCents).toBe(120000);
    expect(r.lienSignature).toContain("/fr/portail/signer/tok-secret");
    expect(r.codeSignature).toBeNull();
    expect(r.pdf).toEqual({
      nom: "AXI-DEV-2026-001.pdf",
      r2Key: expect.stringMatching(/^documents\/\d{4}\/devis\/DOC-1\.pdf$/),
    });
    expect(e.jetonCree).toBe(true);
    expect(e.documentGenereId).toBe("piece-1");
  });

  it("refuse un devis déjà envoyé avant tout PDF ni jeton", async () => {
    h.findUnique.mockResolvedValue(devis({ statut: "envoye" }));
    await expect(preparerEnvoiDevis(tx, ID, etat())).rejects.toBeInstanceOf(EnvoiRefuse);
    expect(h.generateDocument).not.toHaveBeenCalled();
    expect(h.creerToken).not.toHaveBeenCalled();
  });

  it("refuse un client sans e-mail de contact avant tout PDF", async () => {
    h.findUnique.mockResolvedValue(devis({ client: { ...devis().client, contactEmail: null } }));
    await expect(preparerEnvoiDevis(tx, ID, etat())).rejects.toThrow(/adresse e-mail/);
    expect(h.generateDocument).not.toHaveBeenCalled();
  });

  it("refuse quand le verrou d'envoi est pris", async () => {
    h.verrou.mockResolvedValue(false);
    await expect(preparerEnvoiDevis(tx, ID, etat())).rejects.toThrow(/déjà en cours/);
    expect(h.findUnique).not.toHaveBeenCalled();
  });

  it("le contrôle de l'appelant joue avant le PDF", async () => {
    await expect(
      preparerEnvoiDevis(tx, ID, etat(), {
        controleContenu: () => {
          throw new EnvoiRefuse("autre client", "autre_client");
        },
      }),
    ).rejects.toThrow("autre client");
    expect(h.generateDocument).not.toHaveBeenCalled();
  });
});
