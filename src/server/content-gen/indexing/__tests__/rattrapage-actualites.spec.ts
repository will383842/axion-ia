// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { lignes, redis } = vi.hoisted(() => {
  let contenu = new Map<string, string>();
  const lignes = {
    get: (k: string) => contenu.get(k),
    set: (k: string, v: string) => contenu.set(k, v),
    vider: () => void (contenu = new Map()),
    retirer: (ks: string[]) =>
      void (contenu = new Map([...contenu].filter(([k]) => !ks.includes(k)))),
    objet: () => Object.fromEntries(contenu),
  };
  return {
    lignes,
    redis: {
      hget: vi.fn(async (_c: string, k: string) => lignes.get(k) ?? null),
      hgetall: vi.fn(async () => lignes.objet()),
      hset: vi.fn(async (_c: string, k: string, v: string) => void lignes.set(k, v)),
      hsetnx: vi.fn(async (_c: string, k: string, v: string) => void lignes.set(k, v)),
      hdel: vi.fn(async (_c: string, ...ks: string[]) => lignes.retirer(ks)),
      expire: vi.fn(async () => 1),
    },
  };
});
vi.mock("@/lib/redis", () => ({ redis }));

import {
  AGE_MAX_MS,
  inscrire,
  lireSignal,
  lireSignaux,
  noterReponses,
  placePourRattrapage,
  reponseBing,
  type Reponse,
} from "../rattrapage-actualites";

const URL_A = "https://axion-ia.com/fr/actualites/a";
const repondre = async (bing: Reponse, indexnow: Reponse, dernier = true) => {
  const avant = await lireSignal(URL_A);
  if (avant) await noterReponses(URL_A, avant, { bing, indexnow }, dernier);
  return lireSignal(URL_A);
};

describe("rattrapage des actualités archivées", () => {
  beforeEach(async () => {
    lignes.vider();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await inscrire([{ url: URL_A, id: "a", slug: "a" }], []);
  });

  it("Yandex accepte, Bing refuse : seul Bing reste à faire, puis plus rien", async () => {
    expect(await repondre("refusee", "acceptee")).toMatchObject({ bing: 1, indexnow: null });
    expect(await repondre("acceptee", "sans-objet")).toBeNull();
  });

  it("cinq refus : abandon ; un quota épuisé ne compte jamais", async () => {
    for (let i = 0; i < 20; i += 1) await repondre("attente", "acceptee");
    expect(await lireSignal(URL_A)).toMatchObject({ bing: 0 });
    for (let i = 0; i < 4; i += 1) await repondre("refusee", "sans-objet");
    expect(await lireSignal(URL_A)).toMatchObject({ bing: 4 });
    expect(await repondre("refusee", "sans-objet")).toBeNull();
  });

  it("la tâche va être relancée d'elle-même : le refus n'est pas compté, l'accord est gardé", async () => {
    expect(await repondre("acceptee", "refusee", false)).toMatchObject({ bing: null, indexnow: 0 });
  });

  it("au-delà de 30 jours, la ligne est retirée", async () => {
    expect((await lireSignaux(Date.now() + AGE_MAX_MS - 1_000))?.size).toBe(1);
    expect((await lireSignaux(Date.now() + AGE_MAX_MS + 1_000))?.size).toBe(0);
    expect(lignes.objet()).toEqual({});
  });

  it("Redis en panne ou muet : jamais d'exception, jamais d'attente sans fin", async () => {
    redis.hsetnx.mockRejectedValueOnce(new Error("OOM"));
    expect(await inscrire([{ url: "u", id: "b", slug: "b" }], [])).toBe(false);
    vi.useFakeTimers();
    redis.hgetall.mockReturnValueOnce(new Promise(() => {}));
    const lecture = lireSignaux();
    await vi.advanceTimersByTimeAsync(2_001);
    expect(await lecture).toBeNull();
    vi.useRealTimers();
  });

  it("lit la réponse de Bing", () => {
    const refus = (statut: number | null, detail: string) => ({
      configured: true,
      failed: 1,
      echecs: [{ statut, detail }],
    });
    expect(reponseBing(refus(400, "You have exceeded your daily url submission quota : 100"))).toBe(
      "attente",
    );
    expect(reponseBing(refus(429, ""))).toBe("attente");
    expect(reponseBing(refus(500, "panne"))).toBe("refusee");
    expect(reponseBing(null)).toBe("refusee");
    expect(reponseBing({ configured: false, failed: 0, echecs: [] })).toBe("sans-objet");
    expect(reponseBing({ configured: true, failed: 0, echecs: [] })).toBe("acceptee");
  });

  it("ne prend que la moitié du quota restant ; quota illisible : pas de limite", () => {
    expect(placePourRattrapage({ dailyQuota: 100, monthlyQuota: 600 }, 20)).toBe(40);
    expect(placePourRattrapage({ dailyQuota: 0, monthlyQuota: 600 }, 0)).toBe(0);
    expect(placePourRattrapage(null, 0)).toBe(Number.POSITIVE_INFINITY);
  });
});
