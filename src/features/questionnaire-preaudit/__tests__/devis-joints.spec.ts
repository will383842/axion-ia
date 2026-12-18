/**
 * Les devis dans l'e-mail du questionnaire : bloc + PDF + statuts à l'envoi réel, rien de marqué si
 * l'e-mail n'est pas parti, et AUCUNE écriture pour l'aperçu et le test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({ logQualiopiActivity: vi.fn() }));
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  findMany: vi.fn(),
  outboxUpdateMany: vi.fn(),
  transaction: vi.fn(),
  preparer: vi.fn(),
  marquer: vi.fn(),
  revoquer: vi.fn(),
  entete: vi.fn(),
  mode: vi.fn(),
  generateDocument: vi.fn(),
  creerToken: vi.fn(),
  upload: vi.fn(),
  sentryMessage: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
  captureMessage: (...a: unknown[]) => h.sentryMessage(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    devis: { findMany: (...a: unknown[]) => h.findMany(...a) },
    emailOutbox: { updateMany: (...a: unknown[]) => h.outboxUpdateMany(...a) },
    $transaction: async (f: (t: unknown) => unknown) => f({ tx: true }),
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  enteteObjetR2: (...a: unknown[]) => h.entete(...a),
  isR2Configured: () => true,
  uploadToR2: (...a: unknown[]) => h.upload(...a),
}));
vi.mock("@/server/email/outbox-service", () => ({
  resoudreMode: async (...a: unknown[]) => h.mode(...a),
}));
vi.mock("@/server/qualiopi/devis/marquer-devis-envoye", () => ({
  marquerDevisEnvoye: (...a: unknown[]) => h.marquer(...a),
}));
vi.mock("@/server/qualiopi/devis/preparer-envoi-devis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/devis/preparer-envoi-devis")>()),
  preparerEnvoiDevis: (...a: unknown[]) => h.preparer(...a),
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  revoquerTokensDocument: (...a: unknown[]) => h.revoquer(...a),
  creerTokenDocument: (...a: unknown[]) => h.creerToken(...a),
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => h.generateDocument(...a),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: vi.fn(async () => ({ buffer: Buffer.from("%PDF-apercu") })),
}));
vi.mock("@/server/qualiopi/documents/apercu-filigrane", () => ({
  avecFiligraneApercu: (x: unknown) => x,
}));
vi.mock("@/server/qualiopi/documents/templates/devis", () => ({ DevisPdf: () => null }));
vi.mock("@/server/qualiopi/documents/donnees-pdf-devis", () => ({
  SELECT_DEVIS_POUR_PDF: { id: true },
  lireContextePdfDevis: vi.fn(async () => ({})),
  donneesPdfDevis: vi.fn(() => ({
    lignes: [{ designation: "x", quantite: 1, prixUnitaireHtCents: 100000 }],
    regimeTva: "assujetti",
    tauxTvaStandardPercent: 20,
  })),
}));

vi.mock("../fiches-jointes", () => ({ LIMITE_PJ_QUESTIONNAIRE_OCTETS: 7 * 1_048_576 }));

import { MessagePourWill } from "@/features/dossier-client/message-affichable";
import {
  blocsDevisApercu,
  envoyerAvecDevis,
  idsDevisValides,
  pdfApercuDevis,
} from "../devis-joints";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CLIENT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function prepare(id: string, numero: string) {
  return {
    devisId: id,
    numero,
    montantTtcCents: 120000,
    montantHtCents: 100000,
    lienSignature: `https://axion-ia.com/fr/portail/signer/tok-${numero}`,
    codeSignature: null,
    pdf: { nom: `${numero}.pdf`, r2Key: `documents/2026/devis/${numero}.pdf` },
    pieceId: `piece-${numero}`,
    pdfCle: `documents/2026/devis/${numero}.pdf`,
    contactEmail: "client@example.test",
    devis: { updatedAt: new Date("2026-12-01"), replacesDevisId: null, replacesDevis: null },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.mode.mockResolvedValue("auto");
  h.entete.mockResolvedValue({ taille: 1000, etag: "x" });
  h.preparer.mockImplementation(async (_tx, id: string, etat: Record<string, unknown>) => {
    etat["jetonCree"] = true;
    etat["documentGenereId"] = `piece-${id}`;
    return prepare(id, id === A ? "DEV-A" : "DEV-B");
  });
});

describe("envoyerAvecDevis", () => {
  it("2 devis : un seul e-mail avec 2 blocs et 2 PDF, puis les 2 devis marqués envoyés", async () => {
    const ordre: string[] = [];
    h.marquer.mockImplementation(async () => void ordre.push("marquer"));
    const enfiler = vi.fn(async () => {
      ordre.push("enfiler");
      return { enqueued: true };
    });
    await envoyerAvecDevis({ clientId: CLIENT, ids: [A, B], octetsFiches: 500, enfiler });
    expect(enfiler).toHaveBeenCalledTimes(1);
    const [blocs, pieces] = enfiler.mock.calls[0] as unknown as [
      Array<{ numero: string; lien: string }>,
      Array<{ filename: string; r2Key: string }>,
    ];
    expect(blocs.map((b) => b.numero)).toEqual(["DEV-A", "DEV-B"]);
    expect(blocs[0]!.lien).toContain("/portail/signer/");
    expect(pieces.map((p) => p.filename)).toEqual(["DEV-A.pdf", "DEV-B.pdf"]);
    expect(h.marquer).toHaveBeenCalledTimes(2);
    // « envoyé » ne s'écrit qu'APRÈS la mise en file.
    expect(ordre).toEqual(["enfiler", "marquer", "marquer"]);
    expect(h.revoquer).not.toHaveBeenCalled();
  });

  it("échec d'envoi : aucun devis marqué envoyé, liens révoqués", async () => {
    const enfiler = vi.fn(async () => ({ enqueued: false }));
    await expect(
      envoyerAvecDevis({ clientId: CLIENT, ids: [A, B], octetsFiches: 0, enfiler }),
    ).rejects.toBeInstanceOf(MessagePourWill);
    expect(h.marquer).not.toHaveBeenCalled();
    expect(h.revoquer).toHaveBeenCalledTimes(2);
  });

  it("l'enfilage lève : aucun statut changé", async () => {
    const enfiler = vi.fn(async () => {
      throw new Error("redis");
    });
    await expect(
      envoyerAvecDevis({ clientId: CLIENT, ids: [A], octetsFiches: 0, enfiler }),
    ).rejects.toThrow("redis");
    expect(h.marquer).not.toHaveBeenCalled();
    expect(h.revoquer).toHaveBeenCalledTimes(1);
  });

  it("e-mail retenu pour validation : refusé, ligne de corbeille refusée, rien de marqué", async () => {
    const enfiler = vi.fn(async () => ({ garePourValidation: true, outboxId: "o1" }));
    await expect(
      envoyerAvecDevis({ clientId: CLIENT, ids: [A], octetsFiches: 0, enfiler }),
    ).rejects.toBeInstanceOf(MessagePourWill);
    expect(h.marquer).not.toHaveBeenCalled();
    expect(h.outboxUpdateMany).toHaveBeenCalledTimes(1);
    expect(h.revoquer).toHaveBeenCalledTimes(1);
  });

  it("gabarit réglé « à valider » : refus avant toute préparation", async () => {
    h.mode.mockResolvedValue("validation");
    const enfiler = vi.fn();
    await expect(
      envoyerAvecDevis({ clientId: CLIENT, ids: [A], octetsFiches: 0, enfiler }),
    ).rejects.toThrow(/à valider/);
    expect(h.preparer).not.toHaveBeenCalled();
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("pièces jointes trop lourdes (fiches + devis) : refus avant l'e-mail, rien de marqué", async () => {
    h.entete.mockResolvedValue({ taille: 4 * 1_048_576, etag: "x" });
    const enfiler = vi.fn();
    await expect(
      envoyerAvecDevis({
        clientId: CLIENT,
        ids: [A, B],
        octetsFiches: 0,
        enfiler,
      }),
    ).rejects.toThrow(/Mo/);
    expect(enfiler).not.toHaveBeenCalled();
    expect(h.marquer).not.toHaveBeenCalled();
  });

  it("devis d'un autre client : refusé par le contrôle passé au service", async () => {
    h.preparer.mockImplementation(async (_tx, _id, _etat, opts) => {
      opts.controleContenu({ clientId: "autre" });
      return prepare(A, "DEV-A");
    });
    await expect(
      envoyerAvecDevis({ clientId: CLIENT, ids: [A], octetsFiches: 0, enfiler: vi.fn() }),
    ).rejects.toThrow(/pas celui de ce client/);
    expect(h.marquer).not.toHaveBeenCalled();
  });
});

describe("aperçu et test : aucune écriture", () => {
  it("lien factice, montant TTC, aucun jeton ni pièce numérotée ni statut", async () => {
    h.findMany.mockResolvedValue([{ id: A, numero: "DEV-A", clientId: CLIENT }]);
    const { blocs, rendus } = await blocsDevisApercu(CLIENT, [A]);
    expect(blocs).toEqual([{ numero: "DEV-A", montantTtcCents: 120000, lien: "#apercu" }]);
    const pdf = await pdfApercuDevis(rendus);
    expect(pdf[0]!.filename).toBe("apercu-devis-DEV-A.pdf");
    expect(pdf[0]!.r2Key).toMatch(/^apercu-devis\/v1\/[0-9a-f]{64}\.pdf$/);
    expect(h.creerToken).not.toHaveBeenCalled();
    expect(h.generateDocument).not.toHaveBeenCalled();
    expect(h.preparer).not.toHaveBeenCalled();
    expect(h.marquer).not.toHaveBeenCalled();
    expect(h.outboxUpdateMany).not.toHaveBeenCalled();
    // La lecture ne cible que les brouillons de CE client.
    expect(h.findMany.mock.calls[0]![0].where).toMatchObject({
      clientId: CLIENT,
      statut: "brouillon",
    });
  });

  it("un devis qui n'est pas un brouillon de ce client fait refuser l'aperçu", async () => {
    h.findMany.mockResolvedValue([]);
    await expect(blocsDevisApercu(CLIENT, [A])).rejects.toBeInstanceOf(MessagePourWill);
  });
});

describe("idsDevisValides", () => {
  it("ne garde que des UUID, sans doublon", () => {
    expect(idsDevisValides([A, A, "x", 3, B.toUpperCase()])).toEqual([A, B]);
  });
});
