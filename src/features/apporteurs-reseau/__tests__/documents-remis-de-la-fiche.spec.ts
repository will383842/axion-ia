// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  remisA: vi.fn(),
  remisB: vi.fn(),
  versions: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurDocumentRemis: { findMany: (...a: unknown[]) => h.remisA(...a) },
    documentEnvoyeRemis: { findMany: (...a: unknown[]) => h.remisB(...a) },
    apporteurReseau: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => true, enteteObjetR2: vi.fn() }));
vi.mock("../annexes-versions", async (orig) => ({
  ...(await orig<typeof import("../annexes-versions")>()),
  listerVersions: (...a: unknown[]) => h.versions(...a),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { lireDocumentsRemisDeLApporteur } from "../documents-annexes-console";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const S1 = "a".repeat(64);
const S2 = "b".repeat(64);
const v = (sha: string) => ({
  sha256: sha,
  cleR2: "k",
  taille: 1,
  deposeAt: new Date("2026-11-01T00:00:00Z"),
  deposePar: null,
  retireeAt: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.remisA.mockResolvedValue([]);
  h.remisB.mockResolvedValue([]);
  h.versions.mockResolvedValue([v(S1), v(S2)]);
});

describe("lireDocumentsRemisDeLApporteur", () => {
  it("une ligne par document et version : numéro de version, contexte, dernier envoi", async () => {
    h.remisA.mockResolvedValue([
      {
        documentId: "guide-demarrage",
        versionSha256: S2,
        contexte: "contrat_signe",
        remisAt: new Date("2026-12-02T10:00:00Z"),
      },
      {
        documentId: "guide-demarrage",
        versionSha256: S2,
        contexte: "renvoi_contrat",
        remisAt: new Date("2026-12-01T10:00:00Z"),
      },
    ]);
    const r = await lireDocumentsRemisDeLApporteur(ID);
    expect(r.panne).toBe(false);
    expect(r.documents).toHaveLength(1);
    expect(r.documents[0]).toMatchObject({
      documentId: "guide-demarrage",
      versionNumero: 2,
      sha256: S2,
      quand: "Contrat signé",
      versionRetrouvable: true,
    });
    expect(h.remisA.mock.calls[0]![0].where).toMatchObject({ apporteurId: ID });
  });

  it("une version qui n'est plus au registre n'a pas de lien", async () => {
    h.remisA.mockResolvedValue([
      {
        documentId: "guide-demarrage",
        versionSha256: "c".repeat(64),
        contexte: "lien_dossier",
        remisAt: new Date("2026-12-02T10:00:00Z"),
      },
    ]);
    const r = await lireDocumentsRemisDeLApporteur(ID);
    expect(r.documents[0]).toMatchObject({ versionNumero: null, versionRetrouvable: false });
  });

  it("rien remis : liste vide, pas de panne", async () => {
    expect(await lireDocumentsRemisDeLApporteur(ID)).toEqual({ documents: [], panne: false });
  });

  it("base en panne : on le dit, on ne fait pas croire à une liste vide", async () => {
    h.remisA.mockRejectedValue(new Error("boom"));
    expect(await lireDocumentsRemisDeLApporteur(ID)).toEqual({ documents: [], panne: true });
  });
});
