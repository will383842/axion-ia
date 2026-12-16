import { describe, expect, it, vi } from "vitest";

import { construireCourrielAlertes } from "../courriel";
import {
  alertesChute,
  alertesCollecte,
  alertesDepense,
  alertesDesindexation,
  alertesPagesEnPanne,
  alertesRobotsIaRefuses,
  alertesSortiesPlan,
  SEUIL_CHUTE,
  SEUIL_SORTIES_PAR_JOUR,
} from "../detecteurs";
import { CLE_APPARENCES } from "../../ingestion/apparences";
import { sonderPages, tacheAlertes, type DepsAlertes } from "../tache";

const MAINTENANT = new Date("2026-12-04T10:00:00Z");
const tot = (clics: number, impressions: number, joursMesures = 7) => ({
  clics,
  impressions,
  positionSum: 0,
  pages: 5,
  joursMesures,
});

describe("chute des affichages et des clics", () => {
  it("alerte à -40 % (seuil pile), pas à -39 %", () => {
    expect(SEUIL_CHUTE).toBe(0.4);
    expect(alertesChute(tot(100, 600), tot(100, 1000)).map((a) => a.cle)).toEqual([
      "chute-affichages",
    ]);
    expect(alertesChute(tot(100, 610), tot(100, 1000))).toEqual([]);
  });
  it("alerte sur les clics seuls", () => {
    expect(alertesChute(tot(50, 1000), tot(100, 1000)).map((a) => a.cle)).toEqual(["chute-clics"]);
  });
  it("sous le plancher de bruit : rien", () => {
    expect(alertesChute(tot(0, 10), tot(5, 100))).toEqual([]);
  });
  it("donnée indisponible ou semaine incomplète : aucune fausse alerte", () => {
    expect(alertesChute(null, tot(100, 1000))).toEqual([]);
    expect(alertesChute(tot(0, 0), null)).toEqual([]);
    expect(alertesChute(tot(0, 0, 3), tot(100, 1000))).toEqual([]);
    expect(alertesChute(tot(0, 0), tot(100, 1000, 5))).toEqual([]);
  });
});

describe("collecte arrêtée ou en échec depuis 2 jours", () => {
  const run = (jour: string, statut: string, h: number) => ({
    jour,
    statut,
    debutLe: new Date(MAINTENANT.getTime() - h * 3_600_000),
  });
  it("deux derniers jours en échec", () => {
    const a = alertesCollecte(
      [
        run("2026-12-03", "echec", 3),
        run("2026-12-02", "echec", 27),
        run("2026-12-01", "reussi", 50),
      ],
      MAINTENANT,
    );
    expect(a.map((x) => x.cle)).toEqual(["tache-en-echec"]);
  });
  it("un seul jour en échec : rien", () => {
    expect(
      alertesCollecte([run("2026-12-03", "echec", 3), run("2026-12-02", "reussi", 27)], MAINTENANT),
    ).toEqual([]);
  });
  it("aucun passage depuis plus de 48 h : arrêtée", () => {
    const a = alertesCollecte([run("2026-12-01", "reussi", 49)], MAINTENANT);
    expect(a.map((x) => x.cle)).toEqual(["tache-arretee"]);
    expect(alertesCollecte([run("2026-12-01", "reussi", 47)], MAINTENANT)).toEqual([]);
  });
  it("aucune ligne ou illisible : rien", () => {
    expect(alertesCollecte([], MAINTENANT)).toEqual([]);
    expect(alertesCollecte(null, MAINTENANT)).toEqual([]);
  });
});

describe("dépense proche du plafond", () => {
  const d = (jourUsd: number, moisUsd: number) => ({
    jourUsd,
    moisUsd,
    plafondJourUsd: 2,
    plafondMoisUsd: 30,
  });
  it("alerte à 80 % pile, pas en dessous", () => {
    expect(alertesDepense(d(1.6, 0)).map((a) => a.cle)).toEqual(["plafond-jour"]);
    expect(alertesDepense(d(1.59, 23.99))).toEqual([]);
    expect(alertesDepense(d(0, 24)).map((a) => a.cle)).toEqual(["plafond-mois"]);
  });
  it("plafond nul ou donnée illisible : rien", () => {
    expect(
      alertesDepense({ jourUsd: 1, moisUsd: 1, plafondJourUsd: 0, plafondMoisUsd: 0 }),
    ).toEqual([]);
    expect(alertesDepense(null)).toEqual([]);
  });
});

