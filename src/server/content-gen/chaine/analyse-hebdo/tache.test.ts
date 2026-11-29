import { describe, expect, it } from "vitest";
import type { AppelAnalyste } from "./analyste";
import { tacheAnalyseHebdo, type PrismaAnalyse } from "./tache";

const MAINTENANT = new Date("2026-11-26T10:00:00Z");

interface Donnees {
  readonly existantes?: number;
  readonly besoins?: ReadonlyArray<{ statut: string }>;
  readonly briefs?: ReadonlyArray<{ statut: string }>;
  readonly refus?: ReadonlyArray<{ role: string; code: string }>;
  readonly couts?: ReadonlyArray<{ jobId: string | null; role: string | null; costUsd: number }>;
  readonly jobs?: ReadonlyArray<{ id: string; status: string }>;
  readonly resultats?: ReadonlyArray<{
    echeance: string;
    affichages: number | null;
    clics: number | null;
    position: number | null;
    details: unknown;
  }>;
  readonly gabarits?: ReadonlyArray<{
    slug: string;
    contentType: string;
    systemPrompt: string;
  }>;
}

function fauxPrisma(donnees: Donnees = {}): {
  readonly prisma: PrismaAnalyse;
  readonly crees: Array<Record<string, unknown>>;
  readonly nombreLots: () => number;
  readonly filtres: Array<{ readonly gte: Date; readonly lt: Date }>;
} {
  const crees: Array<Record<string, unknown>> = [];
  const filtres: Array<{ readonly gte: Date; readonly lt: Date }> = [];
  let lots = 0;
  const prisma = {
    contenuProposition: {
      count: async () => donnees.existantes ?? 0,
      createMany: async (args: { data: Array<Record<string, unknown>> }) => {
        lots += 1;
        crees.push(...args.data);
        return { count: args.data.length };
      },
    },
    contenuBesoin: {
      findMany: async (args: { where: { createdAt: { gte: Date; lt: Date } } }) => {
        filtres.push(args.where.createdAt);
        return donnees.besoins ?? [];
      },
    },
    contenuBrief: { findMany: async () => donnees.briefs ?? [] },
    contenuRefus: { findMany: async () => donnees.refus ?? [] },
    costLedger: { findMany: async () => donnees.couts ?? [] },
    contentGenJob: { findMany: async () => donnees.jobs ?? [] },
    contenuResultat: { findMany: async () => donnees.resultats ?? [] },
    contentTemplate: { findMany: async () => donnees.gabarits ?? [] },
  } as unknown as PrismaAnalyse;
  return { prisma, crees, nombreLots: () => lots, filtres };
}

function matiere(sur: Donnees = {}): Donnees {
  return {
    besoins: [{ statut: "nouveau" }],
    briefs: [{ statut: "valide" }],
    refus: [{ role: "expert", code: "generique" }],
    couts: [{ jobId: "j1", role: "redacteur", costUsd: 1.2 }],
    jobs: [{ id: "j1", status: "published" }],
    gabarits: [
      { slug: "blog-from-title-v1", contentType: "blog_from_title", systemPrompt: "prompt" },
    ],
    ...sur,
  };
}

const PROPOSITION = {
  type: "prompt",
  role: "redacteur",
  gabaritSlug: "blog-from-title-v1",
  constat: "Deux refus sur trois viennent de l'expert.",
  hypothese: "Le plan manque de faits datés.",
  changement: "Tu rédiges un article de blog en français, avec une réponse directe en tête.",
  effetAttendu: "Moins de refus génériques.",
  risque: "Un texte plus court.",
  critereEvaluation: "Taux de réussite sur 20 contenus.",
};

const analyste =
  (texte: string): AppelAnalyste =>
  async () => ({ texte, coutUsd: 0.08 });

