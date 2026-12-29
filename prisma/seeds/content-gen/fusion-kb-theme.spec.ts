import { describe, expect, it, vi } from "vitest";

import { verifierDoctrineFiche } from "../../../src/lib/knowledge/banned-words";
import { sansSourceInterne } from "../../../src/lib/knowledge/sans-source-interne";
import { interrupteurAllume } from "../../../src/server/seo-pilotage/interrupteurs/registre";
import { ALL_KB_FACTS } from "./seed-kb-facts";
import { fusionnerThemeKb, INTRODUCTIONS, themeAFusionner } from "./fusion-kb-theme";

function fauxPrisma(
  publiques: number,
  opts: { pagePublique?: boolean; corpsEnPlace?: string; ids?: string[] } = {},
) {
  const fiches = ALL_KB_FACTS.filter(
    (f) => f.id.startsWith("ai-act-") && (!opts.ids || opts.ids.includes(f.id)),
  )
    .slice(0, publiques)
    .map((f) => ({
      id: `id-${f.id}`,
      slug: `kb-fact-${f.id}`,
      translations: [{ slug: `kb-fact-${f.id}-fr` }],
    }));
  const ecritures: string[] = [];
  const ecrit: { body: string; bodyText: string } = { body: "", bodyText: "" };
  const tx = {
    knowledgeEntry: {
      upsert: vi.fn(async () => {
        ecritures.push("page");
        return { id: "theme" };
      }),
      findFirst: vi.fn(async (_a: unknown) =>
        opts.pagePublique === false ? null : { id: "theme" },
      ),
      update: vi.fn(async (a: { data: Record<string, unknown> }) => {
        ecritures.push(`archive:${String(a.data["status"])}:${"deletedAt" in a.data}`);
      }),
    },
    knowledgeTranslation: {
      upsert: vi.fn(async (a: { create: { body: string; bodyText: string }; update: object }) => {
        ecritures.push("traduction");
        if (opts.corpsEnPlace !== undefined && Object.keys(a.update).length === 0) {
          return { body: opts.corpsEnPlace };
        }
        ecrit.body = a.create.body;
        ecrit.bodyText = a.create.bodyText;
        return { body: a.create.body };
      }),
    },
    knowledgeSlugHistory: {
      upsert: vi.fn(async (a: { create: { oldSlug: string; entryId: string } }) => {
        ecritures.push(`301:${a.create.oldSlug}>${a.create.entryId}`);
      }),
    },
  };
  const prisma = {
    knowledgeEntry: {
      findMany: vi.fn(async (_a: unknown) => fiches),
    },
    $transaction: vi.fn(async (f: (t: typeof tx) => Promise<unknown>) => f(tx)),
  };
  return { prisma: prisma as never, brut: prisma, tx, ecritures, ecrit };
}

