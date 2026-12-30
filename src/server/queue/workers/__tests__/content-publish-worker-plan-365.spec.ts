/**
 * Plan 365 — garde de publication indépendante de la politique (PROD-365-BRANCHEMENT.md § 8.3, tests 27-28).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

// ─── Hoisted mocks ────────────────────────────────────────────────────────────

const {
  articleCountMock,
  reviewFindMock,
  readConfigMock,
  logStepMock,
  logStepErrorMock,
  sendTelegramMock,
  captureWorkerErrorMock,
  workerCtorMock,
  queueCtorMock,
  capturedProcessor,
  redisIncrMock,
  redisDecrMock,
  redisExpireMock,
  cgUpdateMock,
  rqUpdateMock,
  rqRetenueMock,
  intentionMock,
  jobFindMock,
  planAllumeMock,
  revalidateMock,
  etatLecture,
} = vi.hoisted(() => {
  const captured: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };
  return {
    articleCountMock: vi.fn(),
    reviewFindMock: vi.fn(),
    readConfigMock: vi.fn().mockResolvedValue({ active: false }),
    logStepMock: vi.fn().mockResolvedValue(undefined),
    logStepErrorMock: vi.fn().mockResolvedValue(undefined),
    sendTelegramMock: vi.fn().mockResolvedValue(undefined),
    captureWorkerErrorMock: vi.fn(),
    workerCtorMock: vi.fn((_name: string, fn: (job: Job) => Promise<void>) => {
      captured.fn = fn;
      return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    }),
    queueCtorMock: vi.fn(() => ({ add: vi.fn().mockResolvedValue(undefined) })),
    capturedProcessor: captured,
    redisIncrMock: vi.fn().mockResolvedValue(1),
    redisDecrMock: vi.fn().mockResolvedValue(0),
    redisExpireMock: vi.fn().mockResolvedValue(1),
    cgUpdateMock: vi.fn().mockResolvedValue(undefined),
    rqUpdateMock: vi.fn().mockResolvedValue(undefined),
    // Vrai tant que personne n'a signé la fiche : la retenue conditionnelle la touche.
    rqRetenueMock: vi.fn().mockResolvedValue({ count: 1 }),
    intentionMock: { declarer: vi.fn(), liberer: vi.fn() },
    jobFindMock: vi.fn(),
    planAllumeMock: vi.fn().mockResolvedValue(true),
    revalidateMock: vi.fn().mockResolvedValue({ ok: true }),
    etatLecture: { impossible: false },
  };
});

// Fix 2026-08-15 (D3) — le worker importe désormais DelayedError de bullmq :
// le mock doit l'exposer (classe fidèle : name + message par défaut, comme
// bullmq/dist/esm/classes/errors/delayed-error.js). Déclarée via vi.hoisted
// pour être visible depuis la factory vi.mock (hoistée en tête de fichier).
const { MockDelayedError } = vi.hoisted(() => {
  class MockDelayedErrorInner extends Error {
    constructor(message = "bullmq:movedToDelayed") {
      super(message);
      this.name = "DelayedError";
    }
  }
  return { MockDelayedError: MockDelayedErrorInner };
});

vi.mock("bullmq", () => ({
  Worker: workerCtorMock,
  Queue: queueCtorMock,
  DelayedError: MockDelayedError,
  // Lue par le client du vérificateur (question fermée), chargé à la demande.
  UnrecoverableError: class extends Error {},
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { count: articleCountMock, findFirst: vi.fn().mockResolvedValue(null) },
    reviewQueue: {
      findUnique: reviewFindMock,
      update: rqUpdateMock,
      // Retenue conditionnelle à `reviewedBy` vide : rejouée vers `rqUpdateMock` si elle touche.
      updateMany: async (a: { where: { id: string }; data: unknown }) => {
        const r = await rqRetenueMock(a);
        if (r.count > 0) await rqUpdateMock({ where: { id: a.where.id }, data: a.data });
        return r;
      },
    },
    contentGenJob: {
      update: cgUpdateMock,
      findUnique: jobFindMock,
      // Retenue conditionnelle au statut lu à l'entrée : rejouée vers `cgUpdateMock`, count 1.
      updateMany: async (a: { where: { id: string }; data: unknown }) => {
        await cgUpdateMock({ where: { id: a.where.id }, data: a.data });
        return { count: 1 };
      },
    },
    reviewQueue2: {},
    $transaction: vi.fn(),
  },
}));

// L'état du plan (variable ET console) est lu par une seule fonction : simulée ici, testée à part.
vi.mock("@/server/content-gen/plan-365/plan-365-io", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/plan-365/plan-365-io")>()),
  planAllumePourPublicationIo: planAllumeMock,
}));

// Le coupe-circuit est lu en fail-SAFE (lot F2) : ces tests exercent le reste de la publication.
vi.mock("@/server/content-gen/config-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/content-gen/config-store")>()),
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
  // Variante stricte (C44 lot 2) : même source que `readConfigMock`, « ligne absente » = défaut rendu tel quel.
  readContentGenConfigStricte: async (k: string, def: unknown) => {
    if (etatLecture.impossible) return { lecture: "impossible" };
    const v = await readConfigMock(k, def);
    return { lecture: "ok", valeur: v, ligneAbsente: v === def };
  },
}));

vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: logStepMock,
  logStepError: logStepErrorMock,
}));

vi.mock("@/lib/telegram", () => ({
  sendTelegram: sendTelegramMock,
}));

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: captureWorkerErrorMock,
}));

// Fix 2026-08-15 (D6) — le worker lit désormais les booléens du résultat.
vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForTier1: vi
    .fn()
    .mockResolvedValue({ url: "x", indexnowEnqueued: true, googleEnqueued: false }),
}));

// Fix 2026-08-15 (D1) — revalidateContent retourne désormais { ok, reason }.
vi.mock("@/server/content-gen/shared/revalidate-content", () => ({
  revalidateContent: revalidateMock,
}));

vi.mock("@/server/content-gen/generators/blog-from-rss", () => ({
  enrichOutputWithNewsArticleJsonLd: vi.fn().mockReturnValue({}),
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    incr: redisIncrMock,
    decr: redisDecrMock,
    expire: redisExpireMock,
  },
}));

// Le premier import dynamique du worker (graphe BullMQ/Prisma/plan 365) dépasse 5 s sur le runner CI.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// ─── Helpers ─────────────────────────────────────────────────────────────────

type PublishJobData = { reviewQueueId: string; promoteToTier1: boolean };

async function getProcessor(): Promise<(job: Job<PublishJobData>) => Promise<void>> {
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-publish-worker");
  (mod as { startPublishWorker: () => unknown }).startPublishWorker();
  return capturedProcessor.fn as unknown as (job: Job<PublishJobData>) => Promise<void>;
}

const JOB = {
  data: { reviewQueueId: "rq-1", promoteToTier1: false },
  id: "pub-1",
  token: "t",
  moveToDelayed: vi.fn(),
} as unknown as Job<PublishJobData>;

const POLITIQUE_LIBRE = {
  publicationSansRelectureAutorisee: true,
  factoryAutoPublishAllBlogTypes: true,
  // C44 lot 2 (R7) : ces tests figent le comportement AVEC l'interrupteur du blog coupé (relecture
  // obligatoire d'avant). Le comportement allumé est testé dans « publication automatique du blog ».
  publicationAutoBlog: false,
};

function review(reviewedBy: string | null) {
  return {
    id: "rq-1",
    status: "approved",
    reviewedBy,
    job: {
      id: "cg-1",
      contentType: "blog_from_title",
      factCheckScore: null,
      outputJsonRaw: { title: "Titre", slug: "titre", body: "x", bodyHtml: "<p>x</p>" },
      inputPayload: { title: "Titre", plan365: { id: "E01", n: 1 } },
    },
  };
}

describe("content-publish-worker — garde plan 365", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z")); // 10h Paris, dans la fenêtre
    reviewFindMock.mockReset();
    cgUpdateMock.mockClear();
    rqUpdateMock.mockClear();
    readConfigMock.mockReset();
    readConfigMock.mockImplementation(async (key: string, def: unknown) =>
      key === "policies" ? POLITIQUE_LIBRE : def,
    );
    redisIncrMock.mockResolvedValue(1);
    process.env.MAX_PUBLISH_PER_DAY = "30";
  });
  afterEach(() => vi.useRealTimers());

  it("27 : plan365 sans reviewedBy, même avec la politique « sans relecture » → needs_review, rien d'inséré", async () => {
    reviewFindMock.mockResolvedValue(review(null));
    await (
      await getProcessor()
    )(JOB);
    expect(cgUpdateMock).toHaveBeenCalledWith({
      where: { id: "cg-1" },
      data: { status: "needs_review", errorMessage: "relecture_humaine_plan_365" },
    });
    expect(rqUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rq-1" },
        data: expect.objectContaining({ status: "pending" }),
      }),
    );
  });

  it("28 : avec reviewedBy, la garde ne s'applique pas", async () => {
    reviewFindMock.mockResolvedValue(review("will"));
    // Le reste du pipeline n'est pas simulé : il peut lever, ce n'est pas le sujet.
    await (await getProcessor())(JOB).catch(() => undefined);
    const messages = cgUpdateMock.mock.calls.map(
      (c) => (c[0] as { data: { errorMessage?: string } }).data.errorMessage,
    );
    expect(messages).not.toContain("relecture_humaine_plan_365");
  });

  it("un job sans plan365, politique libre, sans reviewedBy : la garde du plan ne s'applique pas", async () => {
    const r = review(null);
    r.job.inputPayload = { title: "Titre" } as never;
    reviewFindMock.mockResolvedValue(r);
    await (await getProcessor())(JOB).catch(() => undefined);
    const messages = cgUpdateMock.mock.calls.map(
      (c) => (c[0] as { data: { errorMessage?: string } }).data.errorMessage,
    );
    expect(messages).not.toContain("relecture_humaine_plan_365");
  });
});

// ─── Publication automatique du plan 365 (CONTENT_PLAN_365_PUBLICATION_AUTO) ──────────────────

describe("content-publish-worker — plan 365, publication automatique", () => {
  const ENV_AUTO: Record<string, string> = {
    CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
    CONTENT_GEN_FACTCHECK_CLAUDE: "true",
    CONTENT_GEN_BLOG_CLAUDE: "true",
    CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
  };
  const CLES = [...Object.keys(ENV_AUTO), "CONTENT_PORTE_QUALITE"];
  const publiable = {
    verdict: "publiable",
    note: 100,
    seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
    motifs: [],
    criteres: [{ id: "B01", statut: "ok" }],
  };

  function revue(marqueur: boolean, plan = true) {
    const r = review(null);
    r.job.outputJsonRaw = {
      title: "Titre",
      slug: "titre",
      body: "x",
      bodyHtml: "<p>Le coût moyen est de 40 % en 2025.</p>",
      ...(marqueur ? { factCheckClaudePasse: true } : {}),
    } as never;
    if (!plan) r.job.inputPayload = { title: "Titre" } as never;
    return r;
  }
  const codes = () =>
    cgUpdateMock.mock.calls.map(
      (c) => (c[0] as { data: { errorMessage?: string } }).data.errorMessage,
    );
  async function lancer(issuePorte: unknown) {
    vi.resetModules();
    vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
      appliquerPointFinalPorte: vi.fn().mockResolvedValue(issuePorte),
    }));
    await (await getProcessor())(JOB).catch(() => undefined);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    cgUpdateMock.mockClear();
    rqUpdateMock.mockClear();
    readConfigMock.mockReset();
    // Relecture levée dans la console : sans cela, aucun titre approuvé automatiquement ne part
    // (testé dans « relecture remise »). Interrupteur du blog coupé (R7 testé plus bas).
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies"
        ? { publicationAutoBlog: false, publicationSansRelectureAutorisee: true }
        : def,
    );
    redisIncrMock.mockResolvedValue(1);
    process.env.MAX_PUBLISH_PER_DAY = "30";
    Object.assign(process.env, ENV_AUTO);
    planAllumeMock.mockReset();
    planAllumeMock.mockResolvedValue(true);
    logStepErrorMock.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    for (const k of CLES) delete process.env[k];
  });

  it("réglage éteint : relecture humaine du plan, même vérification et porte réussies", async () => {
    process.env.CONTENT_PLAN_365_PUBLICATION_AUTO = "false";
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toHaveLength(1);
    expect(["relecture_humaine_plan_365", "relecture_humaine_obligatoire"]).toContain(codes()[0]);
  });

  it("vérification des faits éteinte : relecture", async () => {
    process.env.CONTENT_GEN_FACTCHECK_CLAUDE = "false";
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toHaveLength(1);
    expect(["relecture_humaine_plan_365", "relecture_humaine_obligatoire"]).toContain(codes()[0]);
  });

  it("politique « sans relecture » cochée, réglage éteint : le plan reste en relecture", async () => {
    process.env.CONTENT_PLAN_365_PUBLICATION_AUTO = "false";
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies" ? POLITIQUE_LIBRE : def,
    );
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toEqual(["relecture_humaine_plan_365"]);
  });

  it("vérification des faits sans verdict : jamais publié", async () => {
    reviewFindMock.mockResolvedValue(revue(false));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("fact_check_claude_non_passe");
    expect(codes()).not.toContain(undefined);
  });

  it("porte éteinte : refus, relecture", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "inerte" });
    expect(codes()).toContain("plan365_auto_porte_eteinte");
  });

  it("porte « a_corriger » : refus", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "publier", verdict: { ...publiable, verdict: "a_corriger" } });
    expect(codes()).toContain("plan365_auto_porte_non_publiable");
  });

  it("porte « publiable » avec un critère de FOND non évalué : refus", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({
      action: "publier",
      verdict: { ...publiable, criteres: [{ id: "B01", statut: "non_evalue" }] },
    });
    expect(codes()).toContain("plan365_auto_porte_non_evalue");
  });

  it("C50 : porte « publiable » avec un critère de FORME non évalué : noté, pas refusé pour ce motif", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({
      action: "publier",
      verdict: { ...publiable, criteres: [{ id: "B05", statut: "non_evalue" }] },
    });
    expect(codes()).not.toContain("plan365_auto_porte_non_evalue");
  });

  it("porte « publiable » avec un critère de FOND non évalué (B01) : refus", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({
      action: "publier",
      verdict: { ...publiable, criteres: [{ id: "B01", statut: "non_evalue" }] },
    });
    expect(codes()).toContain("plan365_auto_porte_non_evalue");
  });

  it("porte qui retient : les filets existants gardent la main", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "retenir", code: "porte_bloque:B01", raison: "r" });
    expect(codes()).toContain("porte_bloque:B01");
  });

  it("tout réuni : aucune des gardes de relecture ne retient", async () => {
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "publier", verdict: publiable });
    const c = codes();
    for (const refus of [
      "relecture_humaine_plan_365",
      "relecture_humaine_obligatoire",
      "fact_check_claude_non_passe",
      "plan365_auto_porte_eteinte",
      "plan365_auto_porte_non_publiable",
      "plan365_auto_porte_critere_tolere",
    ]) {
      expect(c).not.toContain(refus);
    }
  });

  it("sortie marquée chaine.relectureObligatoire (fond non corrigé) : jamais publiée sans humain", async () => {
    const r = revue(true);
    (r.job.outputJsonRaw as Record<string, unknown>).chaine = { relectureObligatoire: true };
    reviewFindMock.mockResolvedValue(r);
    await lancer({ action: "publier", verdict: publiable });
    const c = codes();
    expect(
      c.some((x) => x === "relecture_humaine_obligatoire" || x === "relecture_humaine_plan_365"),
    ).toBe(true);
  });

  it("autre origine que le plan 365 : le réglage n'ouvre rien (relecture obligatoire)", async () => {
    // Relecture obligatoire (rien d'autorisé dans la console).
    readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
    reviewFindMock.mockResolvedValue(revue(true, false));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("relecture_humaine_obligatoire");
  });

  it("plan éteint (console ou variable) : pas de publication automatique, refus plan_eteint", async () => {
    planAllumeMock.mockResolvedValue(false);
    reviewFindMock.mockResolvedValue(revue(true));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toEqual(["plan365_auto_plan_eteint"]);
    expect(logStepErrorMock).toHaveBeenCalledWith("cg-1", "validation", expect.any(String), {
      plan365_auto: "plan_eteint",
    });
    expect(rqUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "pending" }) }),
    );
  });

  it("approbation humaine, plan éteint : la publication n'est pas retenue et l'état n'est pas lu", async () => {
    planAllumeMock.mockResolvedValue(false);
    reviewFindMock.mockResolvedValue({ ...revue(true), reviewedBy: "will" });
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).not.toContain("relecture_humaine_plan_365");
    expect(planAllumeMock).not.toHaveBeenCalled();
  });

  it("contenu hors plan 365, plan éteint : inchangé (relecture obligatoire de la politique)", async () => {
    planAllumeMock.mockResolvedValue(false);
    // Relecture obligatoire (rien d'autorisé dans la console).
    readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
    reviewFindMock.mockResolvedValue(revue(true, false));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("relecture_humaine_obligatoire");
  });
});

// ─── Publication automatique du BLOG (C44 lot 2, décision R7) ─────────────────────────────────

describe("content-publish-worker — publication automatique du blog (R7)", () => {
  const ENV_BLOG: Record<string, string> = {
    CONTENT_GEN_FACTCHECK_CLAUDE: "true",
    CONTENT_GEN_BLOG_CLAUDE: "true",
    CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
  };
  const CLES = [
    ...Object.keys(ENV_BLOG),
    "CONTENT_PORTE_QUALITE",
    "CONTENT_PLAN_365_PUBLICATION_AUTO",
  ];
  const publiable = {
    verdict: "publiable",
    note: 100,
    seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
    motifs: [],
    criteres: [{ id: "B01", statut: "ok" }],
  };
  const aCorriger = (id: string, statut = "echec") => ({
    action: "retenir",
    code: `porte_a_corriger:${id}`,
    raison: "r",
    verdict: {
      ...publiable,
      verdict: "a_corriger",
      motifs: [{ id, statut }],
      criteres: [{ id, statut }],
    },
  });
  const codes = () =>
    cgUpdateMock.mock.calls.map(
      (c) => (c[0] as { data: { errorMessage?: string } }).data.errorMessage,
    );
  function blog(opts: { type?: string; marqueur?: boolean; plan?: boolean } = {}) {
    const r = review(null);
    r.job.contentType = opts.type ?? "blog_from_title";
    r.job.inputPayload = (
      opts.plan ? { title: "Titre", plan365: { id: "E01", n: 1 } } : { title: "Titre" }
    ) as never;
    r.job.outputJsonRaw = {
      title: "Titre",
      slug: "titre",
      body: "x",
      bodyHtml: "<p>Le coût moyen est de 40 % en 2025.</p>",
      ...(opts.marqueur === false ? {} : { factCheckClaudePasse: true }),
    } as never;
    return r;
  }
  async function lancer(issuePorte: unknown) {
    vi.resetModules();
    vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
      appliquerPointFinalPorte: vi.fn().mockResolvedValue(issuePorte),
    }));
    await (await getProcessor())(JOB).catch(() => undefined);
  }
  function policies(valeur: unknown) {
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies" ? valeur : def,
    );
  }
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    cgUpdateMock.mockClear();
    rqUpdateMock.mockClear();
    readConfigMock.mockReset();
    policies({ publicationAutoBlog: true, publicationSansRelectureAutorisee: true });
    etatLecture.impossible = false;
    redisIncrMock.mockResolvedValue(1);
    process.env.MAX_PUBLISH_PER_DAY = "30";
    planAllumeMock.mockReset();
    planAllumeMock.mockResolvedValue(true);
    Object.assign(process.env, ENV_BLOG);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    for (const k of CLES) delete process.env[k];
  });

  it("réglage absent ou vide (éteint) : relecture obligatoire", async () => {
    for (const v of [undefined, {}]) {
      cgUpdateMock.mockClear();
      readConfigMock.mockImplementation(async (k: string, def: unknown) =>
        k === "policies" ? (v ?? def) : def,
      );
      reviewFindMock.mockResolvedValue(blog());
      await lancer({ action: "publier", verdict: publiable });
      expect(codes()).toContain("relecture_humaine_obligatoire");
    }
  });

  it("interrupteur allumé, preuve des faits : aucune garde de relecture ne retient", async () => {
    reviewFindMock.mockResolvedValue(blog());
    await lancer({ action: "publier", verdict: publiable });
    for (const refus of ["relecture_humaine_obligatoire", "relecture_humaine_plan_365"]) {
      expect(codes()).not.toContain(refus);
    }
  });

  it("sortie marquée chaine.relectureObligatoire (fond non corrigé) : blog retenu malgré preuve des faits", async () => {
    const r = blog();
    (r.job.outputJsonRaw as Record<string, unknown>).chaine = { relectureObligatoire: true };
    reviewFindMock.mockResolvedValue(r);
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("relecture_humaine_obligatoire");
  });

  it("interrupteur coupé dans la console : relecture obligatoire comme avant", async () => {
    policies({ publicationAutoBlog: false });
    reviewFindMock.mockResolvedValue(blog());
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("relecture_humaine_obligatoire");
  });

  it('interrupteur : erreur de lecture, "false" en chaîne, null, 0 = ÉTEINT (échec fermé)', async () => {
    etatLecture.impossible = true;
    policies({ publicationAutoBlog: true });
    reviewFindMock.mockResolvedValue(blog());
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("relecture_humaine_obligatoire");
    etatLecture.impossible = false;
    for (const v of ["false", null, 0]) {
      cgUpdateMock.mockClear();
      policies({ publicationAutoBlog: v });
      await lancer({ action: "publier", verdict: publiable });
      expect(codes(), `${String(v)}`).toContain("relecture_humaine_obligatoire");
    }
  });

  it("un type qui n'est pas du blog garde la relecture obligatoire", async () => {
    policies({ publicationAutoBlog: true });
    reviewFindMock.mockResolvedValue(blog({ type: "comparison" }));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toContain("relecture_humaine_obligatoire");
  });

  it("sans preuve des faits (pas de marqueur) : porte à corriger B07 → retenu, jamais publié", async () => {
    reviewFindMock.mockResolvedValue(blog({ marqueur: false }));
    await lancer(aCorriger("B07"));
    expect(codes()).not.toContain(undefined);
    expect(codes().length).toBeGreaterThan(0);
    expect(rqUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "pending" }) }),
    );
  });

  it("sans preuve des faits, même un défaut de FORME seul (B05) : retenu", async () => {
    reviewFindMock.mockResolvedValue(blog({ marqueur: false }));
    await lancer(aCorriger("B05"));
    expect(codes().length).toBeGreaterThan(0);
    expect(codes()).not.toContain(undefined);
  });

  it("fact-check éteint pour ce type : porte B05 → retenu", async () => {
    process.env.CONTENT_GEN_FACTCHECK_CLAUDE = "false";
    reviewFindMock.mockResolvedValue(blog());
    await lancer(aCorriger("B05"));
    expect(codes().length).toBeGreaterThan(0);
  });

  it("avec preuve des faits : défaut de FORME seul (B05) → pas retenu ; FOND (B01) → retenu", async () => {
    reviewFindMock.mockResolvedValue(blog());
    // C50 : le point final a déjà décidé ; un défaut de forme rend « publier » avec ses notes.
    await lancer({
      action: "publier",
      notesForme: ["B05 : intention déjà prise"],
      verdict: { ...publiable, verdict: "a_corriger", motifs: [{ id: "B05", statut: "echec" }] },
    });
    expect(codes()).not.toContain("porte_a_corriger:B05");
    cgUpdateMock.mockClear();
    await lancer({
      action: "retenir",
      code: "porte_bloque:B01",
      raison: "r",
      verdict: { ...publiable, verdict: "bloque", motifs: [{ id: "B01", statut: "echec" }] },
    });
    expect(codes()).toContain("porte_bloque:B01");
  });

  it("critères FOND de classe dure en échec (B02, B04, B09, B12, B14) → retenu", async () => {
    reviewFindMock.mockResolvedValue(blog());
    for (const id of ["B02", "B04", "B09", "B12", "B14"]) {
      cgUpdateMock.mockClear();
      await lancer(aCorriger(id));
      expect(codes(), id).toContain(`porte_a_corriger:${id}`);
    }
  });

  it("critère non évalué, même de forme (B06 source indisponible) → retenu", async () => {
    reviewFindMock.mockResolvedValue(blog());
    await lancer(aCorriger("B06", "non_evalue"));
    expect(codes()).toContain("porte_a_corriger:B06");
  });

  it("contrôle de doublon rejoué sans doublon (B06 resté « non évalué ») : le worker ne retient pas", async () => {
    reviewFindMock.mockResolvedValue(blog());
    const motif = { id: "B06", statut: "non_evalue", raison: "comparaison indisponible" };
    await lancer({
      action: "publier",
      verdict: { ...publiable, verdict: "a_corriger", motifs: [motif], criteres: [motif] },
    });
    for (const refus of ["plan365_auto_porte_non_evalue", "porte_doublon_non_controle"]) {
      expect(codes()).not.toContain(refus);
    }
    cgUpdateMock.mockClear();
    await lancer({ action: "retenir", code: "porte_doublon_sujet", raison: "r" });
    expect(codes()).toContain("porte_doublon_sujet");
  });

  it("article du plan 365 de type blog, plan éteint : retenu (l'arrêt du plan vaut toujours)", async () => {
    planAllumeMock.mockResolvedValue(false);
    reviewFindMock.mockResolvedValue(blog({ plan: true }));
    await lancer({ action: "publier", verdict: publiable });
    expect(codes()).toEqual(["plan365_auto_plan_eteint"]);
  });

  it("formule refusée de TON : avertissement ; promesse ou formule chiffrée : retenu", async () => {
    const r = blog();
    r.job.outputJsonRaw = {
      ...(r.job.outputJsonRaw as object),
      title: "Le patron et l'IA",
      bodyHtml: "<p>Un texte simple.</p>",
    } as never;
    reviewFindMock.mockResolvedValue(r);
    logStepMock.mockClear();
    await lancer({ action: "publier", verdict: publiable });
    // Formule de ton : avertissement au journal, la publication poursuit (la suite de la simulation de
    // base s'arrête plus loin, sans lien avec la doctrine).
    expect(
      logStepMock.mock.calls.some((c) =>
        String(c[2]).startsWith("Avertissement : formule refusée"),
      ),
    ).toBe(true);
    for (const titre of ["L'IA vous sauve", "De 0 à 236 collaborateurs"]) {
      cgUpdateMock.mockClear();
      const r2 = blog();
      r2.job.outputJsonRaw = {
        ...(r2.job.outputJsonRaw as object),
        title: titre,
        bodyHtml: "<p>Un texte simple.</p>",
      } as never;
      reviewFindMock.mockResolvedValue(r2);
      await lancer({ action: "publier", verdict: publiable });
      expect(codes().length, titre).toBeGreaterThan(0);
    }
  });
});

// ─── Le texte publié est le texte jugé (porte « à blanc », lot A) ─────────────────────────────

describe("content-publish-worker — texte publié = texte jugé", () => {
  const appliquerMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    cgUpdateMock.mockClear();
    rqUpdateMock.mockClear();
    readConfigMock.mockReset();
    readConfigMock.mockImplementation(async (_k: string, def: unknown) => def);
    redisIncrMock.mockResolvedValue(1);
    process.env.MAX_PUBLISH_PER_DAY = "30";
    process.env.CONTENT_PORTE_QUALITE = "true";
    appliquerMock.mockReset();
    appliquerMock.mockResolvedValue({
      action: "retenir",
      code: "porte_a_corriger:B07",
      raison: "r",
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    delete process.env.CONTENT_PORTE_QUALITE;
  });

  it("le corps retouché (paragraphe « Pour aller plus loin ») est réassigné dans la sortie ET jugé", async () => {
    const r = review("will");
    r.job.contentType = "blog_from_rss";
    r.job.outputJsonRaw = {
      title: "Titre",
      slug: "titre",
      bodyHtml: "<p>Un texte sans aucun lien interne.</p>",
      metaDescription: "Une méta.",
    } as never;
    reviewFindMock.mockResolvedValue(r);
    vi.resetModules();
    vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
      appliquerPointFinalPorte: appliquerMock,
    }));
    await (await getProcessor())(JOB).catch(() => undefined);

    expect(appliquerMock).toHaveBeenCalledTimes(1);
    const jugee = appliquerMock.mock.calls[0]![2] as { bodyHtml: string };
    const publiee = r.job.outputJsonRaw as unknown as { bodyHtml: string };
    expect(jugee.bodyHtml).toContain("Pour aller plus loin");
    expect(publiee.bodyHtml).toBe(jugee.bodyHtml);
  });

  async function lancerAvec(issue: unknown) {
    const r = review("will");
    r.job.contentType = "blog_from_rss";
    r.job.outputJsonRaw = {
      title: "Titre",
      slug: "titre",
      bodyHtml: "<p>Un texte.</p>",
    } as never;
    reviewFindMock.mockResolvedValue(r);
    appliquerMock.mockResolvedValue(issue);
    revalidateMock.mockClear();
    vi.resetModules();
    vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
      appliquerPointFinalPorte: appliquerMock,
    }));
    await (await getProcessor())(JOB).catch(() => undefined);
  }
  const appelsPastille = () =>
    revalidateMock.mock.calls.filter((c) =>
      ((c[0] as { tags?: string[] }).tags ?? []).includes("console-contenus:compteurs"),
    );

  it("fiche retenue par la porte : la pastille « À relire » est rafraîchie APRÈS l'écriture de la fiche", async () => {
    await lancerAvec({ action: "retenir", code: "porte_a_corriger:B07", raison: "B07 : x" });
    const pending = rqUpdateMock.mock.calls.findIndex(
      (c) => (c[0] as { data: { status?: string } }).data.status === "pending",
    );
    expect(pending).toBeGreaterThanOrEqual(0);
    const appels = appelsPastille();
    expect(appels).toHaveLength(1);
    expect(appels[0]![0]).toEqual({ tags: ["console-contenus:compteurs"], purgeEdge: false });
    expect(revalidateMock.mock.invocationCallOrder[0]!).toBeGreaterThan(
      rqUpdateMock.mock.invocationCallOrder[pending]!,
    );
  });

  it("publication qui passe la porte : aucune invalidation de la pastille", async () => {
    await lancerAvec({ action: "inerte" });
    expect(appelsPastille()).toHaveLength(0);
  });
});

// ─── Défauts 1, 2, 6 et 8 : ce qui garde un article approuvé automatiquement ─────────────────────

describe("content-publish-worker — article approuvé automatiquement, pas encore en ligne", () => {
  const ENV_AUTO: Record<string, string> = {
    CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
    CONTENT_GEN_FACTCHECK_CLAUDE: "true",
    CONTENT_GEN_BLOG_CLAUDE: "true",
    CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
  };
  const LEVEE = { publicationSansRelectureAutorisee: true, factoryAutoPublishAllBlogTypes: true };
  const verdict = (criteres: ReadonlyArray<{ id: string; statut: string }>) => ({
    action: "publier",
    verdict: {
      verdict: "publiable",
      note: 100,
      seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
      motifs: [],
      criteres,
    },
  });
  const PORTE_OK = verdict([{ id: "B01", statut: "ok" }]);
  const porteMock = vi.fn();
  /** La question fermée au vérificateur : par défaut « il ne reste rien ». */
  const questionMock = vi.fn();
  const codes = () =>
    cgUpdateMock.mock.calls.map(
      (c) => (c[0] as { data: { errorMessage?: string } }).data.errorMessage,
    );
  const notes = () =>
    rqUpdateMock.mock.calls
      .map((c) => (c[0] as { data: { reviewNotes?: string } }).data.reviewNotes ?? "")
      .join("\n");

  interface Cas {
    readonly plan?: boolean;
    readonly par?: string | null;
    readonly html?: string;
    readonly chaine?: Record<string, unknown>;
    readonly politiques?: Record<string, unknown>;
    readonly porte?: unknown;
    /** Sortie déjà écrite sur le job par une tentative précédente. */
    readonly memoire?: Record<string, unknown> | undefined;
    readonly motCle?: string;
  }
  /** Joue la publication ; rend vrai si l'article a atteint la porte sans être gardé ensuite. */
  async function publier(cas: Cas): Promise<boolean> {
    const r = review(cas.par ?? null);
    if (cas.plan === false) r.job.inputPayload = { title: "Titre" } as never;
    r.job.outputJsonRaw = {
      title: "Titre",
      slug: "titre",
      body: "x",
      bodyHtml: cas.html ?? "<p>Commencez par une seule tâche.</p>",
      factCheckClaudePasse: true,
      ...(cas.motCle ? { primaryKeyword: cas.motCle } : {}),
      ...(cas.chaine ? { chaine: cas.chaine } : {}),
      ...(cas.memoire
        ? { questionFinaleSansRelecture: cas.memoire["questionFinaleSansRelecture"] }
        : {}),
    } as never;
    reviewFindMock.mockResolvedValue(r);
    readConfigMock.mockImplementation(async (k: string, def: unknown) =>
      k === "policies" ? (cas.politiques ?? LEVEE) : def,
    );
    porteMock.mockReset();
    porteMock.mockResolvedValue(cas.porte ?? PORTE_OK);
    cgUpdateMock.mockClear();
    rqUpdateMock.mockClear();
    vi.resetModules();
    vi.doMock("@/server/content-gen/porte-qualite-point-final-io", () => ({
      appliquerPointFinalPorte: porteMock,
    }));
    if (cas.motCle) {
      vi.doMock("@/server/content-gen/porte-qualite-contexte-reel-io", async (original) => ({
        ...(await original<object>()),
        declarerIntentionReelle: intentionMock.declarer,
        libererIntentionReelle: intentionMock.liberer,
      }));
    }
    vi.doMock("@/server/content-gen/fact-check/verificateur-deux-phases", async (original) => ({
      ...(await original<
        typeof import("@/server/content-gen/fact-check/verificateur-deux-phases")
      >()),
      poserQuestionAuVerificateur: questionMock,
    }));
    // La suite de la publication n'est pas simulée : elle peut lever, ce n'est pas le sujet.
    vi.doMock("@/server/content-gen/publication/adresse-prise", () => ({
      adresseEstPrise: vi.fn().mockResolvedValue(false),
    }));
    await (await getProcessor())(JOB).catch(() => undefined);
    const garde = cgUpdateMock.mock.calls.some(
      (c) => (c[0] as { data: { status?: string } }).data.status === "needs_review",
    );
    return porteMock.mock.calls.length > 0 && !garde;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T09:00:00.000Z"));
    reviewFindMock.mockReset();
    readConfigMock.mockReset();
    etatLecture.impossible = false;
    redisIncrMock.mockResolvedValue(1);
    planAllumeMock.mockReset();
    planAllumeMock.mockResolvedValue(true);
    process.env.MAX_PUBLISH_PER_DAY = "30";
    Object.assign(process.env, ENV_AUTO);
    questionMock.mockReset();
    questionMock.mockResolvedValue('{"reste": false}');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("@/server/content-gen/porte-qualite-point-final-io");
    vi.doUnmock("@/server/content-gen/fact-check/verificateur-deux-phases");
    vi.doUnmock("@/server/content-gen/publication/adresse-prise");
    for (const k of Object.keys(ENV_AUTO)) delete process.env[k];
  });

  describe("question fermée au vérificateur avant une publication sans relecture", () => {
    it("« il ne reste rien » : l'article part, question posée une fois sur le texte entier", async () => {
      const html = "<p>Commencez par une seule tâche, puis mesurez.</p>";
      expect(await publier({ html })).toBe(true);
      expect(questionMock).toHaveBeenCalledTimes(1);
      const demande = questionMock.mock.calls[0]![0] as { user: string; jobId: string };
      expect(demande.jobId).toBe("cg-1");
      expect(demande.user).toContain("Titre");
      expect(demande.user).toContain("Commencez par une seule tâche");
    });

    it.each([
      ["oui", '{"reste": true, "phrases": ["Une phrase douteuse."]}', "Une phrase douteuse."],
      ["absente", "", "illisible"],
      ["illisible", "Je ne vois rien de gênant.", "illisible"],
      ["« non » suivi d'une phrase", '{"reste": false, "phrases": ["x"]}', "illisible"],
    ])("réponse %s : gardé à relire, avec le motif", async (_n, reponse, attendu) => {
      questionMock.mockResolvedValue(reponse);
      expect(await publier({})).toBe(false);
      expect(codes()).toEqual(["question_finale"]);
      expect(notes()).toContain(attendu);
    });

    it.each(["plafond_appel : appel refusé avant dépense", "API Anthropic : HTTP 529"])(
      "vérificateur en erreur ou plafond atteint (%s) : gardé à relire",
      async (message) => {
        questionMock.mockRejectedValue(new Error(message));
        expect(await publier({})).toBe(false);
        expect(codes()).toEqual(["question_finale"]);
        expect(notes()).toContain(message);
      },
    );

    it.each([
      ["relecture obligatoire (réglages d'aujourd'hui)", {}],
      ["relecture remise", { politiques: { ...LEVEE, publicationSansRelectureAutorisee: false } }],
    ])("%s : aucun appel", async (_n, cas) => {
      await publier({ politiques: {}, ...cas });
      expect(questionMock).not.toHaveBeenCalled();
    });

    it("approuvé par une personne : aucun appel, rien ne bloque", async () => {
      questionMock.mockResolvedValue('{"reste": true}');
      expect(await publier({ par: "will" })).toBe(true);
      expect(questionMock).not.toHaveBeenCalled();
    });

    it("approuvé par une personne pendant la question : pas retenu, sa décision reste", async () => {
      // La personne signe pendant que le vérificateur répond.
      questionMock.mockImplementation(async () => {
        const signee = review("will");
        signee.job.inputPayload = { title: "Titre" } as never;
        signee.job.outputJsonRaw = {
          title: "Titre",
          slug: "titre",
          body: "x",
          bodyHtml: "<p>Commencez par une seule tâche.</p>",
          factCheckClaudePasse: true,
        } as never;
        reviewFindMock.mockResolvedValue(signee);
        rqRetenueMock.mockResolvedValueOnce({ count: 0 });
        return '{"reste": true, "phrases": ["p"]}';
      });
      expect(await publier({ plan: false })).toBe(true);
      expect(questionMock).toHaveBeenCalledTimes(1);
      expect(codes()).not.toContain("question_finale");
      // La fiche n'est ni remise à relire ni réécrite dans son statut.
      expect(
        rqUpdateMock.mock.calls.filter((c) => (c[0] as { data: { status?: string } }).data.status),
      ).toEqual([]);
      expect(rqRetenueMock.mock.calls.at(-1)![0]).toMatchObject({
        where: { reviewedBy: null },
      });
    });

    it("écarté par une personne pendant la question : rien n'est réécrit", async () => {
      questionMock.mockImplementation(async () => {
        reviewFindMock.mockResolvedValue({ ...review("will"), status: "rejected" });
        rqRetenueMock.mockResolvedValueOnce({ count: 0 });
        return '{"reste": true}';
      });
      await publier({});
      expect(codes()).not.toContain("question_finale");
      // La fiche n'est ni remise à relire ni réécrite dans son statut.
      expect(
        rqUpdateMock.mock.calls.filter((c) => (c[0] as { data: { status?: string } }).data.status),
      ).toEqual([]);
    });

    it("écarté par une personne pendant la question : le mot-clé réservé est rendu", async () => {
      process.env.CONTENT_PORTE_QUALITE = "true";
      intentionMock.declarer.mockResolvedValue({ issue: "declaree", cle: "mot cle" });
      intentionMock.liberer.mockReset();
      questionMock.mockImplementation(async () => {
        reviewFindMock.mockResolvedValue({ ...review("will"), status: "rejected" });
        rqRetenueMock.mockResolvedValueOnce({ count: 0 });
        return '{"reste": true}';
      });
      await publier({ memoire: undefined, motCle: "mot clé" });
      delete process.env.CONTENT_PORTE_QUALITE;
      expect(codes()).not.toContain("question_finale");
      expect(intentionMock.liberer).toHaveBeenCalledWith("cg-1", "mot cle");
    });

    it("retenu par la question : le mot-clé réservé juste avant est rendu", async () => {
      process.env.CONTENT_PORTE_QUALITE = "true";
      intentionMock.declarer.mockResolvedValue({ issue: "declaree", cle: "mot cle" });
      intentionMock.liberer.mockReset();
      questionMock.mockResolvedValue('{"reste": true}');
      await publier({ memoire: undefined, motCle: "mot clé" });
      delete process.env.CONTENT_PORTE_QUALITE;
      expect(codes()).toContain("question_finale");
      expect(intentionMock.liberer).toHaveBeenCalledWith("cg-1", "mot cle");
    });

    it("verdict gardé sur le job : le même texte n'est pas repayé, un autre texte l'est", async () => {
      questionMock.mockResolvedValue('{"reste": true, "phrases": ["p"]}');
      const sortie = () => ({
        title: "Titre",
        slug: "titre",
        body: "x",
        bodyHtml: "<p>Commencez par une seule tâche.</p>",
        factCheckClaudePasse: true,
      });
      jobFindMock.mockResolvedValue({ outputJsonRaw: sortie() });
      expect(await publier({})).toBe(false);
      const ecrit = cgUpdateMock.mock.calls
        .map((c) => (c[0] as { data: { outputJsonRaw?: Record<string, unknown> } }).data)
        .find((d) => d.outputJsonRaw)?.outputJsonRaw;
      expect(ecrit?.["questionFinaleSansRelecture"]).toMatchObject({ reste: true });
      questionMock.mockClear();
      expect(await publier({ memoire: ecrit })).toBe(false);
      expect(questionMock).not.toHaveBeenCalled();
      expect(codes()).toContain("question_finale");
      expect(await publier({ memoire: ecrit, html: "<p>Un autre texte.</p>" })).toBe(false);
      expect(questionMock).toHaveBeenCalledTimes(1);
      jobFindMock.mockReset();
    });
  });

  describe("relecture remise dans la console (défaut 6)", () => {
    const REMISE = {
      ...LEVEE,
      publicationAutoBlog: true,
      publicationSansRelectureAutorisee: false,
    };
    it.each([
      ["titre 2027", { plan: true }],
      ["article du blog", { plan: false }],
    ])("%s approuvé automatiquement : revient à relire, avec le motif", async (_n, cas) => {
      expect(await publier({ ...cas, politiques: REMISE })).toBe(false);
      expect(codes()).toEqual(["relecture_humaine_obligatoire"]);
      expect(notes()).toContain("approuvé automatiquement");
    });
    it.each([true, false])(
      "approuvé par une personne (plan : %s) : part toujours",
      async (plan) => {
        expect(await publier({ plan, par: "will", politiques: REMISE })).toBe(true);
      },
    );
    it("relecture levée : l'article sain part, comme avant", async () => {
      expect(await publier({ plan: true })).toBe(true);
      expect(await publier({ plan: false })).toBe(true);
    });
  });

  describe("promesse ou client nommé sans preuve (défauts 1 et 2)", () => {
    const PROMESSE =
      "<p>Votre chiffre d'affaires va doubler en trois mois, c'est garanti, sinon vous êtes remboursé.</p>";
    const CLIENT =
      "<p>La société Duval, à Lyon, a récupéré deux jours par semaine grâce à cette méthode.</p>";
    it.each([
      ["promesse, titre 2027", PROMESSE, true],
      ["promesse, campagne", PROMESSE, false],
      ["client nommé, titre 2027", CLIENT, true],
      ["client nommé, campagne", CLIENT, false],
    ])("%s : gardé à relire, la phrase est citée", async (_n, html, plan) => {
      expect(await publier({ html, plan })).toBe(false);
      expect(codes()).toEqual(["phrase_sans_preuve"]);
      expect(notes()).toContain("article gardé à relire");
      expect(notes()).toContain(html.replace(/<[^>]+>/g, ""));
    });
    it.each([PROMESSE, CLIENT])("approuvé par une personne : rien ne bloque", async (html) => {
      expect(await publier({ html, par: "will" })).toBe(true);
    });
  });

  describe("titres 2027 de la nouvelle chaîne (défaut 8)", () => {
    const PROPRE = { issue: "a_relire", relectureObligatoire: true, sansReserve: true };
    const ALLUME = { ...LEVEE, publicationAutoChaine: true };
    it("réglage éteint : tout reste à relire, même un article sans réserve", async () => {
      expect(await publier({ chaine: PROPRE })).toBe(false);
      expect(codes()).toEqual(["relecture_humaine_obligatoire"]);
    });
    it("allumé : l'article sans réserve part", async () => {
      expect(await publier({ chaine: PROPRE, politiques: ALLUME })).toBe(true);
    });
    it("allumé : défaut de fond, doute noté ou preuve absente restent à relire", async () => {
      for (const chaine of [
        { issue: "a_relire", relectureObligatoire: true },
        { ...PROPRE, corrections: [{ nature: "doute", probleme: "x" }] },
      ]) {
        expect(await publier({ chaine, politiques: ALLUME })).toBe(false);
      }
    });
    it("allumé : un contrôle non évalué à la mise en ligne, même de forme, garde l'article", async () => {
      const porte = verdict([
        { id: "B01", statut: "ok" },
        { id: "B13", statut: "non_evalue" },
      ]);
      expect(await publier({ chaine: PROPRE, politiques: ALLUME, porte })).toBe(false);
      expect(codes()).toEqual(["plan365_auto_porte_non_evalue"]);
      // Ancien générateur : ce même contrôle de forme reste une simple note, comme avant.
      expect(await publier({ porte })).toBe(true);
    });
    it("allumé, mais relecture remise ou réglage illisible : à relire", async () => {
      expect(
        await publier({
          chaine: PROPRE,
          politiques: { ...ALLUME, publicationSansRelectureAutorisee: false },
        }),
      ).toBe(false);
      etatLecture.impossible = true;
      expect(await publier({ chaine: PROPRE, politiques: ALLUME })).toBe(false);
    });
    it("allumé : la promesse sans preuve garde aussi l'article de la chaîne", async () => {
      const html = "<p>Vos ventes vont doubler.</p>";
      expect(await publier({ chaine: PROPRE, politiques: ALLUME, html })).toBe(false);
      expect(codes()).toEqual(["phrase_sans_preuve"]);
    });
  });
});
