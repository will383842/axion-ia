// P-mesure-7 : cumul mensuel calculé et vérifié AVANT toute purge ; purge éteinte par défaut.
import { describe, expect, it } from "vitest";

import { tacheConservation } from "../conservation";
import { fausseBase } from "./fausse-base";

const maintenant = () => new Date("2026-12-24T06:00:00Z");
const PURGE = { SEO_CONSERVATION_PURGE_ENABLED: "true" };
const jour = (j: string) => new Date(`${j}T00:00:00Z`);

function base() {
  const b = fausseBase();
  const robot = (date: string, nombre: number) =>
    b.robotIaJour.ajouter({
      date: jour(date),
      robot: "gptbot",
      famille: "entrainement",
      familleChemin: "blog",
      nombre,
    });
  robot("2025-09-01", 3);
  robot("2025-09-30", 4);
  robot("2026-10-05", 7); // mois fini mais récent
  robot("2026-12-02", 9); // mois en cours
  for (const [j, elements] of [
    ["2025-09-02", 1],
    ["2025-09-20", 2],
  ] as const) {
    b.gscInspectionEnrichi.ajouter({
      chemin: "/fr/x",
      jour: jour(j),
      type: "Breadcrumbs",
      elements,
      valides: elements,
      erreurs: 0,
      avertissements: 0,
    });
  }
  b.seoSerieJour.ajouter({ cle: "hote", jour: jour("2025-09-10"), valeur: { etat: "ok" } });
  return b;
}
const lancer = (b: ReturnType<typeof fausseBase>, env: Record<string, string>) =>
  tacheConservation({ prisma: b as never, env, maintenant });

describe("conservation des séries (P-mesure-7)", () => {
  it("tout éteint : aucune lecture, aucune écriture", async () => {
    const b = base();
    expect((await lancer(b, {})).issue).toBe("saute");
    expect(b.journal).toEqual([]);
  });

  it("séries allumées, purge éteinte : cumule les mois finis, n'efface rien", async () => {
    const b = base();
    await lancer(b, { SEO_SERIES_DATEES_ENABLED: "true" });
    expect(b.robotIaJour.lignes).toHaveLength(4);
    expect(b.journal.filter((x) => x.startsWith("delete"))).toEqual([]);
    const mois = b.seoSerieMois.lignes.filter((l) => l.cle === "robots-ia");
    expect(mois.map((l) => (l.valeur as { total: number }).total).sort()).toEqual([7, 7]);
  });

  it("à blanc : compte sans rien effacer, même si la purge est allumée", async () => {
    const b = base();
    const r = await lancer(b, { ...PURGE, SEO_CONSERVATION_A_BLANC_ENABLED: "true" });
    expect(r).toMatchObject({ issue: "fait", mode: "a_blanc", purgeables: 5, supprimees: 0 });
    expect(b.journal).toEqual([]);
  });

  it("purge : le cumul du mois est écrit AVANT la suppression", async () => {
    const b = base();
    const r = await lancer(b, PURGE);
    expect(r).toMatchObject({ mode: "reelle", supprimees: 5, erreurs: 0 });
    for (const t of ["robot", "enrichis", "serieJour"]) {
      const supprime = b.journal.indexOf(`delete:${t}`);
      expect(supprime).toBeGreaterThan(-1);
      expect(b.journal.slice(0, supprime)).toContain("upsert:serieMois");
    }
    expect(b.robotIaJour.lignes).toHaveLength(2);
    const robots = b.seoSerieMois.lignes.find((l) => l.cle === "robots-ia")!;
    expect(robots.valeur).toMatchObject({ total: 7 });
    expect(robots.purgeLe).toBeInstanceOf(Date);
    const enrichis = b.seoSerieMois.lignes.find((l) => l.cle === "enrichis")!;
    expect(enrichis.valeur).toMatchObject({
      jours: 2,
      types: { Breadcrumbs: { pages: 1, elements: 2 } },
    });
    expect(b.seoSerieMois.lignes.find((l) => l.cle === "serie:hote")!.valeur).toMatchObject({
      dernier: { etat: "ok" },
    });
  });

  it("cumul relu différent : rien n'est supprimé", async () => {
    const b = base();
    b.seoSerieMois.upsert = async (a) => {
      b.seoSerieMois.ajouter({ ...a.create, valeur: { total: 0 }, purgeLe: null });
      return {};
    };
    const r = await lancer(b, PURGE);
    expect(r).toMatchObject({ supprimees: 0 });
    expect(b.robotIaJour.lignes).toHaveLength(4);
    expect(b.gscInspectionEnrichi.lignes).toHaveLength(2);
  });

  it("un mois déjà purgé ne voit jamais son cumul écrasé", async () => {
    const b = base();
    await lancer(b, PURGE);
    b.robotIaJour.ajouter({
      date: jour("2025-09-15"),
      robot: "gptbot",
      famille: "entrainement",
      familleChemin: "blog",
      nombre: 1,
    });
    const r = await lancer(b, { ...PURGE, SEO_SERIES_DATEES_ENABLED: "true" });
    expect(r).toMatchObject({ supprimees: 0, anomalies: 1 });
    expect(b.seoSerieMois.lignes.find((l) => l.cle === "robots-ia")!.valeur).toMatchObject({
      total: 7,
    });
    expect(b.robotIaJour.lignes).toHaveLength(3);
  });
});