describe("page en panne et désindexation", () => {
  it("une alerte par page en panne ; null = rien", () => {
    expect(alertesPagesEnPanne([{ chemin: "/fr/audit", code: "HTTP 500" }])).toHaveLength(1);
    expect(alertesPagesEnPanne(null)).toEqual([]);
    expect(alertesPagesEnPanne([])).toEqual([]);
  });
  const ligne = (jours: number, couverture: string, verdict: string | null) => ({
    chemin: "/fr/audit",
    inspecteLe: new Date(MAINTENANT.getTime() - jours * 86_400_000),
    verdict,
    couverture,
  });
  it("indexée puis non indexée : alerte", () => {
    const a = alertesDesindexation(
      [ligne(1, "Excluded by noindex tag", "NEUTRAL"), ligne(10, "Submitted and indexed", "PASS")],
      MAINTENANT,
    );
    expect(a.map((x) => x.cle)).toEqual(["desindexee:/fr/audit"]);
  });
  it("jamais indexée, état illisible, ancienne ou encore indexée : rien", () => {
    expect(
      alertesDesindexation(
        [ligne(1, "Excluded by noindex tag", "NEUTRAL"), ligne(10, "Excluded", "NEUTRAL")],
        MAINTENANT,
      ),
    ).toEqual([]);
    expect(
      alertesDesindexation(
        [ligne(1, "???", null), ligne(10, "Submitted and indexed", "PASS")],
        MAINTENANT,
      ),
    ).toEqual([]);
    expect(
      alertesDesindexation(
        [
          ligne(9, "Excluded by noindex tag", "NEUTRAL"),
          ligne(20, "Submitted and indexed", "PASS"),
        ],
        MAINTENANT,
      ),
    ).toEqual([]);
    expect(
      alertesDesindexation(
        [ligne(1, "Submitted and indexed", "PASS"), ligne(10, "Submitted and indexed", "PASS")],
        MAINTENANT,
      ),
    ).toEqual([]);
    expect(alertesDesindexation(null, MAINTENANT)).toEqual([]);
  });
});

describe("sonde des pages", () => {
  const pause = async () => undefined;
  it("deux essais : une panne d'un seul essai n'alerte pas", async () => {
    let n = 0;
    const f = vi.fn(async () => new Response("", { status: n++ === 0 ? 503 : 200 }));
    expect(await sonderPages(f as unknown as typeof fetch, pause)).toEqual([]);
  });
  it("500 deux fois : page en panne", async () => {
    const f = vi.fn(
      async (u: string | URL | Request) =>
        new Response("", { status: String(u).endsWith("/fr/audit") ? 500 : 200 }),
    );
    const r = await sonderPages(f as unknown as typeof fetch, pause);
    expect(r).toEqual([{ chemin: "/fr/audit", code: "HTTP 500" }]);
  });
  it("tout muet (réseau du worker) : indisponible, null", async () => {
    const f = vi.fn(async () => {
      throw new Error("réseau");
    });
    expect(await sonderPages(f as unknown as typeof fetch, pause)).toBeNull();
  });
});

describe("courriel", () => {
  it("français, lien console, aucune requête de recherche", () => {
    const m = construireCourrielAlertes(
      alertesPagesEnPanne([{ chemin: "/fr/audit", code: "HTTP 500" }]),
      "https://axion-ia.com/fr/x/content-gen/pilotage",
    );
    expect(m.subject).toContain("1 problème à regarder");
    expect(m.text).toContain("Quoi faire");
    expect(m.html).toContain("https://axion-ia.com/fr/x/content-gen/pilotage");
  });
  it("pluriel et échappement", () => {
    const m = construireCourrielAlertes(
      [
        { cle: "a", titre: "<b>", quoi: "q", action: "a" },
        { cle: "b", titre: "t", quoi: "q", action: "a" },
      ],
      "https://x",
    );
    expect(m.subject).toContain("2 problèmes");
    expect(m.html).toContain("&lt;b&gt;");
  });
});

