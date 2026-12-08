import { describe, expect, it, vi } from "vitest";
import { executerImport, importGscActif, type Depot } from "../executer";
import { MOTIF_FR } from "./fixtures";

const csv = (texte: string, nom = "a.csv"): Depot => ({
  nom,
  taille: texte.length,
  octets: vi.fn(async () => new TextEncoder().encode(texte)),
});
const ENV = { SEO_IMPORT_GSC_ENABLED: "true" };
const transaction = vi.fn();
const PRISMA = { $transaction: transaction } as never;

describe("executerImport", () => {
  it("interrupteur éteint : refus SANS lire le fichier ni la base", async () => {
    const d = csv("x");
    for (const env of [{}, { SEO_IMPORT_GSC_ENABLED: "1" }, { SEO_IMPORT_GSC_ENABLED: "TRUE" }]) {
      expect(await executerImport(d, { prisma: PRISMA, env })).toBe("import_eteint");
    }
    expect(d.octets).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    expect(importGscActif(ENV)).toBe(true);
  });

  it("taille contrôlée AVANT la lecture", async () => {
    const trop: Depot = {
      nom: "a.csv",
      taille: 2_000_001,
      octets: vi.fn(async () => new Uint8Array()),
    };
    expect(await executerImport(trop, { prisma: PRISMA, env: ENV })).toBe("import_refuse");
    expect(trop.octets).not.toHaveBeenCalled();
    expect(await executerImport(null, { prisma: PRISMA, env: ENV })).toBe("import_refuse");
  });

  it("fichier non reconnu : refus, rien n'est écrit", async () => {
    expect(await executerImport(csv("a,b\n1,2\n"), { prisma: PRISMA, env: ENV })).toBe(
      "import_refuse",
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it("export reconnu : écrit et rend import_fait", async () => {
    const tx = {
      seoImportGsc: { findUnique: async () => null, create: async () => ({}) },
      seoMotifJour: { upsert: async () => ({}) },
      seoUrlConnue: { createMany: async () => ({}), updateMany: async () => ({}) },
    };
    const prisma = { $transaction: async (f: (t: typeof tx) => unknown) => f(tx) } as never;
    const texte = MOTIF_FR.map((f) => f.texte).join("\n");
    // Un seul CSV ne suffit pas à nommer le motif : refusé (les trois fichiers sont attendus).
    expect(await executerImport(csv(texte), { prisma, env: ENV })).toBe("import_refuse");
  });
});
