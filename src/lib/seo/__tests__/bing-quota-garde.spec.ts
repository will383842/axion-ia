import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planifierEnvoiBing } from "../bing-wmt-quota";
import { submitUrlsToBingDetaille } from "../bing-wmt-submit";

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
