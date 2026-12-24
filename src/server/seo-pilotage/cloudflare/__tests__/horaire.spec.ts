import { describe, expect, it, vi } from "vitest";

import type { LigneHoraire } from "../analytics-horaire";
import {
  alertesHoraire,
  CLE_HORAIRE,
  comparerA7Jours,
  fusionner,
  lireDocHoraire,
  tacheAnalytiqueHoraire,
  type DocHoraire,
} from "../horaire";

const H = 3_600_000;
const NOW = new Date("2026-03-10T14:17:00Z");
const DERNIERE = "2026-03-10T13:00:00Z";
const IL_Y_A_7J = "2026-03-03T13:00:00Z";
const HOTE = "axion-ia.com";

const ligne = (heure: string, p: Partial<LigneHoraire> = {}): LigneHoraire => ({
  heure,
  hote: HOTE,
  requetes: 1000,
  erreurs5xx: 0,
  erreurs404: 0,
  tauxHit: 0.8,
  robots: {},
  ...p,
});

const ok = (lignes: LigneHoraire[], heuresLues = [...new Set(lignes.map((l) => l.heure))]) => ({
  statut: "ok" as const,
  lignes,
  incomplets: 0,
  heuresLues,
  heuresEnEchec: [] as string[],
  heuresIncompletes: [] as string[],
});

const doc = (lignes: LigneHoraire[], maintenant = NOW): DocHoraire =>
  fusionner(null, ok(lignes), maintenant);

const cles = (d: DocHoraire | null, maintenant = NOW) =>
  alertesHoraire(d, maintenant).map((a) => a.cle);

describe("P-obs-6 : relevé horaire conservé", () => {
  it("garde huit jours et un peu plus, oublie le reste", () => {
    const vieux = ligne("2026-02-20T10:00:00Z");
    const d = fusionner(doc([vieux, ligne(IL_Y_A_7J)]), ok([ligne(DERNIERE)]), NOW);
    expect(Object.keys(d.heures).sort()).toEqual([IL_Y_A_7J, DERNIERE]);
  });

  it("écarte les hôtes qui ne sont pas ceux du site", () => {
    const d = doc([
      ligne(DERNIERE),
      ligne(DERNIERE, { hote: "www.axion-ia.com" }),
      ligne(DERNIERE, { hote: "ailleurs.test" }),
      ligne(DERNIERE, { hote: "<x>.axion-ia.com" }),
    ]);
    expect(d.heures[DERNIERE]?.map((l) => l.hote).sort()).toEqual([HOTE, "www.axion-ia.com"]);
  });

  it("lecture indisponible : rien n'est effacé, la raison est notée", () => {
    const avant = doc([ligne(DERNIERE)]);
    const d = fusionner(avant, { statut: "indisponible", raison: "Panne." }, NOW);
    expect(d.heures).toEqual(avant.heures);
    expect(d.dernierSuccesLe).toBe(avant.dernierSuccesLe);
    expect(d.raison).toBe("Panne.");
  });

  it("document absent ou illisible : null", () => {
    expect(lireDocHoraire(null)).toBeNull();
    expect(lireDocHoraire({ version: 9 })).toBeNull();
    expect(lireDocHoraire(JSON.parse(JSON.stringify(doc([ligne(DERNIERE)]))))).not.toBeNull();
  });
});

describe("P-obs-6 : comparaison à 7 jours", () => {
  it("même heure, même jour de la semaine", () => {
    const d = doc([ligne(IL_Y_A_7J, { erreurs404: 3 }), ligne(DERNIERE, { erreurs404: 9 })]);
    const [c] = comparerA7Jours(d, DERNIERE);
    expect(c?.actuel.erreurs404).toBe(9);
    expect(c?.reference?.erreurs404).toBe(3);
  });

  it("sans relevé 7 jours plus tôt : référence absente, jamais zéro", () => {
    const [c] = comparerA7Jours(doc([ligne(DERNIERE)]), DERNIERE);
    expect(c?.reference).toBeNull();
  });
});

