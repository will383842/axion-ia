// @vitest-environment node
/**
 * AUD-L9b — guide de conviction absent + CONTENU_ARRET_SANS_GUIDE_V1=true : le job est reporté au
 * lendemain (vrai `reporterBorne`), sans essai consommé ni appel payant, avec une seule alerte par
 * jour. Interrupteur éteint : rien ne change. Harnais de « alerte de budget ».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: null as null | ((job: unknown, token?: string) => Promise<unknown>),
    ligne: {} as Record<string, unknown>,
    ecritures: [] as Array<Record<string, unknown>>,
    vises: { requetes: new Set<string>(), titres: [], complet: true } as {
      requetes: Set<string>;
      titres: never[];
      complet: boolean;
    },
  };
  const updateMany = vi.fn(async (a: { data: Record<string, unknown> }) => {
    etat.ecritures.push(a.data);
    // La ligne relue ensuite (propriété du job, état) reflète ce qui vient d'être écrit.
    Object.assign(etat.ligne, a.data);
    return { count: 1 };
  });
  const findUnique = vi.fn(async () => etat.ligne);
  // F130 — un refresh passe par `articleRegenerable` : article d'origine IA connu, aucun autre
  // refresh actif sur le même article.
  const findFirst = vi.fn(async () => null);
  const articleFindUnique = vi.fn(async () => ({ generatedByJobId: "src" }));
  const prisma = new Proxy(
    {
      contentGenJob: { updateMany, findUnique, findFirst },
      article: { findUnique: articleFindUnique },
    } as Record<string, unknown>,
    {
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
    },
  );
  return {
    etat,
    prisma,
    generate: vi.fn(async () => {
      throw new Error("GENERATEUR_APPELE");
    }),
    release: vi.fn(async () => undefined),
    reserver: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ reserve: true })),
    signaler: vi.fn(async (..._a: unknown[]) => undefined),
    seuil: vi.fn(async (..._a: unknown[]) => undefined),
    lever: vi.fn(async (..._a: unknown[]) => undefined),
    charger: vi.fn(async () => etat.vises),
    marqueurs: new Set<string>(),
    envoyer: vi.fn(async (_t: string): Promise<boolean> => true),
  };
});

vi.mock("bullmq", () => {
  class Worker {
    constructor(_nom: string, processeur: (job: unknown, token?: string) => Promise<unknown>) {
      h.etat.processeur = processeur;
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
  class DelayedError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => 0,
}));
vi.mock("@/server/content-gen/chaine/branchement/repli-depot-io", () => ({
  NOM_TACHE_RELECTURE: "chaine-relecture",
  replierEnRelectureHumaine: vi.fn(async () => undefined),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("@/server/content-gen/queue/reports-et-reservation", async (orig) => ({
  ...(await orig<object>()),
  reserverPlafondJour: (...a: unknown[]) => h.reserver(...a),
}));
vi.mock("@/server/content-gen/alertes-budget", () => ({
  signalerBlocageJour: (...a: unknown[]) => h.signaler(...a),
  signalerSeuilJour: (...a: unknown[]) => h.seuil(...a),
  leverBlocageJour: (...a: unknown[]) => h.lever(...a),
  depsParDefaut: () => ({
    maintenant: () => new Date(),
    poserMarqueur: async (cle: string) => {
      if (h.marqueurs.has(cle)) return false;
      h.marqueurs.add(cle);
      return true;
    },
    libererMarqueur: async (cle: string) => {
      h.marqueurs.delete(cle);
    },
    envoyer: h.envoyer,
  }),
}));
vi.mock("@/server/content-gen/queue/plafond-jour", () => ({
  plafondJourUsdEffectif: async () => 15,
  depenseDuJourParisUsd: async () => 12,
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
  alertReportsMax: vi.fn(),
}));
vi.mock("./../content-quality-improver-worker", () => ({ addQualityLoopSpend: vi.fn() }));
vi.mock("@/server/content-gen/generators", () => ({
  getGenerator: () => ({ generate: h.generate }),
}));
vi.mock("@/server/content-gen/lib/keyword-lock", () => ({
  acquireKeywordLock: async () => true,
  releaseKeywordLock: h.release,
  KEYWORD_LOCK_TTL_SEC: 60,
}));
vi.mock("@/server/content-gen/lib/sujet-deja-publie", () => ({
  slugSujetDejaPris: async () => null,
}));
vi.mock("@/server/content-gen/lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<object>()),
  chargerMotsClesDejaVises: h.charger,
}));

import { DelayedError } from "bullmq";
import { startContentGenWorker } from "../content-gen-worker";
import { prochainMatinParis } from "@/server/content-gen/chaine/branchement/execution-io";
import {
  etalementReveilMinutes,
  reportsMax,
} from "@/server/content-gen/queue/reports-et-reservation";
import { texteAlerteGuideAbsent } from "@/server/content-gen/brand/alerte-guide-absent";
import {
  MARQUEUR_GENERATION_TERMINEE,
  reprendreBrouillon,
} from "@/server/content-gen/queue/reprise-et-budget";
import { normaliserRequete } from "@/server/content-gen/strategie/carte-requetes";

const moveToDelayed = vi.fn(async (..._a: unknown[]) => undefined);
const updateData = vi.fn(async (..._a: unknown[]) => undefined);

function lancer(id = "job-1", outputJsonRaw: unknown = null) {
  const inputPayload = { primaryKeyword: "sujet neuf" };
  h.etat.ligne = {
    id,
    status: "queued",
    startedAt: null,
    createdAt: new Date("2026-12-19T10:00:00Z"),
    createdBy: "u1",
    idempotencyKey: null,
    inputPayload,
    outputJsonRaw,
    correlationId: null,
    campaignId: null,
  };
  return h.etat.processeur!(
    {
      id: `bull-${id}`,
      name: "generate",
      token: "tok",
      attemptsMade: 0,
      opts: { attempts: 3 },
      data: { contentGenJobId: id, contentType: "blog_article", inputPayload },
      moveToDelayed,
      updateData,
    },
    "tok",
  ).then(
    () => null,
    (e: unknown) => e,
  );
}

const BROUILLON = { [MARQUEUR_GENERATION_TERMINEE]: true, title: "Titre", bodyHtml: "<p>x</p>" };

const journal = () => vi.mocked(console.log).mock.calls.map((c) => String(c[0]));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "");
  vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "");
  h.etat.ecritures.length = 0;
  h.marqueurs.clear();
  h.etat.vises = { requetes: new Set([normaliserRequete("autre")]), titres: [], complet: true };
  h.reserver.mockResolvedValue({ reserve: true });
  h.envoyer.mockResolvedValue(true);
  startContentGenWorker();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("worker — guide de conviction absent", () => {
  it.each(["", "false", "1", "TRUE"])(
    "interrupteur éteint (« %s ») + guide absent : aucun report, aucune alerte",
    async (valeur) => {
      vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", valeur);
      await lancer();
      expect(h.reserver).toHaveBeenCalledTimes(1);
      expect(h.generate).toHaveBeenCalled();
      expect(moveToDelayed).not.toHaveBeenCalled();
      expect(h.envoyer).not.toHaveBeenCalled();
      expect(h.marqueurs.size).toBe(0);
      expect(journal().join()).not.toContain("report_guide_absent");
    },
  );

  it("interrupteur allumé + guide présent : aucun report", async () => {
    vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "true");
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "true");
    await lancer();
    expect(h.generate).toHaveBeenCalled();
    expect(moveToDelayed).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("interrupteur allumé + guide absent : reporté, `queued`, rien de réservé ni payé", async () => {
    vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "true");
    const erreur = await lancer();
    expect(erreur).toBeInstanceOf(DelayedError);
    expect(moveToDelayed).toHaveBeenCalledWith(expect.any(Number), "tok");
    const echeance = new Date(moveToDelayed.mock.calls[0]![0] as number);
    const attendu = prochainMatinParis(new Date(), etalementReveilMinutes("job-1"));
    expect(echeance.getTime()).toBe(attendu.getTime());
    expect(h.etat.ecritures).toEqual([
      expect.objectContaining({
        status: "queued",
        errorMessage: "report_guide_absent: 1/" + reportsMax(),
      }),
    ]);
    expect(updateData).toHaveBeenCalledWith(expect.objectContaining({ reports: 1 }));
    expect(h.reserver).not.toHaveBeenCalled();
    expect(h.generate).not.toHaveBeenCalled();
    expect(journal()).toContain(
      JSON.stringify({ event: "content_gen.report_guide_absent", contentGenJobId: "job-1" }),
    );
  });

  it("deux jobs le même jour : deux reports, une seule alerte", async () => {
    vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "true");
    await lancer("job-1");
    await lancer("job-2");
    expect(moveToDelayed).toHaveBeenCalledTimes(2);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.envoyer).toHaveBeenCalledWith(texteAlerteGuideAbsent());
    expect([...h.marqueurs]).toEqual([expect.stringMatching(/^alerte-guide-absent:\d{4}-/)]);
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("envoi refusé : le report a lieu et le marqueur est libéré", async () => {
    vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "true");
    h.envoyer.mockResolvedValue(false);
    expect(await lancer()).toBeInstanceOf(DelayedError);
    expect(h.marqueurs.size).toBe(0);
  });

  it("un brouillon déjà payé passe toujours", async () => {
    vi.stubEnv("CONTENU_ARRET_SANS_GUIDE_V1", "true");
    expect(reprendreBrouillon(BROUILLON, undefined)).not.toBeNull();
    await lancer("job-1", BROUILLON);
    expect(moveToDelayed).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});
