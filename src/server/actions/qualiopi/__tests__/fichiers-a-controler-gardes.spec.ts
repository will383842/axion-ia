// @vitest-environment node
// Les gestes qui refusent un fichier sans verdict « sain » : validation d'une pièce de formateur,
// lien vers un accord de financement, et la marque posée sur une facture reçue.
import { beforeEach, describe, expect, it, vi } from "vitest";

const DOC = "22222222-2222-4222-8222-222222222222";
const MESSAGE = "33333333-3333-4333-8333-333333333333";

const m = vi.hoisted(() => ({
  verifier: vi.fn(async (): Promise<string> => "muet"),
  valider: vi.fn(),
  lien: vi.fn(async () => "https://exemple.test/signe"),
  journal: vi.fn(async (_a: unknown) => ({})),
  pieceFindUnique: vi.fn(),
  accord: vi.fn(),
}));

vi.mock("@/server/securite/reprise-fichiers-a-controler", () => ({
  verifierFichier: m.verifier,
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: vi.fn(async () => ({ userId: DOC, role: "super_admin" })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getSignedUrlR2: m.lien,
  uploadToR2: vi.fn(async () => undefined),
  getObjectBufferR2: vi.fn(),
}));
vi.mock("@/server/pieces/depot-controle", async (orig) => ({
  ...(await orig<typeof import("@/server/pieces/depot-controle")>()),
  controlerPiece: async () => ({
    ok: true,
    aControler: true,
    typeMime: "application/pdf",
    taille: 5,
    sha256: "a".repeat(64),
    octets: new Uint8Array([37, 80, 68, 70, 45]),
    nomFichier: "facture.pdf",
  }),
  chiffrerPieceAuRepos: () => Buffer.from("chiffre"),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    trainerDocument: {
      findUnique: (...a: unknown[]) => m.pieceFindUnique(...a),
      updateMany: m.valider,
      update: m.valider,
    },
    opcoSuiviEntreprise: { findUnique: m.accord },
    activityLog: {
      create: m.journal,
      findMany: async () => [],
      findFirst: async () => null,
    },
    apporteurFactureRecue: { count: async () => 0, create: vi.fn(async () => ({})) },
    commissionApporteur: { count: async () => 1 },
    $executeRaw: async () => 1,
    $queryRaw: async () => [],
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { prisma };
});

beforeEach(() => {
  vi.clearAllMocks();
  m.verifier.mockResolvedValue("muet");
});

describe("aucun geste sans verdict sain", () => {
  it("validation d'une pièce de formateur refusée", async () => {
    const { validateTrainerDocumentAction } =
      await import("@/server/actions/qualiopi/trainer-documents");
    m.pieceFindUnique.mockResolvedValue({
      type: "diplome",
      archiveAt: null,
      rejetMotif: null,
      fichierUrl: null,
      contenu: { trainerDocumentId: DOC },
      dateExpiration: null,
    });
    const r = await validateTrainerDocumentAction({ id: DOC, statutValidation: "valide" });
    expect(r).toHaveProperty("error", expect.stringMatching(/à contrôler/));
    expect(m.verifier).toHaveBeenCalledWith("TrainerDocument", DOC);
    expect(m.valider).not.toHaveBeenCalled();
  });

  it("aucun lien vers un accord de financement", async () => {
    const { lienAccordEntrepriseAction } =
      await import("@/server/actions/qualiopi/suivi-entreprise-opco");
    m.accord.mockResolvedValue({ accordFichierKey: `opco-suivi/${DOC}/accord-${MESSAGE}.pdf` });
    const r = await lienAccordEntrepriseAction({ dossierId: DOC });
    expect(r).toHaveProperty("error", expect.stringMatching(/à contrôler/));
    expect(m.verifier).toHaveBeenCalledWith("OpcoSuiviMessage", MESSAGE);
    expect(m.lien).not.toHaveBeenCalled();
  });
});
