/**
 * H12 — statistiques d'exploration Search Console : lecture du CSV, comparaison 7 j / 7 j,
 * tâche éteinte par défaut, alerte à plus de 30 % de baisse.
 * Mutation qui rougit : seuil 0,3 changé, tâche qui lit sans interrupteur, instantané écrasé
 * par un fichier refusé.
 */
import { describe, expect, it, vi } from "vitest";

import { alertesExploration } from "../../alertes/detecteurs";
import { comparerSemaines, lireCsvStatsExploration } from "../stats-gsc";
import { CLE_STATS_EXPLORATION_GSC, tacheStatsExplorationGsc } from "../tache-stats-gsc";

function csv(jours: number, parJour: (i: number) => number, entete?: string): string {
  const lignes = [
    entete ?? "Date,Total crawl requests,Total download size (bytes),Average response time (ms)",
  ];
  for (let i = 0; i < jours; i++) {
    const d = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
    lignes.push(`${d},${parJour(i)},${parJour(i) * 50},680`);
  }
  return lignes.join("\n");
}

describe("lireCsvStatsExploration", () => {
  it("lit l'export anglais", () => {
    const r = lireCsvStatsExploration(csv(3, () => 1000));
    expect(r.refus).toBeNull();
    expect(r.jours).toHaveLength(3);
    expect(r.jours[0]).toMatchObject({ date: "2026-11-01", demandes: 1000, tempsMs: 680 });
  });
  it("lit l'export français (dates JJ/MM/AAAA, accents)", () => {
    const r = lireCsvStatsExploration(
      'Date,Nombre total de demandes d\'exploration\n01/11/2026,"1 200"\n02/11/2026,900',
    );
    expect(r.jours.map((j) => j.demandes)).toEqual([1200, 900]);
    expect(r.jours[0]?.date).toBe("2026-11-01");
  });
  it("refuse un fichier inconnu", () => {
    expect(lireCsvStatsExploration("a,b\n1,2").refus).toBe("colonnes_inconnues");
    expect(lireCsvStatsExploration("").refus).toBe("fichier_vide");
  });
});

describe("comparerSemaines", () => {
  it("calcule une baisse de 50 %", () => {
    const c = comparerSemaines(lireCsvStatsExploration(csv(14, (i) => (i < 7 ? 1000 : 500))).jours);
    expect(c?.baisse).toBeCloseTo(0.5);
  });
  it("ne compare pas sans 6 jours par semaine ni sous le plancher", () => {
    expect(comparerSemaines(lireCsvStatsExploration(csv(9, () => 1000)).jours)?.baisse).toBeNull();
    expect(
      comparerSemaines(lireCsvStatsExploration(csv(14, (i) => (i < 7 ? 5 : 1))).jours)?.baisse,
    ).toBeNull();
  });
});

describe("tacheStatsExplorationGsc", () => {
  const prisma = () => ({
    contentGenConfig: { upsert: vi.fn().mockResolvedValue({}) },
  });
  it("éteinte par défaut : ne lit rien, n'écrit rien", async () => {
    const p = prisma();
    const lireFichier = vi.fn();
    const r = await tacheStatsExplorationGsc({ prisma: p as never, env: {}, lireFichier });
    expect(r).toMatchObject({ issue: "saute", motif: "stats_exploration_eteinte" });
    expect(lireFichier).not.toHaveBeenCalled();
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
  it("allumée sans chemin : saute", async () => {
    const r = await tacheStatsExplorationGsc({
      prisma: prisma() as never,
      env: { EXPLORATION_STATS_GSC_ENABLED: "true" },
    });
    expect(r).toMatchObject({ issue: "saute", motif: "fichier_non_configure" });
  });
  it("un fichier refusé ne remplace pas l'instantané", async () => {
    const p = prisma();
    const r = await tacheStatsExplorationGsc({
      prisma: p as never,
      env: { EXPLORATION_STATS_GSC_ENABLED: "true", EXPLORATION_GSC_CSV: "/x.csv" },
      lireFichier: async () => "a,b\n1,2",
    });
    expect(r).toMatchObject({ issue: "saute", motif: "colonnes_inconnues" });
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
  it("allumée : écrit l'instantané sous la clé existante ContentGenConfig", async () => {
    const p = prisma();
    const r = await tacheStatsExplorationGsc({
      prisma: p as never,
      env: { EXPLORATION_STATS_GSC_ENABLED: "true", EXPLORATION_GSC_CSV: "/x.csv" },
      lireFichier: async () => csv(14, (i) => (i < 7 ? 1000 : 600)),
      maintenant: () => new Date("2026-11-20T08:00:00Z"),
    });
    expect(r).toMatchObject({ issue: "fait", jours: 14 });
    expect(p.contentGenConfig.upsert.mock.calls[0]?.[0].where).toEqual({
      key: CLE_STATS_EXPLORATION_GSC,
    });
  });
});

describe("alertesExploration", () => {
  const maintenant = new Date("2026-11-22T08:00:00Z");
  const base = { importeLe: "2026-11-20T08:00:00Z", courante: 600, precedente: 1000 };
  it("alerte au-delà de 30 %", () => {
    const a = alertesExploration({ ...base, baisse: 0.4 }, maintenant);
    expect(a).toHaveLength(1);
    expect(a[0]?.cle).toBe("baisse-exploration");
  });
  it("se tait à 30 % pile, sans mesure, ou si l'import est périmé", () => {
    expect(alertesExploration({ ...base, baisse: 0.3 }, maintenant)).toEqual([]);
    expect(alertesExploration({ ...base, baisse: null }, maintenant)).toEqual([]);
    expect(alertesExploration(null, maintenant)).toEqual([]);
    expect(
      alertesExploration({ ...base, importeLe: "2026-10-01T00:00:00Z", baisse: 0.9 }, maintenant),
    ).toEqual([]);
  });
});
