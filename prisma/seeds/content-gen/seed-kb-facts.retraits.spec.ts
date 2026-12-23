import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { verifierDoctrineFiche } from "../../../src/lib/knowledge/banned-words";
import { publicEntryFilter } from "../../../src/lib/knowledge/public-fetch";
import {
  ALL_KB_FACTS,
  filtreRetraitsPublics,
  planifierFiche,
  retraitsConfirmes,
  reconcileDeletedFacts,
  seedKbFacts,
} from "./seed-kb-facts";

function fauxPrisma(slugsPublics: string[]) {
  const findMany = vi.fn(async (_args?: unknown) =>
    slugsPublics.map((slug) => ({ slug, translations: [{ slug: `${slug}-fr` }] })),
  );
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
    expect(sortie.join("\n")).toContain("- /fr/connaissances/kb-fact-a-fr-fr");
    expect(sortie.join("\n")).toContain("confirmer_retraits");
  });

  it("la liste affiche le slug de TRADUCTION fr, pas celui de l'entrée, et filtre les faits conservés", async () => {
    const { prisma, findMany } = fauxPrisma(["kb-fact-a"]);
    const sortie = ECRIT();
    await reconcileDeletedFacts(prisma, { confirme: false, ecrire: (l) => sortie.push(l) });
    expect(sortie).toContain("- /fr/connaissances/kb-fact-a-fr");
    expect(sortie).not.toContain("- /fr/connaissances/kb-fact-a");
    const appel = findMany.mock.calls[0]![0] as {
      where: { slug: { notIn: string[] } };
      select: { translations: unknown };
    };
    expect(appel.where.slug.notIn).toEqual(ALL_KB_FACTS.map((f) => `kb-fact-${f.id}`));
    expect(appel.select.translations).toEqual({
      where: { locale: "fr" },
      select: { slug: true },
    });
  });

  it("non confirmé : une annotation ::warning:: part sur la sortie standard", async () => {
    const { prisma } = fauxPrisma(["kb-fact-a"]);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await reconcileDeletedFacts(prisma, { confirme: false, ecrire: () => undefined });
    const lignes = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(lignes.some((l) => l.startsWith("::warning::") && l.includes("1"))).toBe(true);
  });

  it("une fiche publiée repassée en brouillon par l'upsert est signalée par le plan", () => {
    const violations = verifierDoctrineFiche({ fait: "Nous citons Qualiopi." });
    const p = planifierFiche(
      { status: "published", deletedAt: null, briefMarkdown: null },
      violations,
    );
    expect(p.statut).toBe("draft");
    expect(p.repasseeEnBrouillon).toBe(true);
    expect(planifierFiche(null, violations).repasseeEnBrouillon).toBe(false);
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

  it("non confirmé : le updateMany exclut lui-même les fiches publiques (même sous course)", async () => {
    const { prisma, updateMany } = fauxPrisma([]);
    await reconcileDeletedFacts(prisma, { confirme: false, ecrire: () => undefined });
    const where = (updateMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(JSON.stringify(where)).toContain("NOT");
    expect(where.NOT).toMatchObject({ status: "published", audience: "public" });
  });

  it("non confirmé : l'exclusion porte sur les champs d'état, sans aucune borne de date", async () => {
    const { prisma, updateMany } = fauxPrisma([]);
    await reconcileDeletedFacts(prisma, { confirme: false, ecrire: () => undefined });
    const where = (updateMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(where.NOT).toEqual({
      status: "published",
      audience: "public",
      confidentiality: "public",
    });
    const brut = JSON.stringify(where.NOT);
    expect(brut).not.toContain("publishedAt");
    expect(brut).not.toContain("embargoUntil");
  });

  it("confirmé : le updateMany n'exclut rien de plus", async () => {
    const { prisma, updateMany } = fauxPrisma(["kb-fact-a-fr"]);
    await reconcileDeletedFacts(prisma, { confirme: true, ecrire: () => undefined });
    const where = (updateMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(where.NOT).toBeUndefined();
  });
});

describe("seedKbFacts : le regroupement d'un thème ne prive pas de la réconciliation", () => {
  it("regroupement en échec : les faits supprimés des fichiers ont déjà été réconciliés", async () => {
    vi.stubEnv("KB_FACT_FUSION_THEMES", "ai-act");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const updateMany = vi.fn(async () => ({ count: 0 }));
    const retiree = { status: "archived", deletedAt: null, briefMarkdown: null, translations: [] };
    const prisma = {
      knowledgeEntry: {
        findUnique: vi.fn(async () => retiree),
        upsert: vi.fn(async () => ({ id: "e" })),
        updateMany,
        findMany: vi.fn(async (a: { where: { slug: { startsWith: string } } }) => {
          if (a.where.slug.startsWith === "kb-fact-ai-act-") throw new Error("base coupée");
          return [];
        }),
      },
    } as never;
    await expect(seedKbFacts(prisma)).rejects.toThrow("base coupée");
    expect(updateMany).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
});
