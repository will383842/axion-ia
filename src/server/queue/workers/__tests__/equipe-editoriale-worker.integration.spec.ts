/**
 * PR 12 (corrections) — test d'intégration du worker de génération.
 *
 * On fait tourner le vrai `processJob` (capturé via le `Worker` BullMQ simulé) avec les modules
 * externes simulés (base, rôles, générateur). Équipe allumée : ordre des rôles, journal, arrêts
 * avant écriture (verrou relâché), angle du gardien transmis au rédacteur, garde de plafond du
 * routeur. Éteinte, ou carte des requêtes illisible : chemin d'avant (aucun rôle appelé).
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
    /** Vérification web : ce qu'elle a déjà inscrit au registre (hors rédaction). */
    coutVerification: 0,
    /** Coût que la prochaine vérification web simulée inscrit au registre. */
    coutProchaineVerification: 0,
    /** La vérification web simulée annule le job après avoir payé. */
    annuleApresVerification: false,
    /** Coût que chaque écriture du générateur inscrit au registre. */
    coutParEcriture: 0,
    /** Plafond Claude du jour atteint juste après la vérification finale. */
    plafondJourApresVerification: false,
    /** Le registre refuse l'appel : plafond du job atteint. */
    refusJob: false,
    /** L'article vient de la chaîne éditoriale. */
    chaine: false,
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
    return h.state.appelsCout >= h.state.depasseDepuis
      ? 3.5
      : h.state.cout + h.state.coutVerification;
  },
  coutHorsVerificationWebJobUsd: async () => h.state.cout,
}));
vi.mock("@/server/content-gen/fact-check/verification-web-elargie", async (orig) => ({
  ...(await orig<object>()),
  verifierSortie: vi.fn(async (sortie: { totalCostUsd: number }) => {
    h.ordre.push("verification-web");
    const cout = h.state.coutProchaineVerification;
    h.state.coutVerification += cout;
    if (h.state.annuleApresVerification) h.state.annule = true;
    return {
      ...sortie,
      totalCostUsd: sortie.totalCostUsd + cout,
      verificationWeb: {
        statut: "complete",
        verdicts: [{ affirmation: "a", statut: "verifiee", note: "", sources: [] }],
        sources: [],
      },
    };
  }),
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
        h.state.garde = await verifierPlafondJob("job-1").then(
          () => "ok",
          (e: Error) => `refus : ${e.message}`,
        );
        if (h.state.refusJob) {
          throw Object.assign(new Error("Plafond du job atteint"), {
            name: "BlogClaudeRefusError",
            code: "plafond_job",
          });
        }
        h.state.cout += h.state.coutParEcriture;
        if (h.state.generateur === "ok") return { ...h.articleTest };
        throw Object.assign(new Error("STOP-TEST"), { entree: input });
      }),
    }),
  };
});
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (k: string, def: unknown) => {
    // Première lecture du worker après la vérification finale.
    if (h.state.plafondJourApresVerification && k === "policies") {
      throw Object.assign(new Error("plafond du jour"), {
        name: "BlogClaudeRefusError",
        code: "plafond_jour",
      });
    }
    return def;
  },
}));
vi.mock("@/server/qualiopi/config/financing", () => ({ financementPublicCitable: () => false }));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
}));
const alerteBudget = vi.hoisted(() => vi.fn(async (_j: string, _c: unknown, _t: boolean) => {}));
vi.mock("@/server/content-gen/queue/budget-article-alerte", () => ({
  signalerBudgetArticle: alerteBudget,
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
vi.mock("@/server/content-gen/chaine/branchement/execution-io", async (orig) => {
  const reel = await orig<typeof import("@/server/content-gen/chaine/branchement/execution-io")>();
  return {
    ...reel,
    sujetDepuisCharge: (...a: Parameters<typeof reel.sujetDepuisCharge>) =>
      h.state.chaine ? { n: 1, id: "E01", secteurSlug: null } : reel.sujetDepuisCharge(...a),
    chaineTraiteCeJob: async () => h.state.chaine,
    produireParChaine: async () => ({ issue: "a_relire", sortie: { ...h.articleTest } }),
  };
});
vi.mock("@/server/content-gen/images/select-hero-image", () => ({
  selectHeroImage: vi.fn(async () => null),
}));
vi.mock("@/server/content-gen/shared/ensure-direct-answer", () => ({
  ensureDirectAnswer: vi.fn(async () => ({ repaired: false, directAnswer: "", costUsd: 0 })),
}));

import { addQualityLoopSpend } from "../content-quality-improver-worker";
import { startContentGenWorker } from "../content-gen-worker";
import { decisionFactCheckClaude } from "@/server/content-gen/fact-check/fact-check-claude";
import { verifierSortie } from "@/server/content-gen/fact-check/verification-web-elargie";
import { constituerDossierPreuves } from "@/server/content-gen/fact-check/verificateur-deux-phases";
import { selectHeroImage } from "@/server/content-gen/images/select-hero-image";
import { ensureDirectAnswer } from "@/server/content-gen/shared/ensure-direct-answer";
import { produireBrief } from "@/server/content-gen/equipe/strategie";
import { decider } from "@/server/content-gen/equipe/gardien";
import { chargerCarteRequetes } from "@/server/content-gen/strategie/carte-requetes-source";
import { enChefSortie } from "@/server/content-gen/equipe/circuit-article";
import { releaseKeywordLock } from "@/server/content-gen/lib/keyword-lock";
import { verifierPlafondJob } from "@/server/content-gen/providers/plafond-job";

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

type ErreurTest = Error & { entree?: { improvementFeedback?: string } };
/** Lance le job et rend l'erreur levée (le générateur simulé en lève toujours une). */
async function lancerEtCapter(): Promise<ErreurTest> {
  try {
    await lancer();
  } catch (e) {
    return e as ErreurTest;
  }
  throw new Error("le job aurait dû lever STOP-TEST");
}

beforeEach(() => {
  h.ordre.length = 0;
  h.state.cout = 0;
  h.state.depasseDepuis = Infinity;
  h.state.appelsCout = 0;
  h.state.generateur = "stop";
  h.state.echecCoutDepuis = Infinity;
  h.state.decisionChef = { type: "publier" };
  h.state.depensesBoucle = [];
  h.state.factCheck = false;
  h.state.plafondApresReecriture = false;
  h.state.consoleMarche = true;
  h.state.annule = false;
  h.state.annuleDansRole = null;
  h.state.coutVerification = 0;
  h.state.coutProchaineVerification = 0;
  h.state.annuleApresVerification = false;
  h.state.coutParEcriture = 0;
  h.state.plafondJourApresVerification = false;
  h.state.refusJob = false;
  h.state.chaine = false;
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

const miseAJours = () =>
  (
    h.prisma.contentGenJob.update.mock.calls as unknown as Array<
      [{ data: Record<string, unknown> }]
    >
  ).map((c) => c[0]);

describe("worker content-gen : équipe éditoriale allumée", () => {
  it("enchaîne stratège → gardien → rédaction ; la garde du routeur est posée pendant le job puis retirée", async () => {
    await expect(lancer()).rejects.toThrow("STOP-TEST");
    expect(h.ordre).toEqual(["strateg", "gardien", "generateur"]);
    expect(h.state.garde).toBe("ok");
    await expect(verifierPlafondJob("job-1")).resolves.toBeUndefined();
  });

  it("plafond atteint avant l'écriture : jamais d'appel au rédacteur, journal complet, verrou relâché", async () => {
    // Lectures du coût : stratège (1), phase A (2) → 0 $ ; « plan et rédaction » (3) → 3,5 $.
    h.state.depasseDepuis = 3;
    await lancer();
    expect(h.ordre).toEqual(["strateg", "gardien"]);
    // Budget de l'article : il attend une rallonge, il n'est jamais annulé.
    const maj = miseAJours().find((m) => m.data["status"] === "needs_review");
    expect(maj).toBeDefined();
    const journal = (
      maj!.data["outputJsonRaw"] as { equipe: { issue: string; entrees: Array<{ role: string }> } }
    ).equipe;
    expect(journal.issue).toBe("plafond");
    expect(journal.entrees.map((e) => e.role)).toEqual(["strateg", "gardien", "verificateur-a"]);
    expect(releaseKeywordLock).toHaveBeenCalledWith("ia pme", "job-1");
  });

  it("reprise de la boucle qualité arrêtée par le plafond avant l'écriture : relecture, article gardé, verrou gardé", async () => {
    const base = await h.prisma.contentGenJob.findUnique();
    h.prisma.contentGenJob.findUnique.mockResolvedValue({
      ...base,
      outputJsonRaw: { judgeIssues: "à étoffer", titre: "article existant" },
    });
    h.state.depasseDepuis = 4; // reprise : début (1), stratège (2), phase A (3) → 0 $ ; écriture (4) → 3,5 $
    await lancer();
    const maj = miseAJours().find((m) => m.data["status"] === "needs_review");
    expect(maj).toBeDefined();
    expect((maj!.data["outputJsonRaw"] as { titre?: string }).titre).toBe("article existant");
    expect(h.prisma.reviewQueue.create).toHaveBeenCalled();
    expect(releaseKeywordLock).not.toHaveBeenCalled();
    expect(h.ordre).not.toContain("generateur");
  });

  it("arrêt du gardien : aucune écriture, verrou relâché, job annulé avec le journal", async () => {
    vi.mocked(decider).mockImplementationOnce(async () => {
      h.ordre.push("gardien");
      return { decision: "ecarter", raison: "doublon" };
    });
    await lancer();
    expect(h.ordre).toEqual(["strateg", "gardien"]);
    const maj = miseAJours().find((m) => m.data["status"] === "cancelled");
    expect(String(maj!.data["errorMessage"])).toContain("doublon");
    expect(releaseKeywordLock).toHaveBeenCalledWith("ia pme", "job-1");
  });

  it("« réorienter » : l'angle proposé est transmis au rédacteur", async () => {
    vi.mocked(decider).mockImplementationOnce(async () => {
      h.ordre.push("gardien");
      return { decision: "reorienter", angle: "angle TPE du BTP", raison: "FAQ existante" };
    });
    const err = await lancerEtCapter();
    expect(err.entree?.improvementFeedback).toContain("angle TPE du BTP");
  });

  it("la garde du routeur refuse l'appel payant quand le plafond est atteint en cours d'écriture", async () => {
    // Lectures : stratège (1), phase A (2), écriture (3) → 0 $ ; garde du routeur (4) → 3,5 $.
    h.state.depasseDepuis = 4;
    await expect(lancer()).rejects.toThrow("STOP-TEST");
    expect(h.state.garde).toContain("refus : Plafond de 3.00 $ par job atteint");
    await expect(verifierPlafondJob("job-1")).resolves.toBeUndefined();
  });

  it("lecture de la carte des requêtes en échec : repli sur le chemin d'avant, pas de job planté", async () => {
    vi.mocked(chargerCarteRequetes).mockRejectedValueOnce(new Error("carte illisible"));
    const err = await lancerEtCapter();
    expect(err.message).toBe("STOP-TEST"); // on est arrivé jusqu'au générateur
    expect(produireBrief).not.toHaveBeenCalled();
    expect(decider).not.toHaveBeenCalled();
    expect(err.entree?.improvementFeedback).toBeUndefined();
  });
});

describe("worker content-gen : barrières enregistrées (AUD-L7b)", () => {
  it("garde le `detail` de la barrière, marqué comme venant de la génération", async () => {
    h.state.generateur = "ok";
    h.state.factCheck = true;
    const detail = { contredites: 1, non_verifiees: 0, constats: [] };
    vi.mocked(decisionFactCheckClaude).mockResolvedValueOnce({
      barriere: { code: "fact-check-claude", libelle: "1 contredite", detail },
      sources: [],
      coutUsd: 0,
      affirmations: 1,
      recherches: 0,
    });
    await lancer().catch(() => undefined);
    const barrieres = miseAJours().flatMap(
      (m) =>
        (m.data["outputJsonRaw"] as { barrieresRelecture?: Array<{ code: string }> } | undefined)
          ?.barrieresRelecture ?? [],
    );
    expect(barrieres).toContainEqual({
      code: "fact-check-claude",
      libelle: "1 contredite",
      detail,
      origine: "generation",
    });
  });
});

describe("worker content-gen : annulation en pleine équipe (garde réelle)", () => {
  beforeEach(() => {
    h.state.generateur = "ok";
    h.prisma.reviewQueue.create.mockClear();
  });

  it("annulation pendant le mailleur : ni conformité ni rédacteur en chef (aucun appel payant ne suit)", async () => {
    h.state.annuleDansRole = "mailleur";
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.ordre).toContain("mailleur");
    expect(h.ordre).not.toContain("conformite");
    expect(h.ordre).not.toContain("redacteur-en-chef");
    // Annulé : ni `failed`, ni fiche de relecture, ni statut de fin écrit.
    expect(miseAJours().map((m) => m.data["status"])).not.toContain("failed");
    expect(h.prisma.reviewQueue.create).not.toHaveBeenCalled();
  });

  it("annulation pendant la conformité : le rédacteur en chef (modèle payant) n'est pas appelé", async () => {
    h.state.annuleDansRole = "conformite";
    await expect(lancer()).resolves.toBeUndefined();
    expect(h.ordre).toContain("conformite");
    expect(h.ordre).not.toContain("redacteur-en-chef");
    expect(miseAJours().map((m) => m.data["status"])).not.toContain("failed");
  });

  it("non-régression : sans annulation, le circuit va jusqu'au rédacteur en chef", async () => {
    await lancer().catch(() => undefined);
    expect(h.ordre).toContain("redacteur-en-chef");
  });
});

const jobEnReprise = async (equipe?: Record<string, unknown>) => {
  const base = await h.prisma.contentGenJob.findUnique();
  h.prisma.contentGenJob.findUnique.mockResolvedValue({
    ...base,
    outputJsonRaw: { judgeIssues: "à étoffer", titre: "article existant", equipe },
  });
};
const sortiePersistee = (statut: string) => {
  const maj = miseAJours().find((m) => m.data["status"] === statut);
  expect(maj).toBeDefined();
  return maj!.data;
};

describe("worker content-gen : restes de la relecture (3e passe)", () => {
  it("1. l'angle du gardien persisté est réutilisé à la reprise de la boucle qualité", async () => {
    await jobEnReprise({
      brief: { motCle: "ia pme", entites: [], questions: [] },
      angle: "angle TPE",
    });
    const err = await lancerEtCapter();
    expect(err.entree?.improvementFeedback).toContain("angle TPE");
    expect(decider).not.toHaveBeenCalled(); // le gardien n'est pas rejoué
  });

  it("1. l'angle (et le brief) survivent à un arrêt de reprise : journal conservé pour la reprise suivante", async () => {
    await jobEnReprise({
      brief: { motCle: "ia pme", entites: [], questions: [] },
      angle: "angle TPE",
    });
    h.state.depasseDepuis = 4;
    await lancer();
    const equipe = (
      sortiePersistee("needs_review")["outputJsonRaw"] as {
        equipe: { angle?: string; brief?: unknown; issue: string };
      }
    ).equipe;
    expect(equipe.issue).toBe("plafond");
    expect(equipe.angle).toBe("angle TPE");
    expect(equipe.brief).toBeDefined();
  });

  it("4. un arrêt anticipé en reprise compte la dépense de la boucle qualité", async () => {
    await jobEnReprise();
    h.state.depasseDepuis = 4;
    await lancer();
    expect(addQualityLoopSpend).toHaveBeenCalledTimes(1);
    expect(h.state.depensesBoucle[0]).toBeGreaterThan(0); // brief du stratège compté, au moins
  });

  it("4. hors reprise, un arrêt anticipé ne touche pas au compteur de la boucle qualité", async () => {
    h.state.depasseDepuis = 3;
    await lancer();
    expect(addQualityLoopSpend).not.toHaveBeenCalled();
  });

  it("6. erreur transitoire du stratège : relancée telle quelle (BullMQ réessaie), rien d'écrit, journal gardé", async () => {
    vi.mocked(produireBrief).mockRejectedValueOnce(new Error("réseau coupé"));
    const err = await lancerEtCapter();
    expect(err.name).toBe("ErreurEquipeTransitoire");
    expect(err.message).toContain("réseau coupé");
    expect(h.ordre).toEqual([]); // ni gardien ni rédaction
    expect(miseAJours().some((m) => m.data["status"] === "cancelled")).toBe(false);
    const equipe = (
      miseAJours().find((m) => m.data["outputJsonRaw"])!.data["outputJsonRaw"] as {
        equipe: { entrees: Array<{ role: string; decision: string }> };
      }
    ).equipe;
    expect(equipe.entrees[0]).toMatchObject({ role: "strateg", decision: "erreur" });
  });

  it("6. erreur transitoire du gardien : relancée, aucune écriture", async () => {
    vi.mocked(decider).mockRejectedValueOnce(new Error("délai dépassé"));
    const err = await lancerEtCapter();
    expect(err.name).toBe("ErreurEquipeTransitoire");
    expect(h.ordre).not.toContain("generateur");
  });

  it("7. lecture du registre en échec dans la garde du routeur : journal d'équipe rempli avant l'échec", async () => {
    // Lectures : stratège (1), phase A (2), écriture (3) ; garde du routeur (4) → échec.
    h.state.echecCoutDepuis = 4;
    await expect(lancer()).rejects.toThrow("STOP-TEST");
    expect(h.state.garde).toContain("refus : registre muet");
    const avecJournal = miseAJours().find((m) => m.data["outputJsonRaw"]);
    expect(avecJournal).toBeDefined();
    const equipe = (
      avecJournal!.data["outputJsonRaw"] as {
        equipe: { entrees: Array<{ role: string }> };
      }
    ).equipe;
    expect(equipe.entrees.map((e) => e.role)).toEqual([
      "strateg",
      "gardien",
      "verificateur-a",
      "plan-redaction",
    ]);
    // L'échec du job vient APRÈS l'écriture du journal.
    const ordreMaj = miseAJours().map((m) =>
      m.data["outputJsonRaw"] ? "journal" : m.data["status"],
    );
    expect(ordreMaj.indexOf("journal")).toBeLessThan(ordreMaj.lastIndexOf("failed"));
  });
});

describe("worker content-gen : fiche needs_edits rendue à la relecture (reprise demandée par un humain)", () => {
  const rendue = {
    where: { jobId: "job-1", status: "needs_edits" },
    data: { status: "pending", reviewedBy: null, reviewedAt: null },
  };
  beforeEach(() => {
    h.prisma.reviewQueue.updateMany.mockReset().mockResolvedValue({ count: 1 });
    h.prisma.reviewQueue.create.mockClear();
  });

  it("arrêt de l'équipe avant écriture (plafond) : la fiche repasse en pending, pas de création", async () => {
    await jobEnReprise();
    h.state.depasseDepuis = 2; // reprise : début (1), plafond avant le stratège (2) → arrêt « plafond »
    await lancer();
    expect(sortiePersistee("needs_review")).toBeDefined();
    expect(h.ordre).toEqual([]);
    expect(h.prisma.reviewQueue.updateMany).toHaveBeenCalledWith(rendue);
    expect(h.prisma.reviewQueue.create).not.toHaveBeenCalled();
  });

  it("plafond de l'équipe à la première écriture : la fiche repasse en pending, pas de création", async () => {
    await jobEnReprise();
    h.state.depasseDepuis = 4; // écriture (4) : arrêt de `premiereEcriture`, après le stratège
    await lancer();
    expect(h.ordre).not.toContain("generateur");
    expect(sortiePersistee("needs_review")).toBeDefined();
    expect(h.prisma.reviewQueue.updateMany).toHaveBeenCalledWith(rendue);
    expect(h.prisma.reviewQueue.create).not.toHaveBeenCalled();
  });

  it("plafond du job (BudgetJobEpuiseError, équipe éteinte) : la fiche repasse en pending", async () => {
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "false";
    await jobEnReprise();
    h.state.cout = 1000;
    await lancer();
    expect(sortiePersistee("needs_review")).toBeDefined();
    expect(h.prisma.reviewQueue.updateMany).toHaveBeenCalledWith(rendue);
    expect(h.prisma.reviewQueue.create).not.toHaveBeenCalled();
  });

  it("échec définitif (failed) d'une régénération : la fiche n'est pas laissée en needs_edits", async () => {
    await jobEnReprise();
    await lancerEtCapter();
    expect(sortiePersistee("failed")).toBeDefined();
    expect(h.prisma.reviewQueue.updateMany).toHaveBeenCalledWith(rendue);
  });
});

describe("worker content-gen : circuit complet (équipe allumée)", () => {
  beforeEach(() => {
    h.state.generateur = "ok";
  });

  it("PR 17 : arrêt console (variable allumée) = aucun rôle de l'équipe lancé", async () => {
    h.state.consoleMarche = false;
    await lancer();
    expect(h.ordre).not.toContain("strateg");
    expect(h.ordre).not.toContain("gardien");
  });

  it("publication : tous les rôles dans l'ordre, journal et brief persistés, barrière absente", async () => {
    await lancer();
    expect(h.ordre).toEqual([
      "strateg",
      "gardien",
      "generateur",
      "mailleur",
      "editeur-seo",
      "conformite",
      "redacteur-en-chef",
    ]);
    const sortie = miseAJours().find((m) => m.data["outputJsonRaw"] && m.data["qualityScore"]);
    expect(sortie).toBeDefined();
    const brut = sortie!.data["outputJsonRaw"] as {
      equipe: { issue: string; entrees: Array<{ role: string }>; brief?: unknown };
    };
    expect(brut.equipe.issue).toBe("publier");
    expect(brut.equipe.brief).toBeDefined();
    expect(brut.equipe.entrees.map((e) => e.role)).toEqual([
      "strateg",
      "gardien",
      "verificateur-a",
      "plan-redaction",
      "verificateur-b",
      "mailleur",
      "editeur-seo",
      "conformite",
      "redacteur-en-chef",
    ]);
    expect(JSON.stringify(brut)).not.toContain("equipe-editoriale");
  });

  it("abandon du rédacteur en chef après écriture : barrière en relecture, journal persisté, verrou GARDÉ", async () => {
    h.state.decisionChef = { type: "arret", blockCauses: ["hors sujet"] };
    await lancer();
    const sortie = miseAJours().find((m) => m.data["outputJsonRaw"] && m.data["qualityScore"]);
    expect(sortie).toBeDefined();
    expect(sortie!.data["status"]).toBe("needs_review");
    const texte = JSON.stringify(sortie!.data["outputJsonRaw"]);
    expect(texte).toContain("equipe-editoriale");
    expect(texte).toContain("hors sujet");
    expect((sortie!.data["outputJsonRaw"] as { equipe: { issue: string } }).equipe.issue).toBe(
      "ecarte",
    );
    expect(releaseKeywordLock).not.toHaveBeenCalled();
  });

  it("renvoi puis plafond avant la phase B : pas de marqueur « fact-check abouti » sur le texte réécrit", async () => {
    h.state.factCheck = true;
    h.state.decisionChef = {
      type: "renvoi",
      renvois: [{ role: "redacteur", suite: [], criteres: ["Q1"], passages: ["p"] }],
    };
    // Après la réécriture, le plafond tombe avant la phase B du tour suivant.
    h.state.plafondApresReecriture = true;
    await lancer();
    expect(h.ordre.filter((r) => r === "generateur")).toHaveLength(2); // réécriture faite
    const sortie = miseAJours().find((m) => m.data["outputJsonRaw"] && m.data["qualityScore"]);
    expect(sortie).toBeDefined();
    const brut = sortie!.data["outputJsonRaw"] as Record<string, unknown>;
    expect(brut["factCheckClaudePasse"]).toBeUndefined();
    expect(brut["sourcesFactCheck"]).toBeUndefined();
    expect((brut["equipe"] as { issue: string }).issue).toBe("plafond");
  });

  it("5. costUsd = max(somme déclarée, registre de l'exécution), jamais les deux additionnés", async () => {
    h.state.cout = 1.2; // registre : 1,2 $ ; somme déclarée : 0,02 + 0,5 + 0,1
    await lancer();
    const sortie = miseAJours().find((m) => m.data["outputJsonRaw"] && m.data["qualityScore"]);
    expect(sortie!.data["costUsd"]).toBe(1.2);
  });

  it("5. reprise : le registre des passes précédentes n'est pas recompté dans costUsd", async () => {
    await jobEnReprise({ brief: { motCle: "ia pme", entites: [], questions: [] } });
    h.state.cout = 2.0; // registre déjà à 2 $ au début de l'exécution (passes d'avant)
    await lancer();
    const sortie = miseAJours().find((m) => m.data["outputJsonRaw"] && m.data["qualityScore"]);
    expect(sortie!.data["costUsd"] as number).toBeLessThan(1);
  });
});

describe("worker content-gen : équipe éteinte = chemin d'avant", () => {
  it("n'appelle ni la carte, ni le stratège, ni le gardien ; le générateur est appelé sans consigne", async () => {
    delete process.env["CONTENT_EQUIPE_EDITORIALE"];
    const err = await lancerEtCapter();
    expect(err.message).toBe("STOP-TEST");
    expect(h.ordre).toEqual(["generateur"]);
    expect(h.state.garde).toBe("ok"); // aucune garde posée : l'appel n'est jamais refusé
    expect(chargerCarteRequetes).not.toHaveBeenCalled();
    expect(produireBrief).not.toHaveBeenCalled();
    expect(decider).not.toHaveBeenCalled();
    expect(err.entree?.improvementFeedback).toBeUndefined();
    expect(releaseKeywordLock).not.toHaveBeenCalled();
  });
});

describe("worker content-gen : équipe et vérification web (AUD-L5b-6)", () => {
  beforeEach(() => {
    process.env["CONTENT_GEN_CLAUDE_TYPES"] = "tous";
    process.env["CONTENU_VERIFICATION_WEB_ELARGIE"] = "true";
    h.state.generateur = "ok";
  });
  const sortieFinale = () =>
    miseAJours().find((m) => m.data["outputJsonRaw"] && m.data["qualityScore"])!.data;

  it("le plafond de l'équipe lit le cumul hors vérification : 2,40 $ + 0,90 $ ne l'arrêtent pas", async () => {
    h.state.cout = 2.4;
    h.state.coutVerification = 0.9;
    await lancer("guide_pilier");
    expect(h.ordre).toContain("generateur");
    expect(h.ordre).toContain("redacteur-en-chef");
  });

  it("`costUsd` final : le registre total, vérification comprise", async () => {
    h.state.cout = 2;
    h.state.coutProchaineVerification = 0.9;
    await lancer("guide_pilier");
    expect(h.ordre).toContain("verification-web");
    expect(sortieFinale()["costUsd"]).toBeCloseTo(2.9);
  });

  it("reprise arrêtée après paiement : la vérification compte dans le mois de la boucle qualité", async () => {
    await jobEnReprise();
    h.state.coutParEcriture = 0.5;
    h.state.coutProchaineVerification = 0.9;
    h.state.annuleApresVerification = true;
    await lancer("guide_pilier");
    expect(h.ordre).toContain("verification-web");
    expect(h.ordre).not.toContain("redacteur-en-chef");
    expect(h.state.depensesBoucle).toHaveLength(1);
    expect(h.state.depensesBoucle[0]).toBeCloseTo(1.4);
  });

  it("renvoi : le texte régénéré garde la note payée, signalée « réécrit », sans second appel", async () => {
    vi.mocked(enChefSortie).mockImplementationOnce(async () => {
      h.ordre.push("redacteur-en-chef");
      return {
        decision: {
          type: "renvoi",
          renvois: [{ role: "redacteur", suite: [], criteres: ["Q1"], passages: ["p"] }],
        },
        coutJugeUsd: 0.1,
      } as never;
    });
    await lancer("guide_pilier");
    expect(h.ordre.filter((r) => r === "generateur")).toHaveLength(2);
    expect(h.ordre.filter((r) => r === "verification-web")).toHaveLength(1);
    expect(sortieFinale()["outputJsonRaw"]).toMatchObject({
      verificationWeb: { statut: "complete", texteReecrit: true },
    });
  });

  it("renvoi : une vérification impossible reste dite sur le texte régénéré", async () => {
    vi.mocked(verifierSortie).mockImplementationOnce(async (sortie) => {
      h.ordre.push("verification-web");
      return {
        ...sortie,
        verificationWeb: {
          statut: "impossible",
          raison: "Plafond du jour",
          verdicts: [],
          sources: [],
        },
      };
    });
    vi.mocked(enChefSortie).mockImplementationOnce(async () => {
      h.ordre.push("redacteur-en-chef");
      return {
        decision: {
          type: "renvoi",
          renvois: [{ role: "redacteur", suite: [], criteres: ["Q1"], passages: ["p"] }],
        },
        coutJugeUsd: 0.1,
      } as never;
    });
    await lancer("guide_pilier");
    expect(h.ordre.filter((r) => r === "generateur")).toHaveLength(2);
    expect(sortieFinale()["outputJsonRaw"]).toMatchObject({
      verificationWeb: { statut: "impossible", raison: "Plafond du jour", texteReecrit: true },
    });
  });
});

describe("worker content-gen : vérification finale payée, puis job relancé", () => {
  const CLE = "verificationFinalePayee";
  const DOSSIER = { preuves: [], refusees: 0, recherches: 4, coutUsd: 0.3, sources: [] };
  const MEMOIRE = {
    version: 1 as const,
    dossier: DOSSIER,
    lots: [
      {
        empreinte: "e1",
        verifieLe: new Date().toISOString(),
        resultat: {
          phrases: [
            {
              phrase: "p",
              statut: "confirmee" as const,
              url: "https://a.fr",
              via: "lecture" as const,
              note: "",
            },
          ],
          aRetirer: [],
          recherches: 1,
          lectures: 1,
          coutUsd: 0.44,
          sources: [],
        },
      },
    ],
  };
  type Options = Parameters<typeof decisionFactCheckClaude>[2];
  let options: Options[] = [];
  /** Vérification simulée : range son résultat s'il n'est pas déjà là, comme la vraie. */
  const verifier = (apres?: () => void) =>
    vi.mocked(decisionFactCheckClaude).mockImplementation(async (_a, _v, o) => {
      options.push(o);
      if (o?.memoire && !o.memoire.lire()) await o.memoire.enregistrer(MEMOIRE);
      apres?.();
      return {
        barriere: null,
        sources: [],
        coutUsd: 0.44,
        affirmations: 1,
        recherches: 1,
      };
    });
  const brouillons = () =>
    miseAJours()
      .map((m) => m.data["outputJsonRaw"] as Record<string, unknown> | undefined)
      .filter((o): o is Record<string, unknown> => o?.["generationTerminee"] === true);
  const relancerAvec = async (outputJsonRaw: unknown) => {
    const base = await h.prisma.contentGenJob.findUnique();
    h.prisma.contentGenJob.findUnique.mockResolvedValue({
      ...base,
      outputJsonRaw: JSON.parse(JSON.stringify(outputJsonRaw)),
    });
    h.prisma.contentGenJob.update.mockClear();
    vi.mocked(constituerDossierPreuves).mockClear();
    vi.mocked(ensureDirectAnswer).mockClear();
    h.ordre.length = 0;
    options = [];
  };

  beforeEach(() => {
    options = [];
    h.state.generateur = "ok";
    h.state.factCheck = true;
    process.env["CONTENU_PLAFOND_VERIFICATION_V1"] = "true";
    vi.mocked(constituerDossierPreuves).mockReset().mockResolvedValue(DOSSIER);
    verifier();
  });
  afterEach(() => {
    vi.mocked(decisionFactCheckClaude)
      .mockReset()
      .mockResolvedValue({
        barriere: null,
        sources: [{ url: "https://exemple.test", title: "src" }],
        coutUsd: 0.05,
        affirmations: 1,
        recherches: 1,
      });
    vi.mocked(constituerDossierPreuves)
      .mockReset()
      .mockResolvedValue(null as never);
  });

  for (const equipe of [true, false]) {
    it(`${equipe ? "avec" : "sans"} équipe : rangée avec le brouillon, reprise à la relance, absente de l'article`, async () => {
      if (!equipe) h.state.consoleMarche = false;
      await lancer();
      const brouillon = brouillons().find((b) => b[CLE]);
      expect(brouillon).toMatchObject({ title: "Titre de test", [CLE]: MEMOIRE });
      const finale = miseAJours().find((m) => m.data["qualityScore"])!.data["outputJsonRaw"];
      expect(finale).not.toHaveProperty(CLE);

      // Arrêt avant l'écriture finale : la file relance le job sur ce brouillon.
      await relancerAvec(brouillon);
      await lancer();
      expect(h.ordre).not.toContain("generateur");
      expect(constituerDossierPreuves).not.toHaveBeenCalled();
      expect(ensureDirectAnswer).not.toHaveBeenCalled(); // texte vérifié non retouché
      expect(options).toHaveLength(1);
      expect(options[0]?.dossier).toEqual(DOSSIER);
      expect(options[0]?.memoire?.lire()).toEqual(MEMOIRE);
      const finale2 = miseAJours().find((m) => m.data["qualityScore"])!.data["outputJsonRaw"];
      expect(finale2).toHaveProperty("bodyHtml");
      expect(finale2).not.toHaveProperty(CLE);
    });
  }

  it("réglage éteint : ni mémoire ni brouillon en plus, dossier et retouches refaits", async () => {
    delete process.env["CONTENU_PLAFOND_VERIFICATION_V1"];
    await lancer();
    expect(options[0]).toEqual({ dossier: DOSSIER });
    expect(brouillons()).toHaveLength(1);
    await relancerAvec({ ...brouillons()[0], [CLE]: MEMOIRE });
    await lancer();
    expect(options[0]).toEqual({ dossier: DOSSIER });
    expect(constituerDossierPreuves).toHaveBeenCalledTimes(1);
    expect(ensureDirectAnswer).toHaveBeenCalled();
    const finale = miseAJours().find((m) => m.data["qualityScore"])!.data["outputJsonRaw"];
    expect(finale).not.toHaveProperty(CLE);
  });

  it("réécriture demandée (texte neuf) : aucune mémoire lue ni écrite", async () => {
    await relancerAvec({
      judgeIssues: "à étoffer",
      title: "T",
      bodyHtml: "<p>x</p>",
      [CLE]: MEMOIRE,
    });
    await lancer();
    expect(options[0]?.memoire).toBeUndefined();
    expect(brouillons().filter((b) => b[CLE])).toEqual([]);
  });

  /** Écritures de brouillon portant la vérification payée, avec leur condition. */
  const rangements = () =>
    (
      h.prisma.contentGenJob.update.mock.calls as unknown as Array<
        [{ where: { startedAt?: unknown }; data: { outputJsonRaw?: Record<string, unknown> } }]
      >
    )
      .map((c) => c[0])
      .filter((e) => e.data.outputJsonRaw?.[CLE]);

  it("rangement refusé à une exécution remplacée : l'écriture porte le jeton d'exécution", async () => {
    await lancer();
    const [premier] = rangements();
    expect(premier!.where.startedAt).toBeInstanceOf(Date);
  });

  it("rangement avec la photo déjà choisie", async () => {
    vi.mocked(selectHeroImage).mockResolvedValueOnce({
      url: "https://images.exemple.test/a.jpg",
      alt: "Une équipe au travail dans un atelier",
      source: "image_bank",
      assetId: "asset-1",
      photographerName: null,
      photographerUrl: null,
    } as never);
    await lancer();
    expect(rangements()[0]!.data.outputJsonRaw).toMatchObject({
      heroImageFilePath: "https://images.exemple.test/a.jpg",
    });
  });

  it("plafond du jour juste après : le brouillon reporté garde la vérification ET le texte vérifié", async () => {
    vi.mocked(ensureDirectAnswer).mockResolvedValueOnce({
      repaired: true,
      directAnswer: "Réponse directe retouchée avant la vérification.",
      costUsd: 0,
    } as never);
    h.state.plafondJourApresVerification = true;
    await lancer().catch(() => undefined);
    expect(options).toHaveLength(1);
    // Brouillon généré, rangement de la vérification, puis report.
    expect(brouillons()).toHaveLength(3);
    const reporte = brouillons().at(-1)!;
    expect(reporte).toHaveProperty(CLE, MEMOIRE);
    expect(reporte["directAnswer"]).toBe("Réponse directe retouchée avant la vérification.");
  });

  it("vérification web faite à la relance : son brouillon garde la vérification payée", async () => {
    await lancer("guide_pilier");
    await relancerAvec(brouillons().find((b) => b[CLE]));
    process.env["CONTENU_VERIFICATION_WEB_ELARGIE"] = "true";
    process.env["CONTENT_GEN_CLAUDE_TYPES"] = "tous";
    await lancer("guide_pilier");
    expect(h.ordre).toContain("verification-web");
    const avecNote = brouillons().filter((b) => b["verificationWeb"]);
    expect(avecNote.length).toBeGreaterThan(0);
    for (const b of avecNote) expect(b).toHaveProperty(CLE, MEMOIRE);
  });

  it("article de la chaîne éditoriale : ni mémoire ni brouillon rangé", async () => {
    h.state.chaine = true;
    await lancer();
    expect(options).toHaveLength(1);
    expect(options[0]?.memoire).toBeUndefined();
    expect(rangements()).toEqual([]);
  });

  for (const depasseDepuis of [1, 2]) {
    it(`relance arrêtée pour de bon (plafond, lecture ${depasseDepuis}) : clé retirée, le reste intact`, async () => {
      await lancer();
      const brouillon = brouillons().find((b) => b[CLE])!;
      await relancerAvec(brouillon);
      h.state.appelsCout = 0;
      h.state.depasseDepuis = depasseDepuis;
      await lancer();
      const arret = miseAJours().find((m) => m.data["status"] === "needs_review");
      expect(arret).toBeDefined();
      const { [CLE]: _m, ...reste } = JSON.parse(JSON.stringify(brouillon));
      void _m;
      const { equipe, ...ecrit } = arret!.data["outputJsonRaw"] as Record<string, unknown>;
      expect(equipe).toBeDefined();
      expect(ecrit).toEqual(reste);
    });
  }

  it("réécriture arrêtée avant la première écriture : clé retirée, l'article gardé", async () => {
    const article = { judgeIssues: "à étoffer", title: "T", bodyHtml: "<p>x</p>" };
    await relancerAvec({ ...article, [CLE]: MEMOIRE });
    h.state.appelsCout = 0;
    h.state.depasseDepuis = 5; // après la phase A, juste avant l'écriture
    await lancer();
    expect(h.ordre).not.toContain("generateur");
    expect(constituerDossierPreuves).toHaveBeenCalledTimes(1);
    const sortie = miseAJours().find((m) => m.data["status"] === "needs_review")!;
    expect(sortie.data["outputJsonRaw"]).toMatchObject(article);
    expect(sortie.data["outputJsonRaw"]).not.toHaveProperty(CLE);
  });

  it("erreur que la file relancera : la vérification payée reste dans le job", async () => {
    await lancer();
    await relancerAvec(brouillons().find((b) => b[CLE]));
    vi.mocked(produireBrief).mockRejectedValueOnce(new Error("réseau coupé"));
    await lancer().catch(() => undefined);
    const ecrit = miseAJours().find((m) => m.data["outputJsonRaw"])!;
    expect(ecrit.data["outputJsonRaw"]).toHaveProperty(CLE, MEMOIRE);
  });
});

describe("worker content-gen : budget de l'article atteint, jamais d'annulation", () => {
  const statuts = () => miseAJours().map((m) => m.data["status"]);
  const attente = () => miseAJours().find((m) => m.data["status"] === "needs_review")!;
  beforeEach(() => {
    alerteBudget.mockClear();
    h.prisma.reviewQueue.create.mockClear();
  });

  it.each([
    ["équipe éteinte", "false"],
    ["équipe allumée", "true"],
  ])("sans texte (%s) : en attente avec motif, aucune fiche, une alerte", async (_n, equipe) => {
    process.env["CONTENT_EQUIPE_EDITORIALE"] = equipe;
    h.state.cout = 1000;
    await lancer();
    expect(statuts()).not.toContain("cancelled");
    expect(String(attente().data["errorMessage"])).toContain("Budget de l'article atteint");
    expect(h.ordre).not.toContain("generateur");
    expect(h.prisma.reviewQueue.create).not.toHaveBeenCalled();
    expect(alerteBudget).toHaveBeenCalledTimes(1);
    expect(alerteBudget.mock.calls[0]![2]).toBe(false);
  });

  it("avec texte (équipe éteinte) : relecture avec fiche, alerte « avec texte »", async () => {
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "false";
    await jobEnReprise();
    h.prisma.reviewQueue.updateMany.mockReset().mockResolvedValue({ count: 0 });
    h.state.cout = 1000;
    await lancer();
    expect(statuts()).not.toContain("cancelled");
    expect(h.prisma.reviewQueue.create).toHaveBeenCalledTimes(1);
    expect(alerteBudget.mock.calls[0]![2]).toBe(true);
  });

  it("refus « plafond_job » en pleine écriture : en attente, jamais failed", async () => {
    process.env["CONTENT_EQUIPE_EDITORIALE"] = "false";
    h.state.refusJob = true;
    await lancer();
    expect(statuts()).not.toContain("failed");
    expect(statuts()).not.toContain("cancelled");
    expect(String(attente().data["errorMessage"])).toContain("Budget de l'article atteint");
  });
});
