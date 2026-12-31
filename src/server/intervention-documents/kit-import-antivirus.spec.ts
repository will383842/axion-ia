/**
 * @vitest-environment node
 * Import ZIP des kits : antivirus sous `CV_ANTIVIRUS_OUVERTURE`, sur le worker.
 */
import JSZip from "jszip";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  verifier: vi.fn(async (_o: Buffer): Promise<string> => "ok"),
  marquer: vi.fn(),
  televerser: vi.fn(async () => ({})),
  creerDoc: vi.fn(async () => ({ id: "doc1" })),
}));
vi.mock("@/server/careers/cv-storage", () => ({
  verifierAuDepot: m.verifier,
  DELAI_FLUX_MS: 45_000,
}));
vi.mock("@/server/securite/alertes-fichiers", () => ({ signalerAccepteSansControle: m.marquer }));
vi.mock("@/lib/r2-storage", () => ({ uploadToR2: m.televerser, getObjectBufferR2: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    interventionDocument: { findUnique: async () => null, create: m.creerDoc, update: vi.fn() },
    interventionDocumentVersion: {
      aggregate: async () => ({ _max: { version: null } }),
      create: async () => ({ id: "ver1" }),
      update: vi.fn(),
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { prisma };
});

import { importKitFromZip } from "./kit-import";

async function kit(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("Formation_IA_Express/Documents_PDF/01_Livret_Apprenant.pdf", "%PDF- essai");
  zip.file("Formation_IA_Express/Documents_DOCX/01_Livret_Apprenant.docx", "docx essai");
  return zip.generateAsync({ type: "nodebuffer" });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "true");
  m.verifier.mockResolvedValue("ok");
});

describe("import ZIP des kits et antivirus", () => {
  it("variable non posée : rien n'est analysé, l'import est inchangé", async () => {
    vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "");
    const r = await importKitFromZip(await kit());
    expect(r.created).toBeGreaterThan(0);
    expect(m.verifier).not.toHaveBeenCalled();
    expect(m.marquer).not.toHaveBeenCalled();
  });

  it("fichiers sains : les deux sont analysés, rien n'est marqué", async () => {
    const r = await importKitFromZip(await kit());
    expect(r.created).toBeGreaterThan(0);
    expect(m.verifier).toHaveBeenCalledTimes(2 * r.created);
    expect(m.marquer).not.toHaveBeenCalled();
  });

  it("fichier refusé : document écarté, listé dans les erreurs, rien d'écrit", async () => {
    m.verifier.mockImplementation(async (o: Buffer) =>
      o.toString().startsWith("docx") ? "infecte" : "ok",
    );
    const r = await importKitFromZip(await kit());
    expect(r.created).toBe(0);
    expect(r.errors.join(" ")).toMatch(/antivirus/);
    expect(m.creerDoc).not.toHaveBeenCalled();
    expect(m.televerser).not.toHaveBeenCalled();
  });

  it("antivirus muet : le récapitulatif dit quels documents sont entrés sans contrôle", async () => {
    m.verifier.mockResolvedValue("muet");
    const r = await importKitFromZip(await kit());
    expect(r.sansControle).toHaveLength(r.created);
  });

  it("antivirus muet : importé et marqué", async () => {
    m.verifier.mockResolvedValue("muet");
    const r = await importKitFromZip(await kit());
    expect(r.created).toBeGreaterThan(0);
    expect(m.marquer).toHaveBeenCalledWith(expect.any(String), {
      type: "InterventionDocumentVersion",
      id: "ver1",
    });
  });
});