describe("P-obs-6 : alertes", () => {
  const paire = (ref: Partial<LigneHoraire>, actuel: Partial<LigneHoraire>) =>
    doc([ligne(IL_Y_A_7J, ref), ligne(DERNIERE, actuel)]);

  it("hausse des 5xx, des 404 et chute du taux de HIT", () => {
    const d = paire(
      { erreurs5xx: 2, erreurs404: 20, tauxHit: 0.9 },
      { erreurs5xx: 60, erreurs404: 200, tauxHit: 0.3 },
    );
    expect(cles(d)).toEqual([`horaire-5xx:${HOTE}`, `horaire-404:${HOTE}`, `horaire-hit:${HOTE}`]);
    expect(alertesHoraire(d, NOW)[0]?.grave).toBe(true);
  });

  it("petits volumes ou hausse modérée : silence", () => {
    expect(cles(paire({ erreurs5xx: 0 }, { erreurs5xx: 5 }))).toEqual([]);
    expect(cles(paire({ erreurs404: 100 }, { erreurs404: 150 }))).toEqual([]);
    expect(cles(paire({ requetes: 20, tauxHit: 0.9 }, { requetes: 20, tauxHit: 0.1 }))).toEqual([]);
  });

  it("sans référence à 7 jours : aucune alerte de comparaison", () => {
    expect(cles(doc([ligne(DERNIERE, { erreurs5xx: 500, erreurs404: 500 })]))).toEqual([]);
  });

  it("une hausse ancienne (hors fenêtre) ne repart pas", () => {
    const d = paire({}, { erreurs5xx: 60 });
    expect(cles(d, new Date(NOW.getTime() + 12 * H))).not.toContain(`horaire-5xx:${HOTE}`);
  });

  it("heures tronquées : compteur en alerte", () => {
    const d = fusionner(
      null,
      { ...ok([ligne(DERNIERE)]), incomplets: 1, heuresIncompletes: ["2026-03-10T12:00:00Z"] },
      NOW,
    );
    expect(cles(d)).toContain("horaire-incomplets");
  });

  it("aucune lecture réussie depuis 6 h : alerte", () => {
    const tard = new Date(NOW.getTime() + 8 * H);
    const d = fusionner(doc([ligne(DERNIERE)]), { statut: "indisponible", raison: "x" }, tard);
    expect(cles(d, tard)).toContain("horaire-arretee");
    const bref = fusionner(null, { statut: "indisponible", raison: "x" }, NOW);
    expect(cles(bref)).toEqual([]);
  });

  it("aucun relevé : aucune alerte", () => {
    expect(cles(null)).toEqual([]);
  });
});

describe("P-obs-6 : tâche horaire", () => {
  const faux = (stocke: unknown = null) => {
    const upsert = vi.fn(async (_a: unknown) => ({}));
    const findUnique = vi.fn(async () => (stocke === null ? null : { value: stocke }));
    return { prisma: { contentGenConfig: { findUnique, upsert } }, upsert, findUnique };
  };
  const env = {
    EXPLORATION_HORAIRE_ENABLED: "true",
    CLOUDFLARE_ANALYTICS_TOKEN: "jeton-test",
    CLOUDFLARE_ZONE_ID: "zone-test",
  };

  it("éteinte : ni appel, ni lecture de base", async () => {
    const f = faux();
    const collecter = vi.fn();
    const r = await tacheAnalytiqueHoraire({
      prisma: f.prisma as never,
      env: {},
      collecter,
    });
    expect(r.issue).toBe("saute");
    expect(collecter).not.toHaveBeenCalled();
    expect(f.findUnique).not.toHaveBeenCalled();
  });

  it("allumée : relit trois heures et écrit le document", async () => {
    const f = faux();
    const collecter = vi.fn(async () => ok([ligne(DERNIERE)]));
    const r = await tacheAnalytiqueHoraire({
      prisma: f.prisma as never,
      env,
      maintenant: () => NOW,
      collecter,
    });
    expect(r).toMatchObject({ issue: "fait", heuresLues: 1, heuresEnEchec: 0 });
    expect(collecter).toHaveBeenCalledWith(expect.objectContaining({ heures: 3 }));
    expect(f.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: CLE_HORAIRE } }));
  });

  it("document existant illisible : jamais écrasé", async () => {
    const f = faux({ version: 9 });
    const r = await tacheAnalytiqueHoraire({
      prisma: f.prisma as never,
      env,
      maintenant: () => NOW,
      collecter: vi.fn(async () => ok([ligne(DERNIERE)])),
    });
    expect(r).toEqual({ issue: "saute", motif: "releve_illisible" });
    expect(f.upsert).not.toHaveBeenCalled();
  });
});
