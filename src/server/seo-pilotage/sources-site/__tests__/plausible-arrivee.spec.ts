import { describe, expect, it, vi } from "vitest";

import { agregerPagesArrivee, lirePagesArrivee28j, pagesArriveeDeLInstantane } from "../plausible";
import { CLE_INSTANTANE_SOURCES_SITE, tacheSourcesSite } from "../tache";

const reponse = (corps: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 500, json: async () => corps }) as unknown as Response;
const ENV = { PLAUSIBLE_API_KEY: "secret-xyz", PLAUSIBLE_SITE_ID: "site" };

describe("agregerPagesArrivee : entry_page × source × referrer, direct compris", () => {
  const lignes = [
    { dimensions: ["/fr/a?x=1", "Google", ""], metrics: [4] },
    { dimensions: ["/fr/a", "Direct / None", ""], metrics: [3] },
    { dimensions: ["/fr/a", "ChatGPT", "chatgpt.com"], metrics: [2] },
    { dimensions: ["/fr/a", "Facebook", "facebook.com"], metrics: [5] },
    { dimensions: ["/fr/b", "Bing", ""], metrics: [1] },
    { dimensions: ["", "Google", ""], metrics: [9] },
  ];
  it("ventile par canal et garde le chemin seul, trié par visites", () => {
    const p = agregerPagesArrivee(lignes, null);
    expect(p[0]).toMatchObject({
      page: "/fr/a",
      google: 4,
      bing: 0,
      ia: 2,
      direct: 3,
      autres: 5,
      total: 14,
      versAppel: null,
    });
    expect(p[1]).toMatchObject({ page: "/fr/b", bing: 1, total: 1 });
    expect(p).toHaveLength(2);
  });
  it("passages vers /appel : 0 réel quand la requête a répondu sans cette page", () => {
    const p = agregerPagesArrivee(lignes, new Map([["/fr/a", 6]]));
    expect(p[0]!.versAppel).toBe(6);
    expect(p[1]!.versAppel).toBe(0);
  });
});

describe("lirePagesArrivee28j : deux requêtes 28 jours", () => {
  it("clé absente → indisponible, sans appel réseau", async () => {
    const appel = vi.fn();
    expect(await lirePagesArrivee28j({}, appel)).toEqual({
      statut: "indisponible",
      raison: "plausible_non_configure",
    });
    expect(appel).not.toHaveBeenCalled();
  });
  it("requête 1 : 28d, visit:entry_page × visit:source × visit:referrer, SANS filtre ; requête 2 : visitors filtrée event:page is /fr/appel", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(
        reponse({ results: [{ dimensions: ["/fr/a", "Google", ""], metrics: [4] }] }),
      )
      .mockResolvedValueOnce(reponse({ results: [{ dimensions: ["/fr/a"], metrics: [2] }] }));
    const r = await lirePagesArrivee28j(ENV, appel);
    const c1 = JSON.parse(appel.mock.calls[0]![1].body);
    const c2 = JSON.parse(appel.mock.calls[1]![1].body);
    expect(c1).toMatchObject({
      date_range: "28d",
      metrics: ["visits"],
      dimensions: ["visit:entry_page", "visit:source", "visit:referrer"],
    });
    expect(c1.filters).toBeUndefined();
    expect(c2).toMatchObject({
      date_range: "28d",
      metrics: ["visitors"],
      dimensions: ["visit:entry_page"],
      filters: [["is", "event:page", ["/fr/appel"]]],
    });
    expect(appel.mock.calls[0]![0]).toBe("https://plausible.axion-ia.com/api/v2/query");
    expect(r).toMatchObject({ statut: "ok", pages: [{ page: "/fr/a", google: 4, versAppel: 2 }] });
  });
  it("la requête 2 en échec : les arrivées restent, versAppel est null (jamais 0)", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(
        reponse({ results: [{ dimensions: ["/fr/a", "Google", ""], metrics: [4] }] }),
      )
      .mockResolvedValueOnce(reponse({}, false));
    const r = await lirePagesArrivee28j(ENV, appel);
    expect(r).toMatchObject({ statut: "ok", pages: [{ page: "/fr/a", versAppel: null }] });
  });
  it("tronque : faux sous la limite, vrai à 1000 lignes reçues ou au-delà de 200 pages distinctes", async () => {
    const lignesDe = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        dimensions: [`/fr/p${i}`, "Google", ""],
        metrics: [1],
      }));
    const lire = async (n: number) =>
      lirePagesArrivee28j(
        ENV,
        vi
          .fn()
          .mockResolvedValueOnce(reponse({ results: lignesDe(n) }))
          .mockResolvedValueOnce(reponse({ results: [] })),
      );
    expect(await lire(10)).toMatchObject({ statut: "ok", tronque: false });
    expect(await lire(201)).toMatchObject({ tronque: true });
    expect(await lire(1000)).toMatchObject({ tronque: true });
  });
  it("la requête 1 en échec → indisponible, sans clé ni URL dans le motif", async () => {
    const r = await lirePagesArrivee28j(ENV, async () => {
      throw new Error("secret-xyz https://x");
    });
    expect(r).toEqual({ statut: "indisponible", raison: "plausible_injoignable" });
  });
});

describe("l'instantané et son ancienne forme", () => {
  it("un ancien instantané (sans pagesArrivee28j) → indisponible, jamais 0 ni liste vide", () => {
    expect(pagesArriveeDeLInstantane({ calculeLe: "x", plausible: {}, sentry: {} })).toEqual({
      statut: "indisponible",
      raison: "instantane_ancien",
    });
    expect(pagesArriveeDeLInstantane(null)).toEqual({
      statut: "indisponible",
      raison: "instantane_ancien",
    });
  });
  it("un instantané récent rend ce qu'il porte", () => {
    const p = { statut: "ok", pages: [] };
    expect(pagesArriveeDeLInstantane({ pagesArrivee28j: p })).toEqual(p);
  });
  it("la tâche écrit pagesArrivee28j dans le MÊME instantané (même clé)", async () => {
    vi.stubEnv("SOURCES_SITE_ENABLED", "true");
    vi.stubEnv("PLAUSIBLE_API_KEY", "");
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = {
      gscPageJour: { groupBy: vi.fn().mockResolvedValue([]) },
      contentGenConfig: { upsert },
      seoModification: { findMany: vi.fn().mockResolvedValue([]) },
    };
    await tacheSourcesSite({ prisma: prisma as never });
    vi.unstubAllEnvs();
    const arg = upsert.mock.calls[0]![0];
    expect(arg.where.key).toBe(CLE_INSTANTANE_SOURCES_SITE);
    expect(arg.create.value.pagesArrivee28j).toEqual({
      statut: "indisponible",
      raison: "plausible_non_configure",
    });
  });
});
