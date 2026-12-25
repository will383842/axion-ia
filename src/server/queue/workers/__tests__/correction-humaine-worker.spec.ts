/**
 * F135 — le worker de génération corrige au lieu de réécrire, sur demande humaine seulement.
 *
 * On fait tourner le vrai `processJob` (modules externes simulés). `corrigerArticle` est simulé :
 * sa logique est testée dans correction/__tests__.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const ordre: string[] = [];
  const state = {
    consoleMarche: true,
    processeur: undefined as undefined | ((job: unknown) => Promise<void>),
    cout: 0,
    /** Ce que la garde du routeur a répondu pendant l'écriture. */
    garde: "non appelée" as string,
    /** À partir du N-ième appel de lecture du coût, le registre rend 3,5 $. */
    depasseDepuis: Infinity,
    appelsCout: 0,
    /** « stop » : le générateur lève STOP-TEST ; « ok » : il rend un article. */
    generateur: "stop" as "stop" | "ok",
    correction: "stop" as "stop" | "impossible" | "ok",
    /** Réponse directe rendue par le générateur ou la correction (undefined : celle du test). */
    reponseDirecte: undefined as string | undefined,
    entreeCorrection: undefined as unknown,
    entreeGenerateur: undefined as unknown,
    /** Registre : fait échouer la lecture à partir du N-ième appel. */
    echecCoutDepuis: Infinity,
    /** Décision du rédacteur en chef simulé. */
    decisionChef: { type: "publier" } as Record<string, unknown>,
    depensesBoucle: [] as number[],
    factCheck: false,
    plafondApresReecriture: false,
    /** Annulation simulée : `leverSiAnnule` lève, `etatExecution` rend « annule ». */
    annule: false,
    /** Rôle pendant lequel l'annulation tombe (après son appel, avant le suivant). */
    annuleDansRole: null as null | "mailleur" | "conformite",
  };
  // Les écritures du worker sont conditionnelles (`updateMany`, jeton d'exécution) : même suivi.
  const ecriture = vi.fn(async (_a?: unknown) => ({ count: 1 }));
  const prisma = {
    contentGenJob: { findUnique: vi.fn(), update: ecriture, updateMany: ecriture },
    reviewQueue: {
      create: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 0 })),
      count: vi.fn(async () => 0),
      findUnique: vi.fn(async () => null),
    },
    coverageCampaign: { findUnique: vi.fn(async () => null) },
    // Plafond du jour : registre lisible et vide (sinon le worker reporte, registre illisible).
    $queryRaw: vi.fn(async () => [{ total: 0 }]),
  };
  /** Tout ce que le worker lit en plus (articles voisins, config…) : vide par défaut. */
  const defauts = new Proxy(prisma as Record<string, unknown>, {
    get(cible, nom: string) {
      if (nom in cible) return cible[nom];
      return new Proxy(
        {},
        {
          get: (_t, methode: string) => async () =>
            methode === "count" ? 0 : methode.startsWith("findMany") ? [] : null,
        },
      );
    },
  });
  const articleTest = {
    title: "Titre de test",
    metaTitle: "Méta titre",
    metaDescription: "Méta description",
    slug: "titre-de-test",
    directAnswer: "Réponse directe. ".repeat(12),
    bodyHtml: "<h2>Un</h2><p>Corps de test.</p>",
    bodyText: "Corps de test.",
    faq: [],
    tags: [],
    indexationTier: "tier_2",
    qualityScore: 90,
    seoScore: 90,
    readabilityScore: 90,
    wordCount: 900,
    readingTimeMinutes: 4,
    totalTokens: 100,
    totalCostUsd: 0.5,
    citations: [],
  };
  return { ordre, state, prisma: defauts as unknown as typeof prisma, articleTest };
});

vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("bullmq", () => {
  class Worker {
    constructor(_n: string, proc: (job: unknown) => Promise<void>) {
      h.state.processeur = proc;
    }
    on() {
      return this;
    }
    close() {
      return Promise.resolve();
    }
  }
  class Queue {
    add() {
      return Promise.resolve();
    }
  }
  class UnrecoverableError extends Error {}
  return { Worker, Queue, UnrecoverableError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
// Le faux prisma ne rejoue pas `startedAt` : l'état d'exécution est simulé « à nous » (le cas
// annulation/relance a sa propre suite : annulation-job-worker.spec.ts).
vi.mock("@/server/queue/lib/annulation-job", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/queue/lib/annulation-job")>();
  return {
    ...reel,
    etatExecution: async () => (h.state.annule ? ("annule" as const) : ("a_nous" as const)),
    leverSiAnnule: async (id: string) => {
      if (h.state.annule) throw new reel.JobAnnuleError(id);
    },
  };
});
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
// PR 17 : réglage console « marche » (modifiable par chaque test via h.state.consoleMarche).
vi.mock("@/server/content-gen/equipe/pilotage", () => ({
  equipeEnMarche: async () => h.state.consoleMarche !== false,
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/template-resolver", () => ({
  resolveTemplateOverride: async () => null,
}));
vi.mock("@/server/content-gen/lib/keyword-lock", () => ({
  acquireKeywordLock: vi.fn(async () => true),
  releaseKeywordLock: vi.fn(async () => undefined),
  KEYWORD_LOCK_TTL_SEC: 1800,
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => {
    h.state.appelsCout += 1;
    if (h.state.plafondApresReecriture && h.ordre.filter((r) => r === "generateur").length >= 2)
      return 3.5;
    if (h.state.appelsCout >= h.state.echecCoutDepuis) throw new Error("registre muet");
    return h.state.appelsCout >= h.state.depasseDepuis ? 3.5 : h.state.cout;
  },
}));
vi.mock("@/server/content-gen/strategie/carte-requetes-source", () => ({
  chargerCarteRequetes: vi.fn(async () => ({})),
}));
vi.mock("@/server/content-gen/equipe/strategie", () => ({
  produireBrief: vi.fn(async () => {
    h.ordre.push("strateg");
    return {
      statut: "brief",
      coutUsd: 0.02,
      brief: { motCle: "ia pme", entites: [], questions: [] },
    };
  }),
}));
vi.mock("@/server/content-gen/equipe/gardien", () => ({
  decider: vi.fn(async () => {
    h.ordre.push("gardien");
    return { decision: "feu_vert", raison: "ok" };
  }),
}));
vi.mock("@/server/content-gen/generators", async () => {
  const { verifierPlafondJob } = await import("@/server/content-gen/providers/plafond-job");
  return {
    getGenerator: () => ({
      generate: vi.fn(async (input: unknown) => {
        h.ordre.push("generateur");
        h.state.entreeGenerateur = input;
        h.state.garde = await verifierPlafondJob("job-1").then(
          () => "ok",
          (e: Error) => `refus : ${e.message}`,
        );
        if (h.state.generateur === "ok") {
          return {
            ...h.articleTest,
            directAnswer: h.state.reponseDirecte ?? h.articleTest.directAnswer,
          };
        }
        throw Object.assign(new Error("STOP-TEST"), { entree: input });
      }),
    }),
  };
});
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));
vi.mock("@/server/qualiopi/config/financing", () => ({ financementPublicCitable: () => false }));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("./../content-quality-improver-worker", () => ({
  addQualityLoopSpend: vi.fn(async (usd: number) => {
    h.state.depensesBoucle.push(usd);
  }),
}));
// Circuit complet : adaptateurs des rôles simulés (leur propre logique est testée ailleurs).
vi.mock("@/server/content-gen/equipe/circuit-article", () => ({
  mailler: vi.fn(async (o: unknown) => {
    h.ordre.push("mailleur");
    if (h.state.annuleDansRole === "mailleur") h.state.annule = true;
    return { output: o, decision: "maillé", liens: [] };
  }),
  editerSeoSortie: vi.fn(async (_j: string, o: unknown) => {
    h.ordre.push("editeur-seo");
    return { output: o, decision: "édité" };
  }),
  conformiteSortie: vi.fn(async () => {
    h.ordre.push("conformite");
    if (h.state.annuleDansRole === "conformite") h.state.annule = true;
    return { decision: "conforme", constats: [], coutUsd: 0 };
  }),
  enChefSortie: vi.fn(async () => {
    h.ordre.push("redacteur-en-chef");
    return { decision: h.state.decisionChef, coutJugeUsd: 0.1 };
  }),
  consigneRenvoi: () => "consigne de renvoi",
}));
vi.mock("@/server/content-gen/fact-check/fact-check-claude", () => ({
  factCheckClaudeActif: () => h.state.factCheck,
  MARQUEUR_FACT_CHECK_CLAUDE: "factCheckClaudePasse",
  decisionFactCheckClaude: vi.fn(async () => ({
    barriere: null,
    sources: [{ url: "https://exemple.test", title: "src" }],
    coutUsd: 0.05,
    affirmations: 1,
    recherches: 1,
  })),
}));
vi.mock("@/server/content-gen/fact-check/verificateur-deux-phases", () => ({
  constituerDossierPreuves: vi.fn(async () => null),
  PLAFOND_RECHERCHES_PHASE_A: 6,
}));
vi.mock("@/server/content-gen/correction/corriger-article", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/server/content-gen/correction/corriger-article")>();
  return {
    ...reel,
    corrigerArticle: vi.fn(async (entree: unknown) => {
      h.ordre.push("correction");
      h.state.entreeCorrection = entree;
      if (h.state.correction === "impossible") {
        throw new reel.CorrectionImpossibleError("Aucun point n'a pu être corrigé.");
      }
      if (h.state.correction === "ok") {
        return {
          ...h.articleTest,
          directAnswer: h.state.reponseDirecte ?? h.articleTest.directAnswer,
          correctionHumaine: { appliques: 1, pointsNonTraites: [] },
        };
      }
      throw new Error("STOP-CORRECTION");
    }),
  };
});
vi.mock("@/server/content-gen/images/select-hero-image", () => ({
  selectHeroImage: vi.fn(async () => null),
}));
vi.mock("@/server/content-gen/shared/ensure-direct-answer", () => ({
  ensureDirectAnswer: vi.fn(async () => ({ repaired: false, directAnswer: "", costUsd: 0 })),
}));

