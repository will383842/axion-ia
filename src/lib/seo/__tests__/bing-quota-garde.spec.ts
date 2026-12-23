import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planifierEnvoiBing } from "../bing-wmt-quota";
import { submitUrlsToBingDetaille } from "../bing-wmt-submit";

// Stockage en mémoire à la place de `contentGenConfig`.
const memoire = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        memoire.has(a.where.key) ? { value: memoire.get(a.where.key) } : null,
      upsert: async (a: { where: { key: string }; update: { value: unknown } }) =>
        void memoire.set(a.where.key, a.update.value),
    },
  },
}));
beforeEach(() => memoire.clear());

describe("planifierEnvoiBing", () => {
  it("plafond déclaré : alerte à 80 %, arrêt à 90 %", () => {
    const q = { dailyQuota: 30, monthlyQuota: null };
    // 70 déjà consommées sur 100 : 20 passent (90), le reste est retenu, alerte.
    expect(planifierEnvoiBing(50, q, 100)).toEqual({ envoyer: 20, retenues: 30, alerte: true });
    expect(planifierEnvoiBing(5, q, 100)).toEqual({ envoyer: 5, retenues: 0, alerte: false });
    expect(planifierEnvoiBing(10, q, 100).alerte).toBe(true);
    expect(planifierEnvoiBing(1, { dailyQuota: 10, monthlyQuota: null }, 100).envoyer).toBe(0);
  });
  it("sans plafond déclaré : au plus 90 % du restant", () => {
    const q = { dailyQuota: 100, monthlyQuota: null };
    expect(planifierEnvoiBing(200, q, null)).toEqual({ envoyer: 90, retenues: 110, alerte: true });
    expect(planifierEnvoiBing(50, q, null)).toEqual({ envoyer: 50, retenues: 0, alerte: false });
  });
  it("le quota du mois borne aussi ; quota illisible : rien n'est retenu", () => {
    expect(planifierEnvoiBing(50, { dailyQuota: 1000, monthlyQuota: 10 }, null).envoyer).toBe(9);
    expect(planifierEnvoiBing(50, { dailyQuota: null, monthlyQuota: null }, 100)).toEqual({
      envoyer: 50,
      retenues: 0,
      alerte: false,
    });
  });
});

describe("plafond déclaré incohérent", () => {
  it("bien plus haut que le quota réel : on retombe sur la règle du restant", () => {
    const q = { dailyQuota: 100, monthlyQuota: null };
    // Jugé sur plusieurs jours : jamais plus de 100 vus pour un plafond de 10 000.
    const vu = { jour: 100, maxRecent: 100, joursVus: 3 };
    expect(planifierEnvoiBing(50, q, 10_000, vu)).toMatchObject({
      envoyer: 50,
      incoherent: true,
    });
  });
  it("plafond juste, début à 5 : la garde retient tout et l'alerte reste", () => {
    const q = { dailyQuota: 5, monthlyQuota: null };
    const r = planifierEnvoiBing(10, q, 100, { jour: 5, maxRecent: 5, joursVus: 1 });
    expect(r).toEqual({ envoyer: 0, retenues: 10, alerte: true });
    // Des jours précédents où le restant était haut : même conclusion.
    expect(planifierEnvoiBing(10, q, 100, { jour: 5, maxRecent: 100, joursVus: 5 }).envoyer).toBe(
      0,
    );
  });
  it("cohérent et vraiment consommé : l'arrêt à 90 % tient", () => {
    const q = { dailyQuota: 10, monthlyQuota: null };
    expect(planifierEnvoiBing(5, q, 100, { jour: 100 }).envoyer).toBe(0);
  });
});

