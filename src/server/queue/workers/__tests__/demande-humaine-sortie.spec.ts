/**
 * Demande de modifications d'un relecteur : la sortie du générateur reste en relecture même quand
 * la fiche n'est plus `needs_edits`.
 *
 * Cas visé : essai 1 en échec passager → le `catch` remet la fiche en `pending` → BullMQ réessaie.
 * À l'essai 2 la fiche ne dit plus rien ; seule la consigne brute (`judgeIssues`, marqueur daté)
 * porte encore la demande. Le vrai `processJob` tourne sur une fausse base à état.
 * Aucune donnée réelle : identifiants et mots-clés de test.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { texteDemande } from "@/server/content-gen/quality/demande-humaine";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown> & { status: string; startedAt: Date | null };
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    ligne: null as Ligne | null,
    fiche: null as null | {
      id: string;
      status: string;
      reviewedBy?: string | null;
      reviewedAt?: Date | null;
    },
    note: 50,
    appelsGenerateur: 0,
    echecs: 0,
    planAutorise: false,
    relectureRemise: false,
    surGeneration: null as null | (() => Promise<void>),
    fileBoucle: vi.fn(),
    publication: vi.fn(),
  };
  const memeDate = (a: unknown, b: unknown) =>
    (a instanceof Date ? a.getTime() : (a ?? null)) ===
    (b instanceof Date ? b.getTime() : (b ?? null));
  const correspond = (where: Record<string, unknown>) => {
    const l = etat.ligne;
    if (!l || where["id"] !== "job-1") return false;
    if ("startedAt" in where && !memeDate(l.startedAt, where["startedAt"])) return false;
    const st = where["status"];
    if (typeof st === "string" && l.status !== st) return false;
    if (st && typeof st === "object") {
      const o = st as { not?: string; in?: string[] };
      if (o.not !== undefined && l.status === o.not) return false;
      if (o.in && !o.in.includes(l.status)) return false;
    }
    return true;
  };
  const appliquer = (data: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && !(v instanceof Date) && "increment" in (v as object))
        continue;
      (etat.ligne as Record<string, unknown>)[k] = v;
    }
  };
  const prisma = {
    contentGenJob: {
      findUnique: vi.fn(async () => (etat.ligne ? { ...etat.ligne } : null)),
      update: vi.fn(async (a: { data: Record<string, unknown> }) => {
        appliquer(a.data);
        return {};
      }),
      updateMany: vi.fn(
        async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
          const ok = correspond(a.where);
          if (ok) appliquer(a.data);
          return { count: ok ? 1 : 0 };
        },
      ),
    },
    reviewQueue: {
      // Contrainte d'unicité sur `jobId` : une seule fiche par job.
      create: vi.fn(async (a: { data: { status?: string } }) => {
        if (etat.fiche) throw Object.assign(new Error("unique"), { code: "P2002" });
        etat.fiche = { id: "rq-1", status: a.data.status ?? "pending" };
        return {};
      }),
      upsert: vi.fn(async () => ({ id: "rq-1" })),
      updateMany: vi.fn(
        async (a: {
          where: { status?: string | { in: string[] }; reviewedAt?: { lt: Date } };
          data: { status?: string; reviewedBy?: null; reviewedAt?: null };
        }) => {
          const f = etat.fiche;
          const st = a.where.status;
          const statutOk =
            typeof st === "string" ? f?.status === st : !!f && !!st?.in.includes(f.status);
          const lt = a.where.reviewedAt?.lt;
          const dateOk = !lt || (!!f?.reviewedAt && f.reviewedAt.getTime() < lt.getTime());
          if (f && statutOk && dateOk && a.data.status) {
            f.status = a.data.status;
            if ("reviewedBy" in f) f.reviewedBy = null;
            if ("reviewedAt" in f) f.reviewedAt = null;
            return { count: 1 };
          }
          return { count: 0 };
        },
      ),
      findUnique: vi.fn(async () => (etat.fiche ? { ...etat.fiche } : null)),
      count: vi.fn(async () => 0),
    },
    coverageCampaign: { findUnique: vi.fn(async () => null) },
    $queryRaw: vi.fn(async () => [{ total: 0 }]),
  };
  const defauts = new Proxy(prisma as Record<string, unknown>, {
    get(cible, nom: string) {
      if (nom in cible) return cible[nom];
      return new Proxy(
        {},
        {
          get: (_t, m: string) => async () =>
            m === "count" ? 0 : m.startsWith("findMany") ? [] : null,
        },
      );
    },
  });
  const article = {
    title: "Titre de test",
    metaTitle: "Méta titre",
    metaDescription: "Méta description",
    slug: "titre-de-test",
    directAnswer: "Réponse directe. ".repeat(12),
    // C28 : plus aucune source n'est ajoutée à la place du modèle ; l'article porte ses propres
    // liens externes lus, sinon la garde d'intent le retient.
    bodyHtml:
      '<h2>Un</h2><p>Corps de test.</p><ul><li><a href="https://www.cnil.fr/fr/ia">CNIL</a></li><li><a href="https://www.legifrance.gouv.fr/">Légifrance</a></li><li><a href="https://www.economie.gouv.fr/">Économie</a></li><li><a href="https://www.service-public.fr/">Service-public</a></li></ul>',
    bodyText: "Corps de test.",
    faq: [],
    tags: [],
    indexationTier: "tier_2",
    seoScore: 90,
    readabilityScore: 90,
    wordCount: 900,
    readingTimeMinutes: 4,
    totalTokens: 100,
    totalCostUsd: 0.5,
    citations: [],
  };
  return { etat, prisma: defauts as unknown as typeof prisma, article };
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
    constructor(_n: string, proc: (job: unknown) => Promise<unknown>) {
      h.etat.processeur = proc;
    }
    on() {
      return this;
    }
    close() {
      return Promise.resolve();
    }
  }
  class Queue {
    add(...a: unknown[]) {
      h.etat.fileBoucle(...a);
      return Promise.resolve();
    }
  }
  class UnrecoverableError extends Error {}
  class DelayedError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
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
  coutCumuleJobUsd: async () => 0.5,
}));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({
    generate: vi.fn(async () => {
      h.etat.appelsGenerateur += 1;
      if (h.etat.surGeneration) await h.etat.surGeneration();
      if (h.etat.echecs > 0) {
        h.etat.echecs -= 1;
        throw new Error("erreur passagère du fournisseur");
      }
      return { ...h.article, qualityScore: h.etat.note };
    }),
  }),
}));
// F135 — une demande humaine sur un blog passe par la correction ciblée : ici elle se comporte comme
// le générateur simulé (même échec passager, même article), ce test porte sur le statut de sortie.
vi.mock("@/server/content-gen/correction/corriger-article", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/correction/corriger-article")>()),
  corrigerArticle: vi.fn(async () => {
    h.etat.appelsGenerateur += 1;
    if (h.etat.surGeneration) await h.etat.surGeneration();
    if (h.etat.echecs > 0) {
      h.etat.echecs -= 1;
      throw new Error("erreur passagère du fournisseur");
    }
    return { ...h.article, qualityScore: h.etat.note };
  }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  // « Plan permis » suppose aussi la relecture obligatoire levée dans la console.
  readContentGenConfig: async (k: string, def: unknown) =>
    k === "policies" && h.etat.planAutorise && !h.etat.relectureRemise
      ? { publicationSansRelectureAutorisee: true }
      : def,
}));
vi.mock("@/server/qualiopi/config/financing", () => ({ financementPublicCitable: () => false }));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
  alertReportsMax: vi.fn(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("./../content-quality-improver-worker", () => ({ addQualityLoopSpend: vi.fn() }));
vi.mock("@/server/content-gen/images/select-hero-image", () => ({
  selectHeroImage: vi.fn(async () => null),
}));
vi.mock("@/server/content-gen/shared/ensure-direct-answer", () => ({
  ensureDirectAnswer: vi.fn(async () => ({ repaired: false, directAnswer: "", costUsd: 0 })),
}));
vi.mock("../lib-report-borne", () => ({ reporterBorne: () => Promise.resolve() }));
vi.mock("@/server/content-gen/plan-365/publication-auto", () => ({
  verifierConditionsAvantPorte: () => ({ autorise: h.etat.planAutorise }),
}));
vi.mock("@/server/content-gen/publication/enfiler-publication", () => ({
  enqueuePublish: (...a: unknown[]) => h.etat.publication(...a),
}));

import { startContentGenWorker } from "../content-gen-worker";

const ENV = { ...process.env };
const DEBUT = new Date("2026-12-18T09:00:00.000Z");
const DEMANDE_LE = new Date("2026-12-18T10:00:00.000Z");
const CONSIGNE_HUMAINE = texteDemande(DEMANDE_LE, "Ajoutez trois exemples chiffrés.");

function lancer() {
  startContentGenWorker();
  const proc = h.etat.processeur;
  if (!proc) throw new Error("processeur non capturé");
  return proc({
    data: {
      contentGenJobId: "job-1",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload: { primaryKeyword: "ia pme" },
    },
    attemptsMade: 0,
    opts: { attempts: 3 },
    updateData: vi.fn(),
    moveToDelayed: vi.fn(),
  });
}

/** Régénération en cours (statut `quality_improving`) portant la consigne `judgeIssues`. */
function regeneration(judgeIssues: string, attempts = 1) {
  Object.assign(h.etat.ligne!, {
    status: "quality_improving",
    startedAt: DEBUT,
    qualityImprovementAttempts: attempts,
    outputJsonRaw: { title: "Ancien", bodyHtml: "<p>ancien</p>", judgeIssues },
  });
}

