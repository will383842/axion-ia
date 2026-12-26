/** 558 : le passage du jour survit aux coupures. Même compte d'une suite à l'autre, échec visible sinon. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const inspecter = vi.fn(async (_u: string) => ({
  etat: "ok" as const,
  resultat: { indexStatusResult: { verdict: "PASS" } },
}));
vi.mock("../../adaptateur/axion-server-content-gen-seo-gsc-client", () => ({
  gscInspecterUrlDetaille: inspecter,
}));
vi.mock("../../adaptateur/axion-lib-telegram", () => ({ sendTelegram: vi.fn() }));
const candidats = vi.fn();
vi.mock("../donnees", async (orig) => ({
  ...(await orig<typeof import("../donnees")>()),
  chargerCandidats: candidats,
  accesLignes: () => ({
    derniereLigne: async () => null,
    ecrireLigne: async () => undefined,
    marquerVue: async (c: string) => void vus.push(c),
  }),
}));
vi.mock("../reexploration", () => ({ cheminsEnAttenteReexploration: async () => new Set() }));
vi.mock("../quota", async (orig) => ({
  ...(await orig<typeof import("../quota")>()),
  INTERVALLE_MIN_MS: 0,
  magasinQuotaRedis: () => ({ reserver: async () => 1 }),
}));

const { tacheInspection } = await import("../tache");
const { CLE_PASSAGE_INSPECTION, DEPARTS_MAX_PASSAGE, lirePassage, ouvrirPassage, SEUIL_PROGRES } =
  await import("../passage");
const { APPELS_EN_PARALLELE } = await import("../rotation");
const { codeCauseEchec } = await import("../../ecran/cause-echec");

const vus: string[] = [];
let h: Record<string, string> = {};
const redis = {
  hgetall: async () => ({ ...h }),
  hset: async (_c: string, k: string, v: string) => void (h[k] = v),
  hincrby: async (_c: string, k: string, n: number) =>
    Number((h[k] = String(Number(h[k] ?? 0) + n))),
  del: async (c: string) => {
    expect(c).toBe(CLE_PASSAGE_INSPECTION);
    h = {};
  },
  eval: async () => 1,
};
const T = new Date("2026-12-26T06:00:00Z");
const plus = (min: number) => new Date(T.getTime() + min * 60_000);
const jouer = (jobId: string, maintenant = T, arretApres = Infinity, surProgres = vi.fn()) =>
  tacheInspection({
    prisma: {} as never,
    redis: redis as never,
    maintenant: () => maintenant,
    arretDemande: () => vus.length >= arretApres,
    jobId,
    surProgres,
  });

beforeEach(() => {
  h = {};
  vus.length = 0;
  inspecter.mockClear();
  candidats.mockImplementation(async () =>
    Array.from({ length: 40 }, (_, i) => `/fr/p${i}`)
      .filter((c) => !vus.includes(c))
      .map((chemin) => ({
        chemin,
        modifieLe: null,
        derniereInspection: null,
        impressions14: 0,
        impressionsPrecedentes14: 0,
        noindex: false,
      })),
  );
});

describe("reprise du passage", () => {
  it("coupé puis repris par sa suite : les pages s'ajoutent, aucune n'est refaite", async () => {
    const a = await jouer("repeat:x:1", T, 12);
    expect(a.arret).toBe("arret_worker");
    const b = await jouer("inspection-suite-1", plus(3));
    expect(b).toMatchObject({ arret: "fini", pagesDuPassage: 40 });
    expect(a.inspectees + b.inspectees).toBe(40);
    expect(new Set(vus).size).toBe(40);
    expect(vus).toHaveLength(40);
    expect(lirePassage(h)).toMatchObject({
      debut: T.getTime(),
      departs: 2,
      pages: 40,
      appels: 40,
      fini: true,
    });
  });

  it("les appels déjà pris par le passage réduisent ce qui lui reste", async () => {
    await ouvrirPassage(redis, "repeat:x:1", T);
    h["appels"] = "995";
    const r = await jouer("inspection-suite-1", plus(3));
    expect(r).toMatchObject({ inspectees: 5, arret: "quota_jour" });
  });

  it("job rejoué après la fin du contrôle : rien n'est redemandé à Google", async () => {
    await jouer("repeat:x:1");
    inspecter.mockClear();
    expect(await jouer("repeat:x:1", plus(1))).toMatchObject({ arret: "fini", pagesDuPassage: 40 });
    expect(inspecter).not.toHaveBeenCalled();
  });

  it("le lendemain, ou une suite trop vieille : un passage neuf", async () => {
    await jouer("repeat:x:1", T, 5);
    expect((await ouvrirPassage(redis, "repeat:x:2", plus(24 * 60))).departs).toBe(1);
    // Une suite suit le passage ouvert, sauf s'il date de plus de 20 heures.
    expect((await ouvrirPassage(redis, "inspection-suite-8", plus(25 * 60))).departs).toBe(2);
    expect((await ouvrirPassage(redis, "inspection-suite-9", plus(72 * 60))).departs).toBe(1);
  });

  it("le progrès est signalé une seule fois, au seuil ; jamais avant", async () => {
    const f = vi.fn();
    // Plus que les appels en vol : ceux-ci peuvent finir avant que la page fautive ne tue le worker.
    expect(SEUIL_PROGRES).toBeGreaterThanOrEqual(2 * APPELS_EN_PARALLELE);
    await jouer("repeat:x:1", T, SEUIL_PROGRES - APPELS_EN_PARALLELE, f);
    expect(f).not.toHaveBeenCalled();
    await jouer("inspection-suite-1", plus(1), Infinity, f);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("trop de départs pour un passage : échec, dont l'écran connaît la cause", async () => {
    await ouvrirPassage(redis, "repeat:x:1", T);
    h["departs"] = String(DEPARTS_MAX_PASSAGE);
    const e = await jouer("repeat:x:1", plus(9)).catch((x: Error) => x);
    expect(e).toBeInstanceOf(Error);
    expect(codeCauseEchec((e as Error).message)).toBe("interrompue");
    expect(inspecter).not.toHaveBeenCalled();
  });

  it("hash abîmé : pas un passage", () => {
    expect(lirePassage(null)).toBeNull();
    expect(lirePassage({})).toBeNull();
    expect(lirePassage({ debut: "abc", pages: "3" })).toBeNull();
    expect(lirePassage({ debut: "5", pages: "-1" })?.pages).toBe(0);
  });
});
