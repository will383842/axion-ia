// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// « Reçue par N apporteurs » : prénom et nom sont chiffrés en base, la console les montre en clair.

const h = vi.hoisted(() => ({ gens: vi.fn(), signaler: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentAnnexeVersion: { findMany: vi.fn().mockResolvedValue([]) },
    documentEnvoyeVersion: { findMany: vi.fn().mockResolvedValue([]) },
    apporteurDocumentRemis: { findMany: vi.fn() },
    documentEnvoyeRemis: { findMany: vi.fn() },
    apporteurReseau: { findMany: (...a: unknown[]) => h.gens(...a) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => false,
  enteteObjetR2: vi.fn(),
  getObjectBufferR2: vi.fn(),
  uploadToR2: vi.fn(),
}));
vi.mock("../annexes-versions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../annexes-versions")>()),
  listerVersions: vi.fn().mockResolvedValue([
    {
      sha256: "a".repeat(64),
      cleR2: "k",
      taille: 1,
      deposeAt: new Date("2026-12-01T10:00:00Z"),
      retireeAt: null,
      deposePar: null,
    },
  ]),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";

import { lireDocumentsAnnexes } from "../documents-annexes-console";

beforeAll(() => {
  vi.stubEnv("PII_ENCRYPTION_KEY", "1".repeat(64));
});
afterAll(() => {
  vi.unstubAllEnvs();
});

async function recus() {
  const remises = ["ok", "casse"].map((apporteurId) => ({
    apporteurId,
    versionSha256: "a".repeat(64),
    contexte: "lien_dossier",
    remisAt: new Date("2026-12-02T10:00:00Z"),
  }));
  vi.mocked(prisma.apporteurDocumentRemis.findMany).mockResolvedValue(remises as never);
  vi.mocked(prisma.documentEnvoyeRemis.findMany).mockResolvedValue(remises as never);
  const docs = await lireDocumentsAnnexes();
  return docs.find((d) => d.id === "livret")!.historique[0]!.recus;
}

describe("noms des apporteurs qui ont reçu une version", () => {
  it("sont déchiffrés ; une ligne illisible n'efface pas les autres et ne journalise rien", async () => {
    const chiffre = encryptPii("Factice");
    const abime = chiffre.slice(0, -2) + (chiffre.endsWith("00") ? "11" : "00");
    h.gens.mockResolvedValue([
      { id: "ok", prenom: encryptPii("Prénom"), nom: chiffre },
      { id: "casse", prenom: abime, nom: abime },
    ]);
    const liste = await recus();
    expect(liste.map((r) => [r.apporteurId, r.nom])).toEqual([
      ["ok", "Prénom Factice"],
      ["casse", "Nom illisible"],
    ]);
    expect(h.signaler).not.toHaveBeenCalled();
  });
});