const sortie = () => h.etat.ligne!.outputJsonRaw as Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.appelsGenerateur = 0;
  h.etat.echecs = 0;
  h.etat.note = 50;
  h.etat.planAutorise = false;
  h.etat.relectureRemise = false;
  h.etat.surGeneration = null;
  h.etat.fiche = { id: "rq-1", status: "needs_edits" };
  h.etat.ligne = {
    id: "job-1",
    status: "queued",
    startedAt: null,
    errorMessage: null,
    costUsd: null,
    campaignId: null,
    templateId: null,
    idempotencyKey: "cle-test",
    createdBy: "test",
    inputPayload: { primaryKeyword: "ia pme" },
    outputJsonRaw: null,
    anchorVilleSlug: null,
    anchorDepartementCode: null,
    anchorRegionSlug: null,
    targetAudienceSize: null,
    targetAudienceOrganisation: null,
    correlationId: null,
    qualityImprovementAttempts: 0,
  };
  process.env["REDIS_URL"] = "redis://127.0.0.1:6399";
  delete process.env["CONTENT_EQUIPE_EDITORIALE"];
});
afterEach(() => {
  process.env = { ...ENV };
});

// Le vrai processJob et son premier chargement à froid dépassent 5 s sur une machine CI chargée avec couverture.
describe(
  "demande humaine : la sortie reste en relecture après un essai échoué",
  { timeout: 30_000 },
  () => {
    it("a) essai 1 en échec passager, essai 2 sous le seuil : needs_review, ni boucle ni publication", async () => {
      regeneration(CONSIGNE_HUMAINE);
      h.etat.echecs = 1;
      h.etat.note = 50;

      await expect(lancer()).rejects.toThrow("erreur passagère");
      // L'échec rend la fiche à la relecture, mais la consigne brute est toujours là.
      expect(h.etat.fiche!.status).toBe("pending");
      expect(h.etat.ligne!.status).toBe("failed");
      expect(sortie()["judgeIssues"]).toBe(CONSIGNE_HUMAINE);

      await lancer();
      expect(h.etat.appelsGenerateur).toBe(2);
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.fileBoucle).not.toHaveBeenCalled();
      expect(h.etat.publication).not.toHaveBeenCalled();
      // Une seule fiche, en attente : l'article est visible dans la file de relecture.
      expect(h.etat.fiche).toEqual({ id: "rq-1", status: "pending" });
      // Texte neuf : la consigne de l'ancienne sortie a disparu avec elle.
      expect(sortie()["judgeIssues"]).toBeUndefined();
    });

    it("b) idem au-dessus du seuil, publication automatique du plan permise : needs_review, aucune publication", async () => {
      regeneration(CONSIGNE_HUMAINE);
      h.etat.echecs = 1;
      h.etat.note = 95;
      h.etat.planAutorise = true;

      await expect(lancer()).rejects.toThrow("erreur passagère");
      await lancer();

      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.publication).not.toHaveBeenCalled();
      expect(h.etat.fileBoucle).not.toHaveBeenCalled();
      expect(h.etat.fiche).toEqual({ id: "rq-1", status: "pending" });
    });

    it("relance du job échoué (drainFailedJobs : sortie conservée) : même résultat", async () => {
      regeneration(CONSIGNE_HUMAINE);
      h.etat.echecs = 1;
      h.etat.note = 95;
      h.etat.planAutorise = true;
      await expect(lancer()).rejects.toThrow("erreur passagère");
      // Ce que fait `requeueContentGenJob` : statut `queued`, jeton remis à null, sortie intacte.
      Object.assign(h.etat.ligne!, { status: "queued", startedAt: null, errorMessage: null });

      await lancer();
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.publication).not.toHaveBeenCalled();
    });

    it("sans échec préalable (fiche needs_edits) : la règle sur la fiche tient toujours", async () => {
      regeneration(CONSIGNE_HUMAINE);
      h.etat.note = 95;
      h.etat.planAutorise = true;
      await lancer();
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.publication).not.toHaveBeenCalled();
      expect(h.etat.fiche!.status).toBe("pending");
    });

    it("c) régénération de la boucle AUTOMATIQUE (consigne sans marqueur) : comportement inchangé", async () => {
      regeneration("Points à corriger : le titre est trop long.");
      // Sans fiche : une fiche en attente impose désormais la relecture humaine (cf. statutSortieGeneration).
      h.etat.fiche = null;
      h.etat.note = 50;

      await lancer();
      expect(h.etat.ligne!.status).toBe("quality_improving");
      expect(h.etat.fileBoucle).toHaveBeenCalledTimes(1);
    });

    it("fiche en attente, job annulé puis relancé, bon score : needs_review, aucune publication", async () => {
      h.etat.fiche = { id: "rq-1", status: "pending" };
      h.etat.note = 95;
      h.etat.planAutorise = true;
      await lancer();
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.publication).not.toHaveBeenCalled();
      expect(h.etat.fiche!.status).toBe("pending");
    });

    it("marque « annulé par un humain » lue en base, sans fiche, bon score : needs_review, fiche en attente", async () => {
      h.etat.fiche = null;
      h.etat.note = 95;
      h.etat.planAutorise = true;
      h.etat.ligne!["inputPayload"] = { primaryKeyword: "ia pme", relectureHumaineExigee: true };
      await lancer(); // `job.data` ne porte PAS la marque : seule la base la porte
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.publication).not.toHaveBeenCalled();
      expect(h.etat.fiche).toEqual({ id: "rq-1", status: "pending" });
    });

    it("fiche approuvée AVANT cette exécution : remise en attente, relecteur effacé", async () => {
      h.etat.fiche = {
        id: "rq-1",
        status: "approved",
        reviewedBy: "relecteur-1",
        reviewedAt: new Date("2000-01-01T00:00:00.000Z"),
      };
      h.etat.note = 95; // au-dessus du seuil, sans publication automatique permise : needs_review
      await lancer();
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.fiche).toEqual({
        id: "rq-1",
        status: "pending",
        reviewedBy: null,
        reviewedAt: null,
      });
    });

    it("fiche approuvée PENDANT l'exécution (reviewedAt dans le futur) : intacte", async () => {
      h.etat.fiche = {
        id: "rq-1",
        status: "approved",
        reviewedBy: "relecteur-1",
        reviewedAt: new Date("2999-01-01T00:00:00.000Z"),
      };
      h.etat.note = 95; // au-dessus du seuil, sans publication automatique permise : needs_review
      await lancer();
      expect(h.etat.fiche!.status).toBe("approved");
      expect(h.etat.fiche!.reviewedBy).toBe("relecteur-1");
    });

    it.each(["approved", "promoted_t1"])(
      "fiche %s par un humain avant l'exécution, bon score, publication permise : needs_review, fiche pending, rien enfilé",
      async (statut) => {
        h.etat.fiche = {
          id: "rq-1",
          status: statut,
          reviewedBy: "relecteur-1",
          reviewedAt: new Date("2000-01-01T00:00:00.000Z"),
        };
        h.etat.note = 95;
        h.etat.planAutorise = true;
        await lancer();
        expect(h.etat.ligne!.status).toBe("needs_review");
        expect(h.etat.publication).not.toHaveBeenCalled();
        expect(h.etat.fiche).toEqual({
          id: "rq-1",
          status: "pending",
          reviewedBy: null,
          reviewedAt: null,
        });
      },
    );

    it("fiche approuvée par un humain avant, sortie prévue quality_improving : needs_review, boucle non lancée", async () => {
      regeneration("Points à corriger : le titre est trop long.");
      h.etat.fiche = {
        id: "rq-1",
        status: "approved",
        reviewedBy: "relecteur-1",
        reviewedAt: new Date("2000-01-01T00:00:00.000Z"),
      };
      h.etat.note = 50;
      await lancer();
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.fileBoucle).not.toHaveBeenCalled();
      expect(h.etat.fiche!.status).toBe("pending");
    });

    it("fiche auto-approuvée (reviewedBy nul), publication permise : sortie inchangée, publiée", async () => {
      h.etat.fiche = {
        id: "rq-1",
        status: "approved",
        reviewedBy: null,
        reviewedAt: new Date("2000-01-01T00:00:00.000Z"),
      };
      h.etat.note = 95;
      h.etat.planAutorise = true;
      await lancer();
      expect(h.etat.ligne!.status).toBe("approved");
      expect(h.etat.publication).toHaveBeenCalledTimes(1);
    });

    it("plan permis mais relecture obligatoire dans la console : à relire, rien publié", async () => {
      h.etat.fiche = null;
      h.etat.note = 95;
      h.etat.planAutorise = true;
      h.etat.relectureRemise = true;
      await lancer();
      expect(h.etat.ligne!.status).toBe("needs_review");
      expect(h.etat.publication).not.toHaveBeenCalled();
    });

    it("c bis) boucle automatique au-dessus du seuil, plan permis : publication comme avant", async () => {
      regeneration("Points à corriger : le titre est trop long.");
      // Sans fiche : une fiche en attente impose désormais la relecture humaine (cf. statutSortieGeneration).
      h.etat.fiche = null;
      h.etat.note = 95;
      h.etat.planAutorise = true;

      await lancer();
      expect(h.etat.ligne!.status).toBe("approved");
      expect(h.etat.publication).toHaveBeenCalledTimes(1);
    });
  },
);