describe("tâche : interrupteur, anti-répétition, sources indisponibles", () => {
  const ENV_ON = {
    CONTENT_PILOTAGE_SEO: "true",
    CONTENT_PILOTAGE_ALERTES: "true",
    DATABASE_URL: "postgresql://u:p@db:5432/x",
    NEXT_PUBLIC_SITE_URL: "https://axion-ia.com",
  };
  function fabrique(opts: {
    env?: Record<string, string>;
    statutPage?: number;
    depense?: DepsAlertes["lireDepense"];
    redisSet?: () => Promise<unknown>;
    envoyer?: DepsAlertes["envoyer"];
    prismaPanne?: boolean;
    registre?: unknown;
    apparences?: unknown;
  }) {
    const store = new Set<string>();
    const lire = opts.prismaPanne
      ? vi.fn(async () => {
          throw new Error("base");
        })
      : vi.fn(async () => []);
    const prisma = {
      gscImportRun: { findFirst: vi.fn(async () => null), findMany: lire },
      gscPageJour: { groupBy: lire },
      seoOpportunite: { findMany: lire },
      gscRequete: { findMany: lire },
      gscPageRequeteJour: { groupBy: lire },
      gscInspection: { findMany: lire },
      contentGenConfig: {
        findMany: lire,
        findUnique: vi.fn(async (a: { where: { key: string } }) =>
          a.where.key === "seo_registre_urls_disparues" && opts.registre !== undefined
            ? { value: opts.registre }
            : a.where.key === CLE_APPARENCES && opts.apparences !== undefined
              ? { value: opts.apparences }
              : null,
        ),
      },
      $queryRaw: lire,
    } as unknown as DepsAlertes["prisma"];
    const redis = {
      set: vi.fn(
        opts.redisSet ??
          (async (...a: unknown[]) => {
            const k = String(a[0]);
            if (store.has(k)) return null;
            store.add(k);
            return "OK";
          }),
      ),
      del: vi.fn(async (...ks: string[]) => {
        ks.forEach((k) => store.delete(k));
      }),
    };
    const envoyer = vi.fn(opts.envoyer ?? (async () => ({ messageId: "m1" })));
    const journaliser = vi.fn(async () => undefined);
    const deps: DepsAlertes = {
      prisma,
      redis,
      envoyer,
      journaliser,
      env: { ...ENV_ON, ...(opts.env ?? {}) },
      fetcher: (async () => new Response("", { status: opts.statutPage ?? 200 })) as typeof fetch,
      pause: async () => undefined,
      maintenant: () => MAINTENANT,
      lireDepense: opts.depense ?? (async () => null),
    };
    return { deps, redis, envoyer, journaliser };
  }

  describe("apparences : fraîcheur de la donnée (48 h)", () => {
    function relevé(calculeLe: Date) {
      const fin = new Date(MAINTENANT.getTime() - 86_400_000).toISOString().slice(0, 10);
      const jour = (i: number) =>
        new Date(Date.parse(fin) - i * 86_400_000).toISOString().slice(0, 10);
      const lignes = Array.from({ length: 10 }, (_, i) => ({
        date: jour(i),
        apparence: "VIDEO",
        clics: 0,
        impressions: i < 3 ? 0 : 100,
      })).filter((l) => l.impressions > 0);
      const t = { etat: "ok", parDate: true, lignes };
      return {
        calculeLe: calculeLe.toISOString(),
        debut: jour(88),
        fin: jour(3),
        types: { web: { etat: "ok", parDate: true, lignes: [] } },
        court: {
          debut: jour(9),
          fin,
          premierJourIncomplet: new Date(Date.parse(fin) + 86_400_000).toISOString().slice(0, 10),
          types: { web: t },
        },
      };
    }
    const env = { GSC_APPARENCES_ENABLED: "true" };
    it("donnée fraîche : l'alerte part", async () => {
      const f = fabrique({ env, apparences: relevé(new Date(MAINTENANT.getTime() - 3_600_000)) });
      const r = await tacheAlertes(f.deps);
      expect(r).toEqual({ issue: "fait", detectees: 1, envoyees: 1 });
    });
    it("donnée de plus de 48 h : silence", async () => {
      const f = fabrique({
        env,
        apparences: relevé(new Date(MAINTENANT.getTime() - 49 * 3_600_000)),
      });
      expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
    });
  });
  it("éteint par défaut : rien lu, rien envoyé", async () => {
    const { deps, envoyer, redis } = fabrique({ env: { CONTENT_PILOTAGE_ALERTES: "" } });
    expect(await tacheAlertes(deps)).toEqual({ issue: "saute", motif: "alertes_eteintes" });
    for (const v of ["1", "TRUE", " true"]) {
      const f = fabrique({ env: { CONTENT_PILOTAGE_ALERTES: v } });
      expect(await tacheAlertes(f.deps)).toMatchObject({ issue: "saute" });
    }
    expect(envoyer).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();
  });
  it("pilotage éteint ou build stub : saute", async () => {
    expect(await tacheAlertes(fabrique({ env: { CONTENT_PILOTAGE_SEO: "" } }).deps)).toEqual({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
    expect(
      await tacheAlertes(fabrique({ env: { DATABASE_URL: "postgresql://a@stub.invalid/x" } }).deps),
    ).toEqual({ issue: "saute", motif: "stub" });
  });
  it("tout va bien : aucun e-mail", async () => {
    const f = fabrique({});
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
    expect(f.envoyer).not.toHaveBeenCalled();
  });
  it("sources indisponibles (base en panne, dépense illisible) : aucune fausse alerte", async () => {
    const f = fabrique({
      prismaPanne: true,
      depense: async () => {
        throw new Error("x");
      },
    });
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
    expect(f.envoyer).not.toHaveBeenCalled();
  });
  it("problèmes groupés en UN seul e-mail, au destinataire du rapport hebdomadaire", async () => {
    const f = fabrique({
      statutPage: 500,
      depense: async () => ({ jourUsd: 1.9, moisUsd: 29, plafondJourUsd: 2, plafondMoisUsd: 30 }),
    });
    const r = await tacheAlertes(f.deps);
    expect(r).toMatchObject({ issue: "fait", envoyees: 14 });
    expect(f.envoyer).toHaveBeenCalledTimes(1);
    const arg = f.envoyer.mock.calls[0]![0];
    expect(arg.to).toBeTruthy();
    expect(arg.text).toContain("Quoi faire");
    expect(arg.text).toContain("/content-gen/pilotage");
    expect(f.journaliser).toHaveBeenCalledWith(expect.objectContaining({ statut: "sent" }));
  });
  it("jamais deux fois la même alerte en 24 h", async () => {
    const f = fabrique({
      depense: async () => ({ jourUsd: 1.9, moisUsd: 0, plafondJourUsd: 2, plafondMoisUsd: 30 }),
    });
    expect(await tacheAlertes(f.deps)).toMatchObject({ envoyees: 1 });
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 1, envoyees: 0 });
    expect(f.envoyer).toHaveBeenCalledTimes(1);
    const posee = f.redis.set.mock.calls[0]!;
    expect(posee.slice(2)).toEqual(["EX", 86400, "NX"]);
  });
  it("envoi raté : clés libérées pour réessayer, erreur remontée", async () => {
    let echec = true;
    const f = fabrique({
      depense: async () => ({ jourUsd: 1.9, moisUsd: 0, plafondJourUsd: 2, plafondMoisUsd: 30 }),
      envoyer: async () => {
        if (echec) throw new Error("smtp");
        return { messageId: "m2" };
      },
    });
    await expect(tacheAlertes(f.deps)).rejects.toThrow("smtp");
    expect(f.journaliser).toHaveBeenCalledWith(expect.objectContaining({ statut: "failed" }));
    echec = false;
    expect(await tacheAlertes(f.deps)).toMatchObject({ envoyees: 1 });
  });
  it("registre des sorties du plan : plus de 20 URL sorties dans la journée = une alerte", async () => {
    const disparues = Object.fromEntries(
      Array.from({ length: 21 }, (_, i) => [`https://axion-ia.com/fr/p${i}`, { le: "2026-12-04" }]),
    );
    const f = fabrique({
      registre: {
        version: 1,
        dernierTotal: 500,
        dernierJour: "2026-12-04",
        dernierPassage: { jour: "2026-12-04", issue: "fait" },
        disparues,
      },
    });
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 1, envoyees: 1 });
    expect(f.envoyer.mock.calls[0]![0].text).toContain("21");
  });
  it("Redis illisible : on se tait", async () => {
    const f = fabrique({
      depense: async () => ({ jourUsd: 1.9, moisUsd: 0, plafondJourUsd: 2, plafondMoisUsd: 30 }),
      redisSet: async () => {
        throw new Error("redis");
      },
    });
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "saute", motif: "redis_indisponible" });
    expect(f.envoyer).not.toHaveBeenCalled();
  });
});

