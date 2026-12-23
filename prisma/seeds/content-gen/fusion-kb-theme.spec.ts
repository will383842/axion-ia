import { describe, expect, it, vi } from "vitest";

import { verifierDoctrineFiche } from "../../../src/lib/knowledge/banned-words";
import { ALL_KB_FACTS } from "./seed-kb-facts";
import { fusionnerThemeKb, INTRODUCTIONS, themeAFusionner } from "./fusion-kb-theme";

function fauxPrisma(
  publiques: number,
  pageExistante: { status: string; deletedAt: Date | null } | null = null,
) {
  const fiches = ALL_KB_FACTS.filter((f) => f.id.startsWith("ai-act-"))
    .slice(0, publiques)
    .map((f) => ({
      id: `id-${f.id}`,
      slug: `kb-fact-${f.id}`,
      translations: [{ slug: `kb-fact-${f.id}-fr` }],
    }));
  const ecritures: string[] = [];
  const tx = {
    knowledgeEntry: {
      upsert: vi.fn(async () => {
        ecritures.push("page");
        return { id: "theme" };
      }),
      update: vi.fn(async (a: { data: Record<string, unknown> }) => {
        ecritures.push(`archive:${String(a.data["status"])}:${"deletedAt" in a.data}`);
      }),
    },
    knowledgeTranslation: { upsert: vi.fn(async () => void ecritures.push("traduction")) },
    knowledgeSlugHistory: {
      upsert: vi.fn(async (a: { create: { oldSlug: string; entryId: string } }) => {
        ecritures.push(`301:${a.create.oldSlug}>${a.create.entryId}`);
      }),
    },
  };
  const prisma = {
    knowledgeEntry: {
      findMany: vi.fn(async () => fiches),
      findUnique: vi.fn(async () => pageExistante),
    },
    $transaction: vi.fn(async (f: (t: typeof tx) => Promise<unknown>) => f(tx)),
  };
  return { prisma: prisma as never, brut: prisma, ecritures };
}

describe("fusion d'un thème kb-fact (P-dc-3)", () => {
  it("éteint par défaut ; un seul thème connu à la fois", () => {
    expect(themeAFusionner({})).toBeNull();
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "" })).toBeNull();
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "ai-act" })).toBe("ai-act");
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "ai-act,web" })).toBeNull();
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "inconnu" })).toBeNull();
  });

  it("éteint : aucune lecture, aucune écriture", async () => {
    const { prisma, brut } = fauxPrisma(20);
    expect(await fusionnerThemeKb(prisma, {})).toMatchObject({ fusionnees: 0 });
    expect(brut.knowledgeEntry.findMany).not.toHaveBeenCalled();
    expect(brut.$transaction).not.toHaveBeenCalled();
  });

  it("chaque fiche archivée a sa 301, écrite AVANT ; jamais de suppression", async () => {
    const { prisma, ecritures } = fauxPrisma(12);
    const bilan = await fusionnerThemeKb(prisma, { KB_FACT_FUSION_THEMES: "ai-act" });
    expect(bilan.fusionnees).toBe(12);
    expect(ecritures.slice(0, 2)).toEqual(["page", "traduction"]);
    const suite = ecritures.slice(2);
    expect(suite).toHaveLength(24);
    for (let i = 0; i < suite.length; i += 2) {
      expect(suite[i]).toMatch(/^301:kb-fact-ai-act-\d+-fr>theme$/);
      expect(suite[i + 1]).toBe("archive:archived:false");
    }
  });

  it("moins de 10 fiches publiques : rien n'est écrit", async () => {
    const { prisma, brut } = fauxPrisma(9);
    expect((await fusionnerThemeKb(prisma, { KB_FACT_FUSION_THEMES: "ai-act" })).fusionnees).toBe(
      0,
    );
    expect(brut.$transaction).not.toHaveBeenCalled();
  });

  it("page de thème retirée ou archivée : rien n'est écrit (sinon 301 vers un 404)", async () => {
    for (const page of [
      { status: "archived", deletedAt: null },
      { status: "published", deletedAt: new Date() },
    ]) {
      const { prisma, brut } = fauxPrisma(12, page);
      expect((await fusionnerThemeKb(prisma, { KB_FACT_FUSION_THEMES: "ai-act" })).fusionnees).toBe(
        0,
      );
      expect(brut.$transaction).not.toHaveBeenCalled();
    }
  });

  it("introduction : 300 mots au moins, conforme à la doctrine, sans chiffre", () => {
    const intro = INTRODUCTIONS["ai-act"].paragraphes.join(" ");
    expect(intro.split(/\s+/).length).toBeGreaterThanOrEqual(300);
    expect(verifierDoctrineFiche({ fait: intro })).toEqual([]);
    expect(intro).not.toMatch(/\d|aucun gain garanti|Axion-IA(?!\.com)/i);
  });
});