// Délai maximal : l'enveloppe n'écrit que pour SA exécution (jeton `startedAt`).
describe(
  "délai maximal : une ancienne exécution n'abîme pas la nouvelle",
  { timeout: 30_000 },
  () => {
    // Le worker ne traite pas deux fois le même contenu à la fois : après le cas, l'appel resté sans
    // réponse finit par échouer, sinon `job-1` resterait « en cours » pour le cas suivant.
    let couperLeFournisseur: (e: Error) => void = () => undefined;
    afterEach(async () => {
      vi.useRealTimers();
      couperLeFournisseur(new Error("fournisseur coupé après le cas"));
      await new Promise<void>((r) => setTimeout(r, 0));
    });

    async function depasserLeDelai(entreTemps?: () => void) {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      let atteint!: () => void;
      const generationAtteinte = new Promise<void>((r) => (atteint = r));
      h.etat.surGeneration = () => {
        atteint();
        // le fournisseur ne répond pas avant le délai
        return new Promise<void>((_ok, ko) => (couperLeFournisseur = ko));
      };
      const exec = lancer();
      exec.catch(() => undefined);
      await generationAtteinte;
      entreTemps?.();
      await vi.advanceTimersByTimeAsync(21 * 60_000);
      await expect(exec).rejects.toThrow("délai maximal");
    }

    it("témoin : même exécution, le délai écrit `failed`, le coût du registre, et rend la fiche", async () => {
      await depasserLeDelai();
      expect(h.etat.ligne!.status).toBe("failed");
      expect(h.etat.ligne!["costUsd"]).toBe(0.5);
      expect(h.etat.fiche!.status).toBe("pending");
    });

    it("job relancé pendant l'exécution (nouveau jeton) : l'ancien délai n'écrit rien", async () => {
      const NOUVEAU = new Date("2026-12-18T12:00:00.000Z");
      await depasserLeDelai(() => {
        Object.assign(h.etat.ligne!, { status: "running", startedAt: NOUVEAU, errorMessage: null });
      });
      expect(h.etat.ligne!.status).toBe("running");
      expect(h.etat.ligne!.startedAt).toBe(NOUVEAU);
      expect(h.etat.ligne!["errorMessage"]).toBeNull();
      expect(h.etat.fiche!.status).toBe("needs_edits");
    });
  },
);