describe("tâche d'analyse hebdomadaire (C15)", () => {
  it("écrit les propositions en `a_relire`, avec la semaine écoulée et le gabarit visé", async () => {
    const { prisma, crees } = fauxPrisma(matiere());
    const r = await tacheAnalyseHebdo({
      prisma,
      appel: analyste(JSON.stringify({ propositions: [PROPOSITION] })),
      maintenant: () => MAINTENANT,
    });
    expect(r).toEqual({
      issue: "fait",
      semaine: "2026-11-16",
      propositions: 1,
      coutUsd: 0.08,
    });
    expect(crees).toHaveLength(1);
    expect(crees[0]).toMatchObject({
      id: "chaine-prop-2026-11-16-1",
      type: "prompt",
      role: "redacteur",
      statut: "a_relire",
      resultatMesure: { gabaritSlug: "blog-from-title-v1" },
    });
    expect((crees[0]!["semaine"] as Date).toISOString()).toBe("2026-11-16T00:00:00.000Z");
  });

  it("le lundi matin analyse la semaine écoulée : 23/11 → 30/11 exclu", async () => {
    const { prisma, crees, filtres } = fauxPrisma(matiere());
    const r = await tacheAnalyseHebdo({
      prisma,
      appel: analyste(JSON.stringify({ propositions: [PROPOSITION] })),
      // 09 h 17 à Paris (UTC+1) = 08 h 17 UTC.
      maintenant: () => new Date("2026-11-30T08:17:00Z"),
    });
    expect(r).toMatchObject({ issue: "fait", semaine: "2026-11-23", propositions: 1 });
    expect(crees[0]?.["id"]).toBe("chaine-prop-2026-11-23-1");
    expect((crees[0]?.["semaine"] as Date).toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(filtres[0]?.gte.toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(filtres[0]?.lt.toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });

  it("écrit toutes les propositions de la semaine en un seul lot atomique", async () => {
    const faux = fauxPrisma(matiere());
    const BRIEF = {
      type: "brief",
      role: "strateg",
      constat: "Un seul brief validé sur la semaine.",
      hypothese: "Le brief manque de faits datés.",
      changement: "Exiger un fait daté dans chaque brief.",
      effetAttendu: "Des briefs plus vérifiables.",
      risque: "Un brief un peu plus long.",
      critereEvaluation: "Nombre de faits datés par brief.",
    };
    const r = await tacheAnalyseHebdo({
      prisma: faux.prisma,
      appel: analyste(JSON.stringify({ propositions: [PROPOSITION, BRIEF] })),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "fait", propositions: 2 });
    expect(faux.nombreLots()).toBe(1);
    expect(faux.crees).toHaveLength(2);
  });

  it("ne réanalyse jamais une semaine déjà faite : aucun appel modèle", async () => {
    const { prisma, crees } = fauxPrisma(matiere({ existantes: 2 }));
    let appels = 0;
    const r = await tacheAnalyseHebdo({
      prisma,
      appel: async () => {
        appels += 1;
        return { texte: "{}", coutUsd: 0 };
      },
      maintenant: () => MAINTENANT,
    });
    expect(r).toEqual({ issue: "deja_faite", semaine: "2026-11-16" });
    expect(appels).toBe(0);
    expect(crees).toHaveLength(0);
  });

  it("une semaine sans matière n'appelle pas le modèle", async () => {
    const { prisma, crees } = fauxPrisma();
    let appels = 0;
    const r = await tacheAnalyseHebdo({
      prisma,
      appel: async () => {
        appels += 1;
        return { texte: "{}", coutUsd: 0 };
      },
      maintenant: () => MAINTENANT,
    });
    expect(r).toEqual({ issue: "vide", semaine: "2026-11-16" });
    expect(appels).toBe(0);
    expect(crees).toHaveLength(0);
  });

  it("une sortie invalide n'écrit rien et remonte le coût", async () => {
    const { prisma, crees } = fauxPrisma(matiere());
    const r = await tacheAnalyseHebdo({
      prisma,
      appel: analyste("je ne sais pas"),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "propositions_invalides", coutUsd: 0.08 });
    expect(crees).toHaveLength(0);
  });

  it("une proposition qui viole un garde-fou n'écrit rien", async () => {
    const { prisma, crees } = fauxPrisma(matiere());
    const r = await tacheAnalyseHebdo({
      prisma,
      appel: analyste(
        JSON.stringify({
          propositions: [{ ...PROPOSITION, changement: "Relever le plafond de coût à 5 $." }],
        }),
      ),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "propositions_invalides" });
    expect(crees).toHaveLength(0);
  });
});
