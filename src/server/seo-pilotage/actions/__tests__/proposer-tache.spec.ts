import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { BlogClaudeRefusError } from "@/server/content-gen/providers/blog-claude-ledger";
import { tachePropositions, type DepsTachePropositions } from "../proposer-tache";

const NOW = new Date("2026-12-07T10:00:00Z");
const ALLUME = { CONTENT_PILOTAGE_SEO: "true" };
const ACTUEL = "Description actuelle de 3 étapes.";

const opp = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  semaine: new Date("2026-12-07"),
  cible: `/fr/blog/${id}`,
  typePage: "article",
  priorite: 10,
  details: { action: "titre_meta", motif: "CTR sous la courbe attendue." },
  ...over,
});

function faux(o: { mode?: unknown; opportunites?: unknown[]; traductions?: unknown[] } = {}) {
  const create = vi.fn().mockResolvedValue({ id: "m" });
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn().mockResolvedValue(o.mode === undefined ? null : { value: o.mode }),
    },
    seoOpportunite: { findMany: vi.fn().mockResolvedValue(o.opportunites ?? []) },
    articleTranslation: {
      findMany: vi.fn().mockResolvedValue(
        o.traductions ?? [
          { articleId: "art-a", slug: "a" },
          { articleId: "art-b", slug: "b" },
        ],
      ),
      findFirst: vi.fn().mockResolvedValue({
        metaTitle: "Titre",
        metaDescription: ACTUEL,
        slug: "a",
      }),
    },
    seoModification: {
      findMany: vi.fn(async () => []),
      count: vi.fn().mockResolvedValue(0),
      create,
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      findFirst: vi.fn().mockResolvedValue(null),
    },
  };
  return { prisma, create };
}

function deps(f: ReturnType<typeof faux>, over: Partial<DepsTachePropositions> = {}) {
  const produire = vi
    .fn()
    .mockResolvedValue({ texte: "Description plus claire en 3 étapes.", coutUsd: 0.01 });
  const fabrique = vi.fn().mockReturnValue(produire);
  const creerPorteur = vi.fn().mockResolvedValue({ jobId: "job-1", contentType: "blog_article" });
  const auto = vi.fn().mockResolvedValue({ appliquees: 0, restees: [] });
  const d: DepsTachePropositions = {
    prisma: f.prisma as never,
    maintenant: () => NOW,
    env: ALLUME,
    creerPorteur,
    blogClaudeActif: () => true,
    fabriquerProduireTexte: fabrique,
    conforme: async () => true,
    traiterAuto: auto,
    disjoncte: async () => false,
    ...over,
  };
  return { d, produire, fabrique, creerPorteur, auto };
}