import { ensureDirectAnswer } from "@/server/content-gen/shared/ensure-direct-answer";
import { addQualityLoopSpend } from "../content-quality-improver-worker";
import { startContentGenWorker } from "../content-gen-worker";
import { produireBrief } from "@/server/content-gen/equipe/strategie";
import { decider } from "@/server/content-gen/equipe/gardien";
import { chargerCarteRequetes } from "@/server/content-gen/strategie/carte-requetes-source";
import { releaseKeywordLock } from "@/server/content-gen/lib/keyword-lock";

const ENV_SAUVEES = { ...process.env };

function lancer(contentType = "blog_article") {
  startContentGenWorker();
  const proc = h.state.processeur;
  if (!proc) throw new Error("processeur non capturé");
  return proc({
    data: {
      contentGenJobId: "job-1",
      contentType,
      targetSearchIntent: "informational",
      inputPayload: { primaryKeyword: "ia pme" },
    },
  });
}

beforeEach(() => {
  h.ordre.length = 0;
  h.state.cout = 0;
  h.state.depasseDepuis = Infinity;
  h.state.appelsCout = 0;
  h.state.generateur = "stop";
  h.state.correction = "stop";
  h.state.reponseDirecte = undefined;
  vi.mocked(ensureDirectAnswer).mockClear();
  h.state.entreeCorrection = undefined;
  h.state.entreeGenerateur = undefined;
  h.state.echecCoutDepuis = Infinity;
  h.state.decisionChef = { type: "publier" };
  h.state.depensesBoucle = [];
  h.state.factCheck = false;
  h.state.plafondApresReecriture = false;
  h.state.consoleMarche = true;
  h.state.annule = false;
  h.state.annuleDansRole = null;
  vi.mocked(addQualityLoopSpend).mockClear();
  h.prisma.contentGenJob.findUnique.mockResolvedValue({
    id: "job-1",
    campaignId: null,
    templateId: null,
    idempotencyKey: null,
    inputPayload: { primaryKeyword: "ia pme" },
    outputJsonRaw: null,
    anchorVilleSlug: null,
    anchorDepartementCode: null,
    anchorRegionSlug: null,
    targetAudienceSize: null,
    targetAudienceOrganisation: null,
    correlationId: null,
    qualityImprovementAttempts: 0,
  });
  h.prisma.contentGenJob.update.mockClear();
  vi.mocked(produireBrief).mockClear();
  vi.mocked(decider).mockClear();
  vi.mocked(chargerCarteRequetes)
    .mockReset()
    .mockResolvedValue({} as never);
  vi.mocked(releaseKeywordLock).mockClear();
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
  process.env["CONTENT_GEN_BLOG_CLAUDE"] = "true";
  process.env["CONTENT_EQUIPE_EDITORIALE"] = "true";
});
afterEach(() => {
  process.env = { ...ENV_SAUVEES };
});