describe("fusion d'un thème kb-fact (P-dc-3)", () => {
  it("éteint par défaut ; un seul thème connu à la fois", () => {
    expect(themeAFusionner({})).toBeNull();
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "" })).toBeNull();
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "ai-act" })).toBe("ai-act");
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "ai-act,web" })).toBeNull();
    expect(themeAFusionner({ KB_FACT_FUSION_THEMES: "inconnu" })).toBeNull();
  });

  it("la carte « Interrupteurs » de la console rend le même verdict", () => {
    const cas = [...Object.keys(INTRODUCTIONS), " ai-act ", "ai-act,", "ai-act,web", "true", ""];
    for (const v of [...cas, undefined]) {
      const env = { KB_FACT_FUSION_THEMES: v };
      expect(interrupteurAllume("KB_FACT_FUSION_THEMES", env), String(v)).toBe(
        themeAFusionner(env) !== null,
      );
    }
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

  const allume = { KB_FACT_FUSION_THEMES: "ai-act" };

  it("page de thème non publique : transaction annulée, aucune fiche archivée, le seed continue", async () => {
    const { prisma, brut, tx, ecritures } = fauxPrisma(12, { pagePublique: false });
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await fusionnerThemeKb(prisma, allume)).toEqual({ theme: "ai-act", fusionnees: 0 });
    expect(log.mock.calls.join("\n")).toMatch(/^::warning::.*pas publique/);
    log.mockRestore();
    // L'erreur sort bien de la transaction : c'est elle qui annule les écritures.
    await expect(brut.$transaction.mock.results[0]!.value).rejects.toThrow(/pas publique/);
    expect(ecritures.filter((e) => e.startsWith("archive") || e.startsWith("301"))).toEqual([]);
    expect(tx.knowledgeEntry.findFirst.mock.calls[0]![0]).toMatchObject({
      where: { id: "theme", status: "published", audience: "public", publishedAt: {} },
    });
  });

  it("toute autre erreur de la transaction remonte (jamais avalée)", async () => {
    const { prisma, tx } = fauxPrisma(12);
    tx.knowledgeEntry.upsert.mockRejectedValueOnce(new Error("base coupée"));
    await expect(fusionnerThemeKb(prisma, allume)).rejects.toThrow("base coupée");
  });

  it("second passage : le contenu en place n'est jamais écrasé ; rien de manquant n'est archivé", async () => {
    const premier = fauxPrisma(12);
    await fusionnerThemeKb(premier.prisma, allume);
    const corpsEnPlace = premier.ecrit.body;

    // Des fiches NON couvertes par la page en place (les suivantes) restent publiques.
    const autres = ALL_KB_FACTS.filter((f) => f.id.startsWith("ai-act-"))
      .slice(12, 23)
      .map((f) => f.id);
    const second = fauxPrisma(20, { corpsEnPlace, ids: autres });
    expect((await fusionnerThemeKb(second.prisma, allume)).fusionnees).toBe(0);
    expect(second.ecrit.body).toBe("");
    expect(second.ecritures.filter((e) => e.startsWith("archive"))).toEqual([]);

    // Après un retour arrière, les fiches déjà couvertes sont de nouveau regroupées.
    const retour = fauxPrisma(12, { corpsEnPlace });
    expect((await fusionnerThemeKb(retour.prisma, allume)).fusionnees).toBe(12);
    expect(retour.ecrit.body).toBe("");
  });

  it("source interne : ni « Source : » ni nom du document ; les sources externes restent", async () => {
    const interne = ALL_KB_FACTS.find(
      (f) => f.id.startsWith("ai-act-") && f.source.startsWith("Axion-IA"),
    )!;
    const externes = ALL_KB_FACTS.filter(
      (f) => f.id.startsWith("ai-act-") && !f.source.startsWith("Axion-IA"),
    ).slice(0, 10);
    const { prisma, ecrit } = fauxPrisma(20, { ids: [interne.id, ...externes.map((f) => f.id)] });
    expect((await fusionnerThemeKb(prisma, allume)).fusionnees).toBe(11);
    for (const texte of [ecrit.body, ecrit.bodyText]) {
      expect(texte).not.toContain("Méthodologie audit AI Act");
      expect(texte.match(/Source :/g)).toHaveLength(10);
    }
    expect(sansSourceInterne(ecrit.body)).toBe(ecrit.body);
  });

  it("ne lit que les fiches publiques au sens de publicEntryFilter", async () => {
    const { prisma, brut } = fauxPrisma(12);
    await fusionnerThemeKb(prisma, allume);
    const { where } = brut.knowledgeEntry.findMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
    };
    expect(where).toMatchObject({
      slug: { startsWith: "kb-fact-ai-act-" },
      status: "published",
      audience: "public",
      confidentiality: "public",
      deletedAt: null,
      publishedAt: { lte: expect.any(Date) },
      AND: [
        { OR: [{ embargoUntil: null }, { embargoUntil: { lte: expect.any(Date) } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }] },
      ],
    });
  });

  it("introduction : 300 mots au moins, conforme à la doctrine, sans chiffre", () => {
    const intro = INTRODUCTIONS["ai-act"].paragraphes.join(" ");
    expect(intro.split(/\s+/).length).toBeGreaterThanOrEqual(300);
    expect(verifierDoctrineFiche({ fait: intro })).toEqual([]);
    expect(intro).not.toMatch(/\d|aucun gain garanti|Axion-IA(?!\.com)/i);
  });
});