describe("tâche `propositions` (lot 2) et `auto-borne` (lot 5)", () => {
  it("mode observation (défaut) : aucune lecture d'opportunité, aucun appel, aucune proposition", async () => {
    const f = faux({ opportunites: [opp("a")] });
    const { d, creerPorteur, produire, auto } = deps(f);
    expect(await tachePropositions(d)).toEqual({ issue: "saute", motif: "mode_observation" });
    expect(f.prisma.seoOpportunite.findMany).not.toHaveBeenCalled();
    expect(creerPorteur).not.toHaveBeenCalled();
    expect(produire).not.toHaveBeenCalled();
    expect(auto).not.toHaveBeenCalled();
    expect(f.create).not.toHaveBeenCalled();
  });

  it("disjoncteur déclenché : aucun appel payant, aucune proposition, file auto non traitée", async () => {
    const f = faux({ mode: { mode: "auto_borne" }, opportunites: [opp("a")] });
    const { d, creerPorteur, auto } = deps(f, { disjoncte: async () => true });
    expect(await tachePropositions(d)).toEqual({ issue: "saute", motif: "disjoncteur" });
    expect(creerPorteur).not.toHaveBeenCalled();
    expect(auto).not.toHaveBeenCalled();
    expect(f.create).not.toHaveBeenCalled();
  });

  it("pilotage éteint : saute avant toute lecture", async () => {
    const f = faux({ mode: { mode: "proposition" } });
    const { d } = deps(f, { env: {} });
    expect(await tachePropositions(d)).toEqual({ issue: "saute", motif: "interrupteur_eteint" });
    expect(f.prisma.contentGenConfig.findUnique).not.toHaveBeenCalled();
  });

  it("mode proposition : une proposition `proposee` est créée pour un article du blog", async () => {
    const f = faux({ mode: { mode: "proposition" }, opportunites: [opp("a")] });
    const { d, creerPorteur, fabrique, auto } = deps(f);
    const r = await tachePropositions(d);
    expect(r.issue).toBe("fait");
    expect(creerPorteur).toHaveBeenCalledTimes(1);
    expect(creerPorteur.mock.calls[0]![0]).toMatchObject({ origine: "pilotage" });
    expect(fabrique).toHaveBeenCalledTimes(1);
    expect(f.create).toHaveBeenCalledTimes(1);
    expect(f.create.mock.calls[0]![0].data).toMatchObject({
      cibleId: "art-a",
      champ: "metaDescription",
      etat: "proposee",
    });
    // Mode proposition : le mode automatique n'est jamais appelé.
    expect(auto).not.toHaveBeenCalled();
  });

  it("ne retient que les opportunités `titre_meta` d'articles du blog résolus en base", async () => {
    const f = faux({
      mode: { mode: "proposition" },
      opportunites: [
        opp("a"),
        opp("x", { details: { action: "faq" } }),
        opp("autre", { cible: "/fr/formations/xyz" }),
        opp("inconnu", { cible: "/fr/blog/inconnu" }),
      ],
    });
    const { d, produire } = deps(f);
    await tachePropositions(d);
    expect(produire).toHaveBeenCalledTimes(1);
    const arg = f.prisma.articleTranslation.findMany.mock.calls[0]![0];
    expect(arg.where).toMatchObject({ locale: "fr", article: { status: "published" } });
  });

  it("aucun candidat : fait, sans créer de job porteur ni appeler Claude", async () => {
    const f = faux({ mode: { mode: "proposition" }, opportunites: [] });
    const { d, creerPorteur, produire } = deps(f);
    expect((await tachePropositions(d)).issue).toBe("fait");
    expect(creerPorteur).not.toHaveBeenCalled();
    expect(produire).not.toHaveBeenCalled();
  });

  it("interrupteur Claude éteint : saute sans réserver", async () => {
    const f = faux({ mode: { mode: "proposition" }, opportunites: [opp("a")] });
    const { d, creerPorteur } = deps(f, { blogClaudeActif: () => false });
    expect(await tachePropositions(d)).toEqual({ issue: "saute", motif: "claude_eteint" });
    expect(creerPorteur).not.toHaveBeenCalled();
  });

  it("porteur refusé par la porte de coût : saute avec le motif", async () => {
    const f = faux({ mode: { mode: "proposition" }, opportunites: [opp("a")] });
    const { d } = deps(f, {
      creerPorteur: vi.fn().mockRejectedValue(new BlogClaudeRefusError("x", "plafond_jour")),
    });
    expect(await tachePropositions(d)).toEqual({
      issue: "saute",
      motif: "porte_de_cout:plafond_jour",
    });
  });

  it("panne de Claude (null) : aucune écriture", async () => {
    const f = faux({ mode: { mode: "proposition" }, opportunites: [opp("a")] });
    const { d, produire } = deps(f);
    produire.mockResolvedValue(null);
    await tachePropositions(d);
    expect(f.create).not.toHaveBeenCalled();
  });

  it("au plus 5 candidats par passage", async () => {
    const opps = Array.from({ length: 12 }, (_, i) => opp(`s${i}`));
    const f = faux({
      mode: { mode: "proposition" },
      opportunites: opps,
      traductions: opps.map((o, i) => ({ articleId: `art-${i}`, slug: `s${i}` })),
    });
    const { d, produire } = deps(f);
    await tachePropositions(d);
    expect(produire.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it("mode auto_borne : propose metaDescription PUIS appelle P16 (la file se remplit)", async () => {
    const f = faux({
      mode: { mode: "auto_borne", auto_champs: ["metaDescription"] },
      opportunites: [opp("a")],
    });
    const { d, creerPorteur, auto, produire } = deps(f);
    expect((await tachePropositions(d)).issue).toBe("fait");
    expect(f.prisma.seoModification.updateMany).toHaveBeenCalled(); // expiration
    expect(creerPorteur).toHaveBeenCalledTimes(1);
    expect(produire).toHaveBeenCalledTimes(1);
    expect(f.create).toHaveBeenCalledTimes(1);
    expect(auto).toHaveBeenCalledTimes(1);
  });

  it("mode auto_borne, Claude éteint : aucune proposition, mais la file existante est traitée", async () => {
    const f = faux({
      mode: { mode: "auto_borne", auto_champs: ["metaDescription"] },
      opportunites: [opp("a")],
    });
    const { d, creerPorteur, auto } = deps(f, { blogClaudeActif: () => false });
    expect((await tachePropositions(d)).issue).toBe("fait");
    expect(creerPorteur).not.toHaveBeenCalled();
    expect(f.create).not.toHaveBeenCalled();
    expect(auto).toHaveBeenCalledTimes(1);
  });
});
