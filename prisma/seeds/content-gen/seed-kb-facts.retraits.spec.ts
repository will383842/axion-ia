import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { publicEntryFilter } from "../../../src/lib/knowledge/public-fetch";
import { filtreRetraitsPublics, retraitsConfirmes, reconcileDeletedFacts } from "./seed-kb-facts";

function fauxPrisma(slugsPublics: string[]) {
  const findMany = vi.fn(async () => slugsPublics.map((slug) => ({ slug })));
  const updateMany = vi.fn(async () => ({ count: 7 }));
  return { prisma: { knowledgeEntry: { findMany, updateMany } } as never, findMany, updateMany };
}

const ECRIT = (): string[] => [];

describe("garde « URL qui vont disparaître » (P-technique-3)", () => {
  it("3 retraits publics + non confirmé : updateMany jamais appelé", async () => {
    const { prisma, updateMany } = fauxPrisma(["kb-fact-a-fr", "kb-fact-b-fr", "kb-fact-c-fr"]);
    const sortie = ECRIT();
    const r = await reconcileDeletedFacts(prisma, {
      confirme: false,
      ecrire: (l) => sortie.push(l),
    });
    expect(updateMany).not.toHaveBeenCalled();
    expect(r).toEqual({ archives: 0, retraitsPublics: 3, arrete: true });
    expect(sortie.join("\n")).toContain("kb-fact-a-fr");
    expect(sortie.join("\n")).toContain("confirmer_retraits");
  });

  it("3 retraits publics + confirmé : updateMany appelé", async () => {
    const { prisma, updateMany } = fauxPrisma(["kb-fact-a-fr", "kb-fact-b-fr", "kb-fact-c-fr"]);
    const r = await reconcileDeletedFacts(prisma, { confirme: true, ecrire: () => undefined });
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(r.arrete).toBe(false);
    expect(r.archives).toBe(7);
  });

  it("0 retrait public : updateMany appelé sans confirmation", async () => {
    const { prisma, updateMany } = fauxPrisma([]);
    const r = await reconcileDeletedFacts(prisma, { confirme: false, ecrire: () => undefined });
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(r.arrete).toBe(false);
  });

  it("le prédicat « public » est celui de publicEntryFilter (pas de dérive)", () => {
    const now = new Date("2026-12-16T00:00:00Z");
    const { OR, ...reste } = publicEntryFilter(now);
    const f = filtreRetraitsPublics(["kb-fact-x-fr"], now);
    expect(f).toMatchObject({ ...reste, OR });
    expect(f.slug).toEqual({ startsWith: "kb-fact-", notIn: ["kb-fact-x-fr"] });
  });

  it("SEED_RETRAITS_CONFIRMES : seule la valeur exacte « true » confirme", () => {
    expect(retraitsConfirmes({ SEED_RETRAITS_CONFIRMES: "true" })).toBe(true);
    for (const v of [undefined, "", "false", "TRUE", "1", "yes"])
      expect(retraitsConfirmes({ SEED_RETRAITS_CONFIRMES: v })).toBe(false);
  });
});
