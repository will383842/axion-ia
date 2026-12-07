import { describe, expect, it, vi } from "vitest";
import { TACHES_SEO_PILOTAGE } from "@/server/queue/workers/seo-pilotage-worker";
import {
  CADENCES_MS,
  CHAMP_DEPUIS,
  CLE_PASSAGES,
  battementActif,
  enregistrerPassage,
  messageBattement,
  tacheBattement,
  tachesEnRetard,
} from "..";

const H = 3_600_000;
const T0 = new Date("2026-12-07T08:00:00Z");
const apres = (h: number) => new Date(T0.getTime() + h * H);

describe("V2-2 battement : analyse pure", () => {
  it("aucune tâche en retard avant 2 cadences d'observation", () => {
    const r = tachesEnRetard(apres(40), {}, T0.toISOString()).map((x) => x.tache);
    // 40 h < 2 × 24 h : aucune tâche quotidienne ni hebdomadaire ; seules les plus rapprochées (6 h, 1 h) le sont.
    expect(r).toEqual(expect.arrayContaining(["alertes", "rattrapage-gsc"]));
    expect(r).not.toContain("ingestion-gsc");
    expect(r).not.toContain("purge");
  });
  it("tâche quotidienne sans passage : en retard après plus de 48 h, pas avant", () => {
    const r = tachesEnRetard(apres(49), {}, T0.toISOString());
    expect(r.map((x) => x.tache)).toContain("ingestion-gsc");
    expect(r.find((x) => x.tache === "ingestion-gsc")).toMatchObject({
      dernierPassage: null,
      cadenceH: 24,
    });
    // une tâche hebdomadaire n'est pas encore en retard
    expect(r.map((x) => x.tache)).not.toContain("purge");
  });
  it("un passage récent remet le compteur à zéro", () => {
    const passages = { "ingestion-gsc": apres(47).toISOString() };
    const r = tachesEnRetard(apres(60), passages, T0.toISOString());
    expect(r.map((x) => x.tache)).not.toContain("ingestion-gsc");
  });
  it("sans début d'observation : rien (jamais d'alerte à l'aveugle)", () => {
    expect(tachesEnRetard(apres(1000), {}, null)).toEqual([]);
  });
  it("message en français, sans donnée", () => {
    const m = messageBattement({ tache: "hote", dernierPassage: null, cadenceH: 24, ageH: 50 });
    expect(m.titre).toContain("2 cadences");
    expect(m.detail).toContain("24 h");
  });
  it("chaque tâche surveillée existe dans le worker (pas de cadence orpheline)", () => {
    for (const t of Object.keys(CADENCES_MS)) {
      expect(TACHES_SEO_PILOTAGE as ReadonlyArray<string>).toContain(t);
    }
  });
});

describe("V2-2 battement : interrupteur et Redis", () => {
  it("éteint par défaut : valeur exacte « true » seulement", () => {
    expect(battementActif({})).toBe(false);
    expect(battementActif({ SEO_BATTEMENT_ENABLED: "1" })).toBe(false);
    expect(battementActif({ SEO_BATTEMENT_ENABLED: "TRUE" })).toBe(false);
    expect(battementActif({ SEO_BATTEMENT_ENABLED: "true" })).toBe(true);
  });
  it("éteint : aucun passage écrit, tâche sautée sans lire Redis", async () => {
    const hset = vi.fn();
    await enregistrerPassage({ hset }, "hote", T0, {});
    expect(hset).not.toHaveBeenCalled();
    const redis = { hset: vi.fn(), hsetnx: vi.fn(), hgetall: vi.fn() };
    const r = await tacheBattement({ redis, alerter: vi.fn(), env: {} });
    expect(r).toEqual({ issue: "saute", motif: "battement_eteint" });
    expect(redis.hgetall).not.toHaveBeenCalled();
  });
  it("allumé : écrit le passage dans seo:passages ; une panne Redis ne lève pas", async () => {
    const hset = vi.fn().mockResolvedValue(1);
    await enregistrerPassage({ hset }, "hote", T0, { SEO_BATTEMENT_ENABLED: "true" });
    expect(hset).toHaveBeenCalledWith(CLE_PASSAGES, "hote", T0.toISOString());
    const casse = vi.fn().mockRejectedValue(new Error("redis"));
    await expect(
      enregistrerPassage({ hset: casse }, "hote", T0, { SEO_BATTEMENT_ENABLED: "true" }),
    ).resolves.toBeUndefined();
  });
  it("allumé : alerte une fois par tâche en retard, clé de dédup par jour", async () => {
    const alerter = vi.fn().mockResolvedValue(true);
    const redis = {
      hset: vi.fn(),
      hsetnx: vi.fn(),
      hgetall: vi.fn().mockResolvedValue({
        [CHAMP_DEPUIS]: T0.toISOString(),
        // tout est récent sauf « hote »
        ...Object.fromEntries(
          Object.keys(CADENCES_MS)
            .filter((t) => t !== "hote")
            .map((t) => [t, apres(99).toISOString()]),
        ),
        hote: apres(1).toISOString(),
      }),
    };
    const r = await tacheBattement({
      redis,
      alerter,
      maintenant: () => apres(100),
      env: { SEO_BATTEMENT_ENABLED: "true" },
    });
    expect(r).toEqual({ issue: "fait", enRetard: 1, envoyees: 1 });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(alerter.mock.calls[0]![0].cle).toBe("seo-battement:hote:2026-12-11");
    expect(redis.hsetnx).toHaveBeenCalledWith(CLE_PASSAGES, CHAMP_DEPUIS, apres(100).toISOString());
  });
});
