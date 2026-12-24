import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as planification from "@/server/seo-pilotage/planification";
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
  cadencesAllumees,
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
    // Le texte ne promet pas plus que la mesure : « ne s'est pas lancée » ≠ « échoue », et pas d'arrêt du worker.
    expect(m.detail).toContain("échoue");
    expect(m.detail).toContain("Ne détecte pas l'arrêt complet du worker");
  });
  it("chaque tâche du worker est surveillée, sauf le battement lui-même", () => {
    const oubliees = TACHES_SEO_PILOTAGE.filter((t) => t !== "battement" && !CADENCES_MS[t]);
    expect(oubliees).toEqual([]);
  });
  it("chaque tâche surveillée existe dans le worker (pas de cadence orpheline)", () => {
    for (const t of Object.keys(CADENCES_MS)) {
      expect(TACHES_SEO_PILOTAGE as ReadonlyArray<string>).toContain(t);
    }
  });
});

/** Valeurs permises d'un champ cron (`*`, liste, plage, `a-b`), sans pas (`/`) hormis `*`. */
function valeurs(champ: string, min: number, max: number): Set<number> {
  if (champ === "*") return new Set(Array.from({ length: max - min + 1 }, (_, i) => min + i));
  const out = new Set<number>();
  for (const part of champ.split(",")) {
    const [a, b] = part.split("-").map(Number) as [number, number | undefined];
    if (b === undefined) out.add(a);
    else for (let v = a; v <= b; v++) out.add(v);
  }
  return out;
}

/** Plus grand écart (en ms) entre deux déclenchements d'un motif à 5 champs, sur 70 jours (calendrier UTC, sans DST). */
function ecartMaxMs(motif: string): number {
  const [mi, h, dom, , dow] = motif.split(" ") as [string, string, string, string, string];
  const minutes = valeurs(mi, 0, 59);
  const heures = valeurs(h, 0, 23);
  const jours = valeurs(dom, 1, 31);
  const semaine = valeurs(dow === "7" ? "0" : dow, 0, 6);
  const debut = Date.UTC(2026, 0, 1);
  let dernier: number | null = null;
  let max = 0;
  for (let t = debut; t < debut + 70 * 24 * H; t += 60_000) {
    const d = new Date(t);
    if (!minutes.has(d.getUTCMinutes()) || !heures.has(d.getUTCHours())) continue;
    if (dom !== "*" && !jours.has(d.getUTCDate())) continue;
    if (dow !== "*" && !semaine.has(d.getUTCDay())) continue;
    if (dernier !== null) max = Math.max(max, t - dernier);
    dernier = t;
  }
  return max;
}

describe("V2-2 battement : cadences cohérentes avec la planification", () => {
  const source = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
  const programme = new Map<string, string>();
  for (const m of source.matchAll(/tache:\s*"([a-z-]+)",\s*pattern:\s*(PATTERN_SEO_[A-Z_]+)/g)) {
    const motif = (planification as Record<string, unknown>)[m[2]!];
    if (typeof motif === "string") programme.set(m[1]!, motif);
  }

  it("le calcul d'écart est juste (quotidien 24 h, jours ouvrés 72 h)", () => {
    expect(ecartMaxMs("17 8 * * 1-5")).toBe(72 * H);
    expect(ecartMaxMs("7 7 * * *")).toBe(24 * H);
    expect(ecartMaxMs("37 11 1 * *")).toBe(31 * 24 * H);
  });

  it("chaque tâche surveillée a un motif dans queues.ts, et sa cadence couvre le plus grand écart", () => {
    for (const [tache, cadence] of Object.entries(CADENCES_MS)) {
      const motif = programme.get(tache);
      expect(motif, `motif introuvable pour ${tache}`).toBeTruthy();
      // +1 h : changement d'heure (le motif est évalué à Paris, l'écart ci-dessus en UTC).
      expect(
        ecartMaxMs(motif!),
        `${tache} : cadence ${cadence / H} h < écart du motif « ${motif} »`,
      ).toBeLessThanOrEqual(cadence + H);
    }
  });
});

describe("P-mesure-2 : cadence des apparences avec l'archive", () => {
  const allumee = { GSC_APPARENCES_ARCHIVE_ENABLED: "true" };
  it("hebdomadaire sans l'archive, quotidienne avec (et couvre le motif quotidien)", () => {
    expect(cadencesAllumees({})["apparences-gsc"]).toBe(7 * 24 * H);
    expect(cadencesAllumees(allumee)["apparences-gsc"]).toBe(24 * H);
    expect(ecartMaxMs(planification.PATTERN_SEO_APPARENCES_QUOTIDIEN)).toBeLessThanOrEqual(24 * H);
  });
  it("la tâche battement juge avec la cadence allumée", async () => {
    const redis = {
      hset: vi.fn(),
      hsetnx: vi.fn(),
      hgetall: vi.fn().mockResolvedValue({
        [CHAMP_DEPUIS]: T0.toISOString(),
        // Tâche déjà vue dès le début du suivi : jugée sur sa cadence, pas comme une tâche neuve.
        [`${CHAMP_DEPUIS}:apparences-gsc`]: T0.toISOString(),
      }),
    };
    const alerter = vi.fn().mockResolvedValue(true);
    await tacheBattement({
      redis,
      alerter,
      maintenant: () => apres(49),
      env: { SEO_BATTEMENT_ENABLED: "true", ...allumee },
    });
    const cles = alerter.mock.calls.map((c) => (c[0] as { cle: string }).cle);
    expect(cles.some((c) => c.startsWith("seo-battement:apparences-gsc:"))).toBe(true);
  });
});

describe("V2-2 battement : tâches éteintes par défaut", () => {
  const taches = ["stats-exploration-gsc", "sondeur-robots", "coherence-plan"];
  it("surveillées", () => {
    for (const t of taches) expect(CADENCES_MS[t], t).toBeGreaterThan(0);
  });
  it("éteintes, elles restent planifiées et leur passage sauté compte : pas de fausse alerte", () => {
    // Le worker écrit un passage pour toute tâche prise, même sautée.
    const passages = Object.fromEntries(taches.map((t) => [t, apres(400).toISOString()]));
    const retard = tachesEnRetard(apres(420), passages, T0.toISOString()).map((r) => r.tache);
    for (const t of taches) expect(retard).not.toContain(t);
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

describe("P-gsc-4 : une tâche nouvelle n'alerte pas à la mise en ligne", () => {
  it("suivi ancien, tâche jamais passée : jugée 2 cadences après sa première vue", async () => {
    const hash: Record<string, string> = { [CHAMP_DEPUIS]: apres(-1000).toISOString() };
    const redis = {
      hset: async (_k: string, f: string, v: string) => void (hash[f] = v),
      hsetnx: async (_k: string, f: string, v: string) => void (hash[f] ??= v),
      hgetall: async () => ({ ...hash }),
    };
    const alerter = vi.fn().mockResolvedValue(true);
    const env = { SEO_BATTEMENT_ENABLED: "true" };
    const lancer = (h: number) =>
      tacheBattement({ redis, alerter, env, maintenant: () => apres(h) });
    expect(await lancer(0)).toMatchObject({ enRetard: 0 });
    expect(alerter).not.toHaveBeenCalled();
    await lancer(7); // 2 × 3 h dépassées depuis la première vue
    expect(alerter.mock.calls.map((c) => c[0].cle)).toContain(
      "seo-battement:gsc-horaire:2026-12-07",
    );
  });
});
