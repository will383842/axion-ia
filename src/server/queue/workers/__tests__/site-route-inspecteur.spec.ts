// @vitest-environment node
/** Inspecteur de l'explorateur : jamais d'adresse de téléchargement, et un second essai avant de retenir un 5xx. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  traitement: null as null | ((job: unknown) => Promise<void>),
}));
vi.mock("bullmq", () => ({
  Worker: class {
    constructor(_nom: string, traitement: (job: unknown) => Promise<void>) {
      m.traitement = traitement;
    }
    on() {}
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { siteRoute: { findMany: m.findMany, findUnique: m.findUnique, update: m.update } },
}));

import { startSiteRouteInspectorWorker } from "../site-route-inspector-worker";

const appels = vi.fn();
const repondre = (...statuts: number[]) =>
  appels.mockImplementation(async (_u: string, init: { method: string }) => {
    const status = init.method === "HEAD" ? statuts.shift()! : 200;
    return { status, text: async () => "<title>Page</title>" };
  });
const passer = async (data: object = {}) => {
  startSiteRouteInspectorWorker();
  const fin = m.traitement!({ data });
  await vi.runAllTimersAsync();
  await fin;
};
const tetes = () => appels.mock.calls.filter(([, i]) => i.method === "HEAD").length;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("DATABASE_URL", "postgresql://t:t@localhost:5432/t");
  vi.stubGlobal("fetch", appels);
  vi.spyOn(console, "log").mockImplementation(() => {});
  for (const f of [appels, m.findMany, m.findUnique, m.update]) f.mockReset();
  m.update.mockResolvedValue({});
  m.findUnique.mockResolvedValue({
    id: "r1",
    pathPattern: "/fr/x",
    pathRendered: "/fr/x",
    visibility: "public",
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("mention IA signalée absente", () => {
  it("la page est relue dès le passage suivant, sans attendre sept jours", async () => {
    const article = { id: "a1", pathRendered: "/fr/blog/a", pathPattern: "/fr/blog/[slug]" };
    m.findMany.mockResolvedValueOnce([article]).mockResolvedValueOnce([]);
    repondre(200);
    await passer();
    expect(m.findMany.mock.calls[0]![0].where).toMatchObject({
      hasAiDisclaimer: false,
      sourceDbTable: "articles",
    });
    expect(m.findMany.mock.calls[0]![0].where.OR).toBeUndefined();
    expect(m.findMany.mock.calls[1]![0]).toMatchObject({
      where: { id: { notIn: ["a1"] } },
      take: 499,
    });
    expect(tetes()).toBe(1);
  });
});

describe("téléchargement de la galerie", () => {
  it("le passage complet ne le demande pas à la base", async () => {
    m.findMany.mockResolvedValue([]);
    await passer();
    expect(m.findMany.mock.calls[0]![0].where.NOT).toEqual({
      pathPattern: { endsWith: "/telecharger" },
    });
  });

  it("une inspection à la demande ne le lit pas", async () => {
    m.findUnique.mockResolvedValue({
      id: "r1",
      pathPattern: "/fr/galerie/[slug]/telecharger",
      pathRendered: "/fr/galerie/photo-a/telecharger",
      visibility: "public",
    });
    await passer({ siteRouteId: "r1" });
    expect(appels).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });
});

describe("second essai avant de retenir un 5xx", () => {
  it.each([
    ["503 passager : la page est lue normalement", [503, 200], 200, "live", 2],
    ["503 confirmé : retenu", [503, 502], 502, "error", 2],
    ["404 : retenu du premier coup", [404], 404, "not_found", 1],
  ])("%s", async (_n, statuts, httpStatus, status, essais) => {
    repondre(...statuts);
    await passer({ siteRouteId: "r1" });
    expect(tetes()).toBe(essais);
    expect(m.update).toHaveBeenCalledTimes(1);
    expect(m.update.mock.calls[0]![0].data).toMatchObject({ httpStatus, status });
  });
});
