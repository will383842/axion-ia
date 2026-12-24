// P-mesure-7 : cumul mensuel calculé et vérifié AVANT toute purge ; purge éteinte par défaut.
import { readFileSync } from "node:fs";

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

  // Relecture 457 — deux passages en même temps (deux workers pendant une mise en ligne) : l'autre
  // a scellé et supprimé le mois entre notre contrôle et notre transaction.
  it("un autre passage scelle le mois entre-temps : son cumul n'est pas remplacé par un cumul vide", async () => {
    const b = base();
    const vraie = b.$transaction.bind(b);
    let premiere = true;
    b.$transaction = (async (f: never) => {
      if (premiere) {
        premiere = false;
        await lancer(b, PURGE);
      }
      return vraie(f);
    }) as typeof b.$transaction;
    const r = await lancer(b, PURGE);
    const robots = b.seoSerieMois.lignes.find((l) => l.cle === "robots-ia")!;
    expect(robots).toMatchObject({ nbLignes: 2, valeur: { total: 7 } });
    expect(robots.purgeLe).toBeInstanceOf(Date);
    expect(r).toMatchObject({ erreurs: 1 });
  });

  it("un cumul récent est recalculé quand un jour relu change de valeur sans changer de nombre de lignes", async () => {
    const b = fausseBase();
    const ligne = {
      date: jour("2026-11-30"),
      robot: "gptbot",
      famille: "entrainement",
      familleChemin: "blog",
      nombre: 1,
    };
    b.robotIaJour.ajouter(ligne);
    const env = { SEO_SERIES_DATEES_ENABLED: "true" };
    const passer = (d: string) =>
      tacheConservation({ prisma: b as never, env, maintenant: () => new Date(d) });
    await passer("2026-12-01T06:00:00Z");
    b.robotIaJour.lignes[0]!.nombre = 50;
    await passer("2026-12-08T06:00:00Z");
    expect(b.seoSerieMois.lignes[0]!.valeur).toMatchObject({ total: 50 });
    // Relevé stable : plus aucune réécriture.
    const ecritures = b.journal.length;
    await passer("2026-12-15T06:00:00Z");
    expect(b.journal).toHaveLength(ecritures);
  });

  it("résultats enrichis : seule la DERNIÈRE visite de chaque page compte, tous types confondus", async () => {
    const b = fausseBase();
    const l = (chemin: string, j: string, type: string, elements: number) =>
      b.gscInspectionEnrichi.ajouter({
        chemin,
        jour: jour(j),
        type,
        elements,
        valides: elements,
        erreurs: 0,
        avertissements: 0,
      });
    l("/fr/a", "2025-09-02", "FAQ", 3); // disparu à la visite suivante
    l("/fr/a", "2025-09-20", "Breadcrumbs", 1);
    l("/fr/b", "2025-09-02", "_aucun", 0); // page enrichie depuis
    l("/fr/b", "2025-09-20", "Breadcrumbs", 2);
    l("/fr/c", "2025-09-20", "_aucun", 0); // témoin neutralisé le même jour
    l("/fr/c", "2025-09-20", "FAQ", 4);
    l("/fr/d", "2025-09-20", "_aucun", 0);
    await lancer(b, PURGE);
    const t = { valides: 0, erreurs: 0, avertissements: 0 };
    expect(b.seoSerieMois.lignes[0]!.valeur).toEqual({
      jours: 2,
      pages: 4,
      types: {
        Breadcrumbs: { ...t, pages: 2, elements: 3, valides: 3 },
        FAQ: { ...t, pages: 1, elements: 4, valides: 4 },
        _aucun: { ...t, pages: 1, elements: 0 },
      },
    });
  });

  it("robots : le cumul dit combien de jours ont été relevés (un mois troué ne passe pas pour complet)", async () => {
    const b = base();
    await lancer(b, PURGE);
    expect(b.seoSerieMois.lignes.find((l) => l.cle === "robots-ia")!.valeur).toMatchObject({
      jours: 2,
      total: 7,
    });
  });

  it("panne pendant la suppression : tout le mois est annulé, les autres sources continuent", async () => {
    const b = base();
    b.robotIaJour.deleteMany = async () => {
      b.robotIaJour.lignes.splice(0, 1);
      throw new Error("panne");
    };
    const r = await lancer(b, PURGE);
    expect(r).toMatchObject({ erreurs: 1, supprimees: 3 });
    expect(b.robotIaJour.lignes).toHaveLength(4);
    expect(b.seoSerieMois.lignes.map((l) => l.cle)).not.toContain("robots-ia");
  });

  it("bord des 400 jours : le mois part au jour près, jamais la veille", async () => {
    const b = fausseBase();
    b.seoSerieJour.ajouter({ cle: "hote", jour: jour("2025-10-31"), valeur: { etat: "ok" } });
    const passer = (d: string) =>
      tacheConservation({ prisma: b as never, env: PURGE, maintenant: () => new Date(d) });
    // 2025-11-01 + 400 jours = 2026-12-06 : la veille au soir (déjà le 6 à Paris), rien ne part.
    expect(await passer("2026-12-05T23:30:00Z")).toMatchObject({ purgeables: 0, supprimees: 0 });
    expect(await passer("2026-12-06T00:00:00Z")).toMatchObject({ purgeables: 1, supprimees: 1 });
  });

  // La garde RGPD compte UN appel de suppression pour ce fichier ; cet appel sert trois tables.
  // Sans ce verrou, y ajouter une table de personnes ne ferait monter aucun compte.
  it("la suppression ne vise que les trois tables de mesure de la liste fermée", () => {
    const code = readFileSync("src/server/seo-pilotage/series/conservation.ts", "utf8");
    const signature = /async function supprimerDetail\([\s\S]*?table: ([^,]+),/.exec(code)?.[1];
    expect(signature).toBe('"robotIaJour" | "gscInspectionEnrichi" | "seoSerieJour"');
    const appels = [...code.matchAll(/supprimerDetail\(db, "(\w+)"/g)].map((m) => m[1]);
    expect(appels).toEqual(["robotIaJour", "gscInspectionEnrichi", "seoSerieJour"]);
    expect(code.match(/supprimerDetail\(/g)).toHaveLength(4);
    expect(code).not.toMatch(/\$(execute|query)Raw/);
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    for (const modele of ["RobotIaJour", "GscInspectionEnrichi", "SeoSerieJour"]) {
      const doc = new RegExp(`((?:///[^\\n]*\\n)+)model ${modele} \\{([\\s\\S]*?)\\n\\}`).exec(
        schema,
      );
      expect(doc?.[1]).toMatch(/rgpd: technique/);
      expect(doc?.[2]).not.toMatch(/@relation/);
    }
  });
});
