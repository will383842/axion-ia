/**
 * F143 — le worker de veille écarte les doublons de SUJET avant de créer un job.
 *
 * Intégration : le vrai module de décision et le vrai journal ; simulés seulement Prisma, Redis,
 * BullMQ, le flux, les réglages (en mémoire) et Voyage. Aucun appel payant.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const H = {
  jobs: [] as Array<{
    id: string;
    status: string;
    inputPayload: Record<string, unknown>;
    outputJsonRaw: null;
  }>,
  config: new Map<string, unknown>(),
  items: [] as unknown[],
  processor: null as ((job: Job) => Promise<void>) | null,
};

const { createMock, embedMock, queueAddMock, persistMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  embedMock: vi.fn(),
  queueAddMock: vi.fn().mockResolvedValue({ id: "q" }),
  persistMock: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Queue: vi.fn(() => ({ add: queueAddMock, close: vi.fn() })),
  Worker: vi.fn((_n: string, fn: (job: Job) => Promise<void>) => {
    H.processor = fn;
    return { on: vi.fn(), close: vi.fn() };
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      create: createMock,
      findMany: vi.fn(async (args: { select?: Record<string, boolean> }) =>
        args.select?.["status"] ? H.jobs.map((j) => ({ ...j })) : [],
      ),
    },
    rssSource: { findMany: vi.fn().mockResolvedValue([]), update: vi.fn() },
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn().mockResolvedValue("OK"),
    get: vi.fn().mockResolvedValue("jeton"),
    del: vi.fn(),
  },
}));
vi.mock("@/lib/ssrf-safe-fetch", () => ({
  ssrfSafeFetch: vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "<rss/>" }),
}));
vi.mock("@/server/queue/lib/feed-parser", () => ({ parseFeed: () => H.items }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/knowledge/embeddings", () => ({ generateEmbedding: embedMock }));
vi.mock("@/server/content-gen/lib/couts-tiers", () => ({ inscrireCoutEmbedding: vi.fn() }));

const SOURCE = {
  url: "https://flux.example.com/rss",
  name: "Flux A",
  tags: ["ia"],
  pollIntervalMin: 60,
  autoPublish: false,
  enabled: true,
};
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (k: string, d: unknown) => {
    if (k === "kill_switch") return { active: false };
    if (k === "rss_sources") return [SOURCE];
    return H.config.has(k) ? H.config.get(k) : d;
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: async (k: string, d: unknown) =>
    H.config.has(k) ? H.config.get(k) : d,
  persistContentGenConfig: persistMock,
}));

const heure = 3_600_000;
function item(id: string, titre: string, resume: string, ageH: number) {
  return {
    id,
    title: titre,
    link: `https://site-${id}.example.com/a`,
    summary: resume,
    published: new Date(Date.now() - ageH * heure),
  };
}
const SEVII_A = item(
  "a",
  "IA — obligation PME : agents de cyberdéfense lancés par Sevii",
  "Selon Sevii, les agents protègent les PME.",
  3,
);
const SEVII_B = item(
  "b",
  "IA — obligation PME : Sevii dévoile ses agents de cyberdéfense",
  "Annonce de Sevii pour les PME.",
  2,
);
const AUTRE = item(
  "c",
  "IA — obligation PME : nouvelle aide régionale pour la formation",
  "Un dispositif accessible aux dirigeants.",
  5,
);

function vecteurDe(texte: string): number[] {
  if (texte.includes("lancés par Sevii")) return [1, 0];
  if (texte.includes("dévoile")) return [0.8, 0.6];
  return [0, 1];
}

async function passage(): Promise<void> {
  vi.resetModules();
  H.processor = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-rss-fetch-worker");
  mod.startRssFetchWorker();
  await H.processor!({ data: { trigger: "cron" }, id: "j" } as unknown as Job);
}

const titresCrees = () => H.jobs.map((j) => (j.inputPayload as { rssTitle: string }).rssTitle);
const journal = () =>
  (H.config.get("rss_doublons_ecartes") ?? []) as Array<Record<string, unknown>>;

beforeEach(() => {
  vi.clearAllMocks();
  H.jobs = [];
  H.config = new Map();
  H.items = [];
  let n = 0;
  createMock.mockImplementation(async (a: { data: { inputPayload: Record<string, unknown> } }) => {
    const id = `cg-${++n}`;
    H.jobs.push({ id, status: "queued", inputPayload: a.data.inputPayload, outputJsonRaw: null });
    return { id };
  });
  persistMock.mockImplementation(async (k: string, v: unknown) => {
    H.config.set(k, v);
  });
  embedMock.mockImplementation(async (texte: string) => {
    const v = vecteurDe(texte);
    return {
      embedding: v,
      model: "voyage-3",
      modelVersion: "2026-06",
      dimensionality: 2,
      tokensUsed: 10,
    };
  });
});

describe("veille RSS — doublons de sujet (F143)", () => {
  it("2 items Sevii dans le même passage → 1 enfilé, 1 vu et journalisé", async () => {
    H.items = [SEVII_B, SEVII_A];
    await passage();
    expect(titresCrees()).toHaveLength(1);
    expect(queueAddMock).toHaveBeenCalledTimes(1);
    const vus = H.config.get("rss_items_seen") as string[];
    expect(vus).toHaveLength(2);
    expect(journal()).toHaveLength(1);
    expect(journal()[0]).toMatchObject({ regle: "meme_acteur", degrade: false });
    // Le retenu porte sa clé de sujet.
    const cle = (H.jobs[0]!.inputPayload as { sujetCle?: { emb: string | null } }).sujetCle;
    expect(cle?.emb).toEqual(expect.any(String));
  });

  it("item Sevii J+1 contre un job en needs_review → écarté, sans job", async () => {
    H.items = [SEVII_A];
    await passage(); // crée le job (queued), qu'on passe en needs_review
    H.jobs[0]!.status = "needs_review";
    H.items = [SEVII_B];
    await passage();
    expect(H.jobs).toHaveLength(1);
    expect(journal()).toHaveLength(1);
    expect(journal()[0]?.["avecId"]).toBe("cg-1");
  });

  it("un doublon ne consomme pas le budget : l'item suivant est enfilé", async () => {
    H.items = [SEVII_A];
    await passage();
    H.jobs[0]!.status = "cancelled";
    H.config.set("rss_items_seen", []); // l'item suivant est évalué à neuf
    // Le job du jour compte pour le budget : on le retire de la fenêtre du quota.
    H.jobs[0]!.inputPayload = { ...H.jobs[0]!.inputPayload };
    H.items = [SEVII_B, AUTRE];
    await passage();
    expect(titresCrees()).toContain(AUTRE.title);
    expect(titresCrees()).not.toContain(SEVII_B.title);
    expect(journal()).toHaveLength(1);
  });

  it("rejeu : aucun double enfilage, journal sans doublon", async () => {
    H.items = [SEVII_B, SEVII_A];
    await passage();
    const seen = H.config.get("rss_items_seen");
    const apres1 = { jobs: H.jobs.length, journal: journal().length };
    await passage();
    await passage();
    expect(H.jobs).toHaveLength(apres1.jobs);
    expect(journal()).toHaveLength(apres1.journal);
    expect(H.config.get("rss_items_seen")).toEqual(seen);
  });

  it("Voyage en panne → la veille continue en secours lexical", async () => {
    embedMock.mockRejectedValue(new Error("voyage down"));
    H.items = [SEVII_B, SEVII_A];
    await passage();
    expect(H.jobs).toHaveLength(1);
    expect(journal()).toHaveLength(1);
    expect(journal()[0]).toMatchObject({ regle: "secours_lexical", degrade: true });
    expect((H.jobs[0]!.inputPayload as { sujetCle: { emb: unknown } }).sujetCle.emb).toBeNull();
  });

  it("plafond : au plus 20 vecteurs par passage, le reste en lexical", async () => {
    H.items = Array.from({ length: 30 }, (_, i) =>
      item(
        `z${i}`,
        `IA — obligation PME : sujet distinct numéro ${i}`,
        "Résumé neutre.",
        4 + i / 100,
      ),
    );
    await passage();
    expect(embedMock.mock.calls.length).toBeLessThanOrEqual(20);
    expect(H.jobs).toHaveLength(1);
  });
});
