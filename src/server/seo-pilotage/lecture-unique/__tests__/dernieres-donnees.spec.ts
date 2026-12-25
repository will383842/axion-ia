/** Santé : tâche dont l'issue est inconnue ⇒ « indisponible » ET la date de ses dernières données. */
import { describe, expect, it } from "vitest";

import { CATALOGUE_TACHES, construireAujourdhui } from "../../ecran/aujourdhui";
import { lireDernieresDonnees } from "../dernieres-donnees";
import { construireFeuxSante, DOMAINES } from "../feux-sante";

const MAINTENANT = "2026-12-25T21:00:00.000Z";
const RECENT = "2026-12-25T06:37:00.000Z";

const vue = (donnees?: Record<string, string>, passees: string[] = []) =>
  construireAujourdhui({
    maintenant: MAINTENANT,
    source: { etat: "disponible", donneesJusquAu: "2026-12-23", explication: "ok" },
    changements: [],
    propositions: 0,
    majArticles: "eteint",
    taches: passees.map((cle) => ({ cle, dernier: { quand: RECENT, issue: "fait", motif: null } })),
    indexation: {
      total: 1,
      parCouverture: [],
      parType: [],
      canoniquesDivergentes: [],
      enrichis: [],
    },
    depenses: [],
    ...(donnees ? { donnees } : {}),
  });
const feu = (cle: string, v: ReturnType<typeof vue>) =>
  construireFeuxSante(v, MAINTENANT, null).find((f) => f.cle === cle)!;

describe("feux de la Santé sans passage connu", () => {
  it("dit la date des dernières données, et reste « indisponible »", () => {
    const f = feu("inventaire", vue({ "inventaire-urls": "2026-12-25" }));
    expect(f.etat).toBe("indisponible");
    expect(f.constat).not.toContain("pas encore de relevé");
    expect(f.constat).toContain("dernières données du 25/12");
    expect(f.constat).toContain("on ne sait pas si son dernier passage a réussi");
    expect(f.pied).toBe("Dernières données : 25/12/2026");
    expect(f.derniereReussite).toBeNull();
  });

  it("plusieurs tâches : la date la plus récente au pied, jamais un vert", () => {
    const f = feu("exploration", vue({ sondes: "2026-12-24", exploration: "2026-12-25" }));
    expect(f.etat).toBe("indisponible");
    expect(f.pied).toBe("Dernières données : 25/12/2026");
  });

  it("aucun domaine ne devient vert parce que ses données ont une date", () => {
    const toutes = Object.fromEntries(CATALOGUE_TACHES.map((t) => [t.cle, "2026-12-25"]));
    for (const d of DOMAINES.filter((x) => x.taches.length > 0 && x.cle !== "valeurs")) {
      expect(feu(d.cle, vue(toutes)).etat, d.cle).toBe("indisponible");
    }
  });

  it("une réussite connue garde son pied habituel", () => {
    const f = feu("inventaire", vue({ "inventaire-urls": "2026-12-20" }, ["inventaire-urls"]));
    expect(f).toMatchObject({ etat: "ok", derniereReussite: RECENT });
    expect(f.pied).toBeUndefined();
  });

  it("ni passage ni donnée : « pas encore de relevé »", () => {
    expect(feu("inventaire", vue({})).constat).toContain("pas encore de relevé");
    expect(feu("inventaire", vue()).pied).toBeUndefined();
  });

  it("la liste des tâches donne la même date", () => {
    const v = vue({ hote: "2026-12-25" });
    if (v.taches.etat !== "ok") throw new Error("illisible");
    expect(v.taches.lignes.find((l) => l.cle === "hote")!.phrase).toContain(
      "dernières données du 25/12",
    );
  });
});

describe("lireDernieresDonnees", () => {
  const le = new Date("2026-12-25T06:37:00.000Z");
  const agg = (champ: string, d: Date | null = le) => ({
    aggregate: async () => ({ _max: { [champ]: d } }),
  });
  const db = (o: Record<string, unknown> = {}) =>
    ({
      contentGenConfig: {
        findMany: async (a: { where: { key: { in: string[] } } }) =>
          a.where.key.in.map((key) => ({ key, updatedAt: le })),
      },
      gscImportRun: agg("jour", new Date("2026-12-23T00:00:00.000Z")),
      gscInspection: agg("inspecteLe"),
      robotIaJour: agg("creeLe"),
      geoPanelReponse: agg("creeLe"),
      bingPageSemaine: agg("creeLe", null),
      seoOpportunite: agg("creeLe"),
      seoModification: agg("proposeeLe"),
      seoUrlConnue: { findFirst: async () => ({ vuSiteRouteLe: le }) },
      ...o,
    }) as never;

  it("une date par tâche ; source vide absente", async () => {
    const d = await lireDernieresDonnees(db());
    expect(d["exploration"]).toBe("2026-12-25");
    expect(d["ingestion-gsc"]).toBe("2026-12-23");
    expect(d).not.toHaveProperty("bing-releve");
    // Couvertes : toutes les tâches des feux, sauf les deux qui n'écrivent rien de datable en base.
    const attendues = DOMAINES.flatMap((x) => x.taches).filter(
      (t) => !["propositions-maj", "mesure-effets", "bing-releve"].includes(t),
    );
    expect(Object.keys(d).sort()).toEqual([...attendues].sort());
  });

  it("une source en panne ne retire qu'elle", async () => {
    const d = await lireDernieresDonnees(
      db({ robotIaJour: { aggregate: async () => Promise.reject(new Error("panne")) } }),
    );
    expect(d).not.toHaveProperty("robots-ia");
    expect(d["inventaire-urls"]).toBe("2026-12-25");
  });

  it("jour à l'heure de Paris", async () => {
    const d = await lireDernieresDonnees(
      db({ gscInspection: agg("inspecteLe", new Date("2026-12-24T23:30:00Z")) }),
    );
    expect(d["inspection"]).toBe("2026-12-25");
  });
});