describe("sorties du plan du site (P-technique-2)", () => {
  const jour = "2026-12-04";
  it("alerte au-delà de 20 URL sorties dans la journée, pas à 20", () => {
    expect(SEUIL_SORTIES_PAR_JOUR).toBe(20);
    const l = (n: number) => ({ jour, sortiesDuJour: n, passage: { jour, issue: "fait" } });
    expect(alertesSortiesPlan(l(20), MAINTENANT)).toEqual([]);
    expect(alertesSortiesPlan(l(21), MAINTENANT).map((a) => a.cle)).toEqual(["sorties-plan"]);
  });

  it("alerte « plan illisible » quand le dernier passage n'a pas pu lire le plan", () => {
    const a = alertesSortiesPlan(
      { jour: "2026-12-01", sortiesDuJour: 0, passage: { jour, issue: "plan_illisible" } },
      MAINTENANT,
    );
    expect(a.map((x) => x.cle)).toEqual(["plan-illisible"]);
  });

  it("alerte « plan tronqué » et « plan vide », avec la procédure de réamorçage", () => {
    for (const issue of ["plan_tronque", "plan_vide"]) {
      const a = alertesSortiesPlan(
        { jour: "2026-12-01", sortiesDuJour: 0, passage: { jour, issue } },
        MAINTENANT,
      );
      expect(a.map((x) => x.cle)).toEqual([issue.replace("_", "-")]);
      expect(a[0]?.action).toContain("reamorcerRegistreDisparues");
      expect(a[0]?.action).toContain("dernierTotal");
    }
  });

  it("se tait : registre absent, passage trop ancien, passage sain", () => {
    expect(alertesSortiesPlan(null, MAINTENANT)).toEqual([]);
    expect(
      alertesSortiesPlan(
        { jour: "2026-11-20", sortiesDuJour: 99, passage: { jour: "2026-11-20", issue: "fait" } },
        MAINTENANT,
      ),
    ).toEqual([]);
    expect(
      alertesSortiesPlan({ jour, sortiesDuJour: 3, passage: { jour, issue: "fait" } }, MAINTENANT),
    ).toEqual([]);
  });
});

describe("robots d'IA de recherche refusés (P-obs-7)", () => {
  const lu = (requetes: number, refus: number, mesureLe = "2026-12-04T05:00:00Z") => ({
    mesureLe,
    robots: [{ robot: "oai-searchbot", requetes, refus }],
  });
  it("déclenchée : ≥ 20 requêtes et plus de 5 % de refus", () => {
    const a = alertesRobotsIaRefuses(lu(20, 2), MAINTENANT);
    expect(a.map((x) => x.cle)).toEqual(["robot-ia-refuse-oai-searchbot"]);
    expect(a[0]?.quoi).toContain("10 %");
  });
  it("non déclenchée : 5 % pile, trop peu de requêtes, donnée ancienne ou absente", () => {
    expect(alertesRobotsIaRefuses(lu(100, 5), MAINTENANT)).toEqual([]);
    expect(alertesRobotsIaRefuses(lu(19, 19), MAINTENANT)).toEqual([]);
    expect(alertesRobotsIaRefuses(lu(100, 50, "2026-11-20T00:00:00Z"), MAINTENANT)).toEqual([]);
    expect(alertesRobotsIaRefuses(null, MAINTENANT)).toEqual([]);
  });
});