import { marqueurDemande, texteDemande } from "@/server/content-gen/quality/demande-humaine";

const CONSIGNE = texteDemande(
  new Date("2026-12-18T10:00:00.000Z"),
  "Corrigez le chiffre du deuxième paragraphe.",
);
const ANCIEN = {
  title: "Ancien titre",
  metaTitle: "Ancien meta",
  bodyHtml: "<h2>Un</h2><p>Ancien corps de l'article, bien relu par un humain.</p>",
  qualityScore: 82,
};

async function avecSortiePrecedente(sortie: Record<string, unknown> | null, extra = {}) {
  const base = await h.prisma.contentGenJob.findUnique();
  h.prisma.contentGenJob.findUnique.mockResolvedValue({
    ...base,
    qualityScore: 82,
    seoScore: 80,
    readabilityScore: 70,
    plagiarismScore: null,
    doctrineCheckPassed: true,
    outputJsonRaw: sortie,
    ...extra,
  });
}

const ecritures = () =>
  (
    h.prisma.contentGenJob.update.mock.calls as unknown as Array<
      [{ data: Record<string, unknown> }]
    >
  ).map((c) => c[0].data);

describe("worker content-gen : correction sur demande humaine (F135)", () => {
  it("demande humaine, type corrigeable : corrigerArticle part du texte d'avant, generator.generate n'est pas appelé", async () => {
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: CONSIGNE });
    await expect(lancer()).rejects.toThrow("STOP-CORRECTION");
    expect(h.ordre).toContain("correction");
    expect(h.ordre).not.toContain("generateur");
    const e = h.state.entreeCorrection as {
      prev: Record<string, unknown>;
      consigne: string;
      contentType: string;
    };
    expect(e.prev["bodyHtml"]).toBe(ANCIEN.bodyHtml);
    expect(e.consigne.startsWith(marqueurDemande(new Date("2026-12-18T10:00:00.000Z")))).toBe(true);
    expect(e.contentType).toBe("blog_article");
  });

  it("première génération : generator.generate appelé, jamais la correction, aucune version", async () => {
    await expect(lancer()).rejects.toThrow("STOP-TEST");
    expect(h.ordre).toContain("generateur");
    expect(h.ordre).not.toContain("correction");
    const entree = h.state.entreeGenerateur as Record<string, unknown>;
    expect(entree["improvementFeedback"]).toBeUndefined();
    expect(entree["ancienTitre"]).toBeUndefined();
  });

  it("passe automatique (consigne du juge) : generator.generate avec la consigne, jamais la correction", async () => {
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: "Points à corriger : titre trop long." });
    await expect(lancer()).rejects.toThrow("STOP-TEST");
    expect(h.ordre).not.toContain("correction");
    const entree = h.state.entreeGenerateur as Record<string, unknown>;
    expect(entree["improvementFeedback"]).toBe("Points à corriger : titre trop long.");
    expect(entree["ancienTitre"]).toBe("Ancien titre");
    expect(entree["ancienMetaTitle"]).toBe("Ancien meta");
  });

  it("type non corrigeable : la réécriture actuelle part, arguments inchangés", async () => {
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: CONSIGNE });
    await expect(lancer("guide_pilier")).rejects.toThrow("STOP-TEST");
    expect(h.ordre).not.toContain("correction");
    expect((h.state.entreeGenerateur as Record<string, unknown>)["improvementFeedback"]).toBe(
      CONSIGNE,
    );
  });

  it("correction impossible : ancien texte intact, fiche rendue, needs_review, aucune erreur relancée", async () => {
    h.state.correction = "impossible";
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: CONSIGNE });
    await expect(lancer()).resolves.toBeUndefined();
    const maj = ecritures().find((d) => d["status"] === "needs_review");
    expect(maj).toBeDefined();
    expect(maj!["outputJsonRaw"]).toEqual(ANCIEN); // sans judgeIssues, sans rien d'autre
    expect(String(maj!["errorMessage"])).toContain("Aucun point");
    expect(ecritures().some((d) => d["status"] === "failed")).toBe(false);
  });

  it("voie équipe : l'erreur de correction traverse la première écriture, relecture sans relance", async () => {
    h.state.correction = "impossible";
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: CONSIGNE });
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "true";
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.ordre).toContain("correction");
    expect(h.ordre).not.toContain("generateur");
    const maj = ecritures().filter((d) => d["status"] === "needs_review");
    expect(maj.length).toBeGreaterThan(0);
    expect(maj.at(-1)!["outputJsonRaw"]).toEqual(ANCIEN);
  });

  it("item 9 : arrêt de l'équipe sans reprise — le texte et les versions précédentes restent", async () => {
    const versions = [
      { enregistreeLe: "2026-12-18T10:00:00.000Z", motif: "demande_modifications", sortie: ANCIEN },
    ];
    // Ni consigne du juge ni demande humaine : pas de « reprise », mais un article déjà écrit.
    await avecSortiePrecedente({ ...ANCIEN, versionsPrecedentes: versions });
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "true";
    vi.mocked(produireBrief).mockRejectedValueOnce(new Error("brief HS"));
    await expect(lancer()).rejects.toThrow("brief HS");
    const arret = ecritures().find(
      (d) =>
        typeof d["outputJsonRaw"] === "object" &&
        d["outputJsonRaw"] !== null &&
        "equipe" in (d["outputJsonRaw"] as object),
    );
    expect(arret).toBeDefined();
    const sortie = arret!["outputJsonRaw"] as Record<string, unknown>;
    expect(sortie["bodyHtml"]).toBe(ANCIEN.bodyHtml);
    expect(sortie["versionsPrecedentes"]).toEqual(versions);
  });

  it("type non corrigé : la réécriture garde le texte d'avant comme version précédente", async () => {
    h.state.generateur = "ok";
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "false";
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: CONSIGNE });
    await lancer("guide_pilier").catch(() => undefined);
    const persistee = ecritures().find(
      (d) =>
        typeof d["outputJsonRaw"] === "object" &&
        d["outputJsonRaw"] !== null &&
        "versionsPrecedentes" in (d["outputJsonRaw"] as object),
    );
    expect(persistee).toBeDefined();
    const versions = (
      persistee!["outputJsonRaw"] as { versionsPrecedentes: Array<Record<string, unknown>> }
    ).versionsPrecedentes;
    expect(versions).toHaveLength(1);
    expect(versions[0]!["motif"]).toBe("demande_modifications");
    expect((versions[0]!["sortie"] as Record<string, unknown>)["bodyHtml"]).toBe(ANCIEN.bodyHtml);
    expect((versions[0]!["sortie"] as Record<string, unknown>)["judgeIssues"]).toBeUndefined();
    expect(versions[0]!["qualityScore"]).toBe(82);
  });

  // Une seule phrase de 71 mots : la coupe déterministe est impossible, seule une réécriture l'abrège.
  const TROP_LONGUE = `${"mot ".repeat(70)}fin.`;

  it("réponse directe trop longue, texte généré : réécriture demandée (texte courant vidé)", async () => {
    h.state.generateur = "ok";
    h.state.reponseDirecte = TROP_LONGUE;
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "false";
    await lancer().catch(() => undefined);
    expect(vi.mocked(ensureDirectAnswer).mock.calls[0]?.[0].current).toBe("");
  });

  it("réponse directe trop longue, texte corrigé par un humain : jamais réécrite", async () => {
    h.state.correction = "ok";
    h.state.reponseDirecte = TROP_LONGUE;
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "false";
    await avecSortiePrecedente({ ...ANCIEN, judgeIssues: CONSIGNE });
    await lancer().catch(() => undefined);
    expect(h.ordre).toContain("correction");
    expect(vi.mocked(ensureDirectAnswer).mock.calls[0]?.[0].current).toBe(TROP_LONGUE);
  });
});