describe("garde avant SubmitUrlBatch", () => {
  const appels: string[] = [];
  const reponses = (quota: Response) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        appels.push(u.split("?")[0]!.split("/").pop()!);
        return u.includes("GetUrlSubmissionQuota") ? quota : new Response("{}", { status: 200 });
      }),
    );
  const journaux: string[] = [];
  beforeEach(() => {
    appels.length = 0;
    journaux.length = 0;
    vi.stubEnv("BING_WMT_API_KEY", "cle-factice-xyz");
    vi.spyOn(console, "warn").mockImplementation((...a) => void journaux.push(a.join(" ")));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  /** Bing simulé : le restant baisse de ce qui est accepté. */
  const bingSimule = (depart: number) => {
    let restant = depart;
    const etat = { envoyees: 0 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string, i?: RequestInit) => {
        if (u.includes("GetUrlSubmissionQuota")) {
          return Response.json({ d: { DailyQuota: restant, MonthlyQuota: 100_000 } });
        }
        const n = (JSON.parse(String(i?.body)) as { urlList: string[] }).urlList.length;
        restant -= n;
        etat.envoyees += n;
        return new Response("{}", { status: 200 });
      }),
    );
    return etat;
  };
  const ilYA = (j: number) => new Date(Date.now() - j * 86_400_000).toISOString().slice(0, 10);
  const urls = Array.from({ length: 10 }, (_, i) => `https://axion-ia.com/fr/p${i}`);

  it("éteinte : aucun appel de quota", async () => {
    reponses(new Response("{}"));
    await submitUrlsToBingDetaille(urls);
    expect(appels).toEqual(["SubmitUrlBatch"]);
  });
  it("allumée : quota presque épuisé, rien ne part", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    reponses(Response.json({ d: { DailyQuota: 1, MonthlyQuota: 1000 } }));
    const r = await submitUrlsToBingDetaille(urls);
    expect(appels).toEqual(["GetUrlSubmissionQuota"]);
    expect(r).toMatchObject({ submitted: 0, failed: 10 });
    expect(r.echecs[0]?.statut).toBe(429);
    expect(journaux.join(" ")).not.toMatch(/cle-factice|https:/);
  });
  it("allumée : envois unitaires répétés, 90 % du début de journée au plus", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    const bing = bingSimule(100);
    for (let i = 0; i < 120; i++) await submitUrlsToBingDetaille([urls[0]!]);
    expect(bing.envoyees).toBe(90);
  });
  it("allumée : plafond déclaré trop haut, les envois partent et l'incohérence est journalisée", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    vi.stubEnv("BING_QUOTA_PLAFOND_JOUR", "10000");
    memoire.set("seo:bing-quota-debut", { vus: { [ilYA(1)]: 100, [ilYA(2)]: 100 } });
    const bing = bingSimule(100);
    await submitUrlsToBingDetaille(urls);
    expect(bing.envoyees).toBe(10);
    expect(journaux.join(" ")).toContain("BING_QUOTA_PLAFOND_JOUR incohérent");
  });
  it("la mémoire garde le plus grand restant des derniers jours, 14 au plus", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    memoire.set("seo:bing-quota-debut", { vus: { [ilYA(1)]: 80, [ilYA(30)]: 999 } });
    bingSimule(100);
    await submitUrlsToBingDetaille(urls);
    const v = memoire.get("seo:bing-quota-debut") as { vus: Record<string, number> };
    expect(v.vus).toEqual({ [ilYA(1)]: 80, [ilYA(0)]: 100 });
  });
  it("limite documentée : deux envois simultanés lisent le même restant et dépassent 90 %", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    const bing = bingSimule(10);
    await Promise.all([submitUrlsToBingDetaille(urls), submitUrlsToBingDetaille(urls)]);
    expect(bing.envoyees).toBe(18);
    const source = readFileSync(join(process.cwd(), "src/lib/seo/bing-wmt-submit.ts"), "utf8");
    expect(source).toContain("LIMITE : aucun verrou entre envois simultanés");
  });
  it("allumée : 400 InvalidApiKey → refus, rien ne part", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    reponses(new Response('{"ErrorCode":3,"Message":"ERROR!!! InvalidApiKey"}', { status: 400 }));
    const r = await submitUrlsToBingDetaille(urls);
    expect(appels).toEqual(["GetUrlSubmissionQuota"]);
    expect(r.echecs[0]).toMatchObject({ statut: 401 });
  });
  it("allumée : 400 d'une autre cause, on envoie comme avant", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    reponses(new Response('{"Message":"InvalidUrl"}', { status: 400 }));
    await submitUrlsToBingDetaille(urls);
    expect(appels).toEqual(["GetUrlSubmissionQuota", "SubmitUrlBatch"]);
  });
  it("allumée : 401 → clé révoquée, rien ne part, clé jamais journalisée", async () => {
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    reponses(new Response("", { status: 401 }));
    const r = await submitUrlsToBingDetaille(urls);
    expect(appels).toEqual(["GetUrlSubmissionQuota"]);
    expect(r.echecs[0]).toMatchObject({ statut: 401 });
    expect(r.echecs[0]?.detail).toContain("révoquée");
    expect(journaux.join(" ")).not.toContain("cle-factice");
  });
});
