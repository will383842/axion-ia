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
    maintenant?: () => Date;
    listerSitemaps?: DepsAlertes["listerSitemaps"];
    store?: Map<string, string>;
    registre?: unknown;
  }) {
    const memoire = opts.store ?? new Map<string, string>();
    const store = {
      has: (k: string) => memoire.has(k),
      add: (k: string) => memoire.set(k, "1"),
      delete: (k: string) => memoire.delete(k),
    };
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
            : null,
        ),
        upsert: vi.fn(async () => ({})),
      },
      $queryRaw: lire,
    } as unknown as DepsAlertes["prisma"];
    const redis = {
      set: vi.fn(
        opts.redisSet ??
          (async (...a: unknown[]) => {
            const k = String(a[0]);
            if (store.has(k)) return null;
            memoire.set(k, String(a[1]));
            return "OK";
          }),
      ),
      get: vi.fn(async (k: string) => memoire.get(k) ?? null),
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
      maintenant: opts.maintenant ?? (() => MAINTENANT),
      ...(opts.listerSitemaps ? { listerSitemaps: opts.listerSitemaps } : {}),
      lireDepense: opts.depense ?? (async () => null),
    };
    return { deps, redis, envoyer, journaliser };
  }

  it("les alertes Bing sont bien collectées (relevé élargi allumé)", async () => {
    const f = fabrique({ env: { BING_RELEVE_ELARGI_ENABLED: "true" } });
    Object.assign(f.deps.prisma, {
      seoMotifJour: {
        findMany: vi.fn(async () => [{ date: MAINTENANT, motif: "cle_refusee", nombre: 1 }]),
      },
    });
    await tacheAlertes(f.deps);
    expect(f.envoyer.mock.calls[0]?.[0].text).toContain("Clé Bing refusée");
  });

  const releveEntite = (f: ReturnType<typeof fabrique>, grave = false) =>
    Object.assign(f.deps.prisma.contentGenConfig, {
      findUnique: vi.fn(async (a: { where: { key: string } }) =>
        a.where.key === "seo_entite_dernier"
          ? {
              value: {
                releveLe: new Date(MAINTENANT.getTime() - 86_400_000).toISOString(),
                ecarts: [
                  {
                    cle: "entite-siege",
                    titre: "Siège",
                    quoi: "q",
                    action: "a",
                    ...(grave ? { grave } : {}),
                  },
                ],
              },
            }
          : null,
      ),
    });

  it("sonde entité éteinte : le dernier relevé n'envoie plus rien", async () => {
    const f = fabrique({});
    releveEntite(f);
    expect(await tacheAlertes(f.deps)).toMatchObject({ detectees: 0 });
    expect(f.envoyer).not.toHaveBeenCalled();
  });

  it("sonde entité allumée : relevé mensuel, donc un e-mail par mois et non par jour", async () => {
    for (const [grave, duree] of [
      [false, 28 * 86_400],
      [true, 86_400],
    ] as const) {
      const f = fabrique({ env: { ENTITE_SONDE_ENABLED: "true" } });
      releveEntite(f, grave);
      expect(await tacheAlertes(f.deps)).toMatchObject({ detectees: 1, envoyees: 1 });
      const pose = vi
        .mocked(f.redis.set)
        .mock.calls.find((a: unknown[]) => String(a[0]).endsWith("entite-siege"));
      expect(pose?.[3]).toBe(duree);
    }
  });

  it("images et vidéos : l'alerte ne lit que les jours qu'elle compare", async () => {
    const f = fabrique({ env: { SEO_IMAGES_VIDEOS_ENABLED: "true" } });
    const groupBy = vi.fn(
      async (_a: { where?: { date?: { gte?: Date }; typeRecherche?: unknown } }) => [],
    );
    Object.assign(f.deps.prisma.gscPageJour, { groupBy });
    await tacheAlertes(f.deps);
    const lue = groupBy.mock.calls.find(([a]) =>
      JSON.stringify(a.where?.typeRecherche ?? "").includes("discover"),
    )?.[0].where?.date?.gte;
    const jours = (MAINTENANT.getTime() - (lue?.getTime() ?? 0)) / 86_400_000;
    // Dernier jour vieux de 10 jours au plus, plus deux semaines comparées.
    expect(jours).toBeGreaterThanOrEqual(24);
    expect(jours).toBeLessThanOrEqual(26);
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
  it("apparences : archive lue seulement avec GSC_APPARENCES_ALERTE_ENABLED", async () => {
    for (const [env, fois] of [
      [{}, 0],
      [{ GSC_APPARENCES_ALERTE_ENABLED: "true" }, 1],
    ] as const) {
      const f = fabrique({ env });
      const findMany = vi.fn(async () => []);
      Object.assign(f.deps.prisma, { gscApparenceJour: { findMany } });
      await tacheAlertes(f.deps);
      expect(findMany).toHaveBeenCalledTimes(fois);
    }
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
  it('alertes de valeur : interrupteur à "true" exact seulement', async () => {
    const { alertesValeurActives } = await import("../tache");
    expect(alertesValeurActives({ SEO_ALERTES_VALEUR_ENABLED: "true" })).toBe(true);
    for (const v of [undefined, "", "1", "TRUE", " true", "true "])
      expect(alertesValeurActives({ SEO_ALERTES_VALEUR_ENABLED: v })).toBe(false);
  });
  it("alertes de valeur : lecture en échec = relevé NON écrasé par une liste vide (pas de faux vert)", async () => {
    const { CLE_ALERTES_VALEUR } = await import("../tache");
    const ecritValeur = (f: ReturnType<typeof fabrique>) =>
      (
        f.deps.prisma.contentGenConfig.upsert as unknown as { mock: { calls: unknown[][] } }
      ).mock.calls.some(
        (c) => (c[0] as { where: { key: string } }).where.key === CLE_ALERTES_VALEUR,
      );
    // Tables des motifs et des adresses absentes, base en panne : rien n'est lu, rien n'est écrit.
    for (const prismaPanne of [false, true]) {
      const f = fabrique({ env: { SEO_ALERTES_VALEUR_ENABLED: "true" }, prismaPanne });
      await tacheAlertes(f.deps);
      expect(ecritValeur(f)).toBe(false);
    }
    // Interrupteur éteint : jamais écrit.
    const eteint = fabrique({});
    await tacheAlertes(eteint.deps);
    expect(ecritValeur(eteint)).toBe(false);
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
  it("jamais deux fois le même problème dans les 24 h", async () => {
    const f = fabrique({
      depense: async () => ({ jourUsd: 1.9, moisUsd: 0, plafondJourUsd: 2, plafondMoisUsd: 30 }),
    });
    expect(await tacheAlertes(f.deps)).toMatchObject({ envoyees: 1 });
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 1, envoyees: 0 });
    expect(f.envoyer).toHaveBeenCalledTimes(1);
    const posee = f.redis.set.mock.calls[0]!;
    expect(posee.slice(2)).toEqual(["EX", 86400, "NX"]);
  });
  it("d'un jour à l'autre : le même problème durable ne renvoie pas de courriel", async () => {
    const store = new Map<string, string>();
    const depense = async () => ({
      jourUsd: 1.9,
      moisUsd: 0,
      plafondJourUsd: 2,
      plafondMoisUsd: 30,
    });
    const jour1 = fabrique({ depense, store, maintenant: () => new Date("2026-12-04T10:00:00Z") });
    const jour2 = fabrique({ depense, store, maintenant: () => new Date("2026-12-05T10:00:00Z") });
    const jour3 = fabrique({ depense, store, maintenant: () => new Date("2026-12-05T16:00:00Z") });
    expect(await tacheAlertes(jour1.deps)).toMatchObject({ envoyees: 1 });
    expect(await tacheAlertes(jour2.deps)).toMatchObject({ detectees: 1, envoyees: 0 });
    expect(await tacheAlertes(jour3.deps)).toMatchObject({ detectees: 1, envoyees: 0 });
    expect(jour2.envoyer).not.toHaveBeenCalled();
    expect(jour1.redis.set.mock.calls[0]![0]).toBe(jour2.redis.set.mock.calls[0]![0]);
  });
  it("niveau information : jamais de courriel, aucune clé posée", async () => {
    const f = fabrique({
      env: { GSC_SITEMAPS_LECTURE_ENABLED: "true" },
      listerSitemaps: async () => ({
        etat: "ok",
        sitemaps: [
          {
            chemin: "https://axion-ia.com/a.xml",
            erreurs: 0,
            avertissements: 4,
            enAttente: false,
            derniereLecture: "2026-12-03T10:00:00Z",
          },
        ],
      }),
    });
    expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
    expect(f.envoyer).not.toHaveBeenCalled();
    expect(f.redis.set).not.toHaveBeenCalledWith(
      expect.stringContaining("sitemap:"),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });
  describe("branchement des plans du site", () => {
    const erreur = {
      chemin: "https://axion-ia.com/a.xml",
      erreurs: 3,
      avertissements: 0,
      enAttente: false,
      derniereLecture: "2026-12-03T10:00:00Z",
    };
    it("éteint sans GSC_SITEMAPS_LECTURE_ENABLED : Google n'est pas appelé", async () => {
      const lister = vi.fn(async () => ({ etat: "ok", sitemaps: [erreur] }));
      const f = fabrique({ listerSitemaps: lister });
      expect(await tacheAlertes(f.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
      expect(lister).not.toHaveBeenCalled();
    });
    it("allumé : un plan en erreur déclenche UN courriel, clé sans jour", async () => {
      const f = fabrique({
        env: { GSC_SITEMAPS_LECTURE_ENABLED: "true" },
        listerSitemaps: async () => ({ etat: "ok", sitemaps: [erreur] }),
      });
      expect(await tacheAlertes(f.deps)).toMatchObject({ envoyees: 1 });
      const cle = String(f.redis.set.mock.calls[0]![0]);
      expect(cle).toContain("sitemap:https://axion-ia.com/a.xml:erreurs");
      expect(cle).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(f.envoyer.mock.calls[0]![0].subject).toMatch(/^Alerte/);
    });
    it("lecture en échec ou état non « ok » : aucune alerte", async () => {
      const casse = fabrique({
        env: { GSC_SITEMAPS_LECTURE_ENABLED: "true" },
        listerSitemaps: async () => {
          throw new Error("google");
        },
      });
      expect(await tacheAlertes(casse.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
      const quota = fabrique({
        env: { GSC_SITEMAPS_LECTURE_ENABLED: "true" },
        listerSitemaps: async () => ({ etat: "quota" }),
      });
      expect(await tacheAlertes(quota.deps)).toEqual({ issue: "fait", detectees: 0, envoyees: 0 });
    });
    it("en attente : la première vue est mémorisée, l'alerte vient après 48 h", async () => {
      const attente = {
        ...erreur,
        erreurs: 0,
        enAttente: true,
        derniereLecture: "2026-12-04T09:00:00Z",
      };
      const store = new Map<string, string>();
      const lister = async () => ({ etat: "ok", sitemaps: [attente] });
      const env = { GSC_SITEMAPS_LECTURE_ENABLED: "true" };
      const j1 = fabrique({
        env,
        store,
        listerSitemaps: lister,
        maintenant: () => new Date("2026-12-04T10:00:00Z"),
      });
      expect(await tacheAlertes(j1.deps)).toMatchObject({ envoyees: 0 });
      expect(store.get("seo-pilotage:sitemap-attente:https://axion-ia.com/a.xml")).toBe(
        "2026-12-04T10:00:00.000Z",
      );
      const j2 = fabrique({
        env,
        store,
        listerSitemaps: lister,
        maintenant: () => new Date("2026-12-05T10:00:00Z"),
      });
      expect(await tacheAlertes(j2.deps)).toMatchObject({ envoyees: 0 });
      const j3 = fabrique({
        env,
        store,
        listerSitemaps: lister,
        maintenant: () => new Date("2026-12-06T11:00:00Z"),
      });
      expect(await tacheAlertes(j3.deps)).toMatchObject({ envoyees: 1 });
    });
    it("plus en attente : la date est oubliée", async () => {
      const store = new Map<string, string>([
        ["seo-pilotage:sitemap-attente:https://axion-ia.com/a.xml", "2026-12-01T00:00:00.000Z"],
      ]);
      const f = fabrique({
        env: { GSC_SITEMAPS_LECTURE_ENABLED: "true" },
        store,
        listerSitemaps: async () => ({
          etat: "ok",
          sitemaps: [{ ...erreur, erreurs: 0, derniereLecture: "2026-12-04T09:00:00Z" }],
        }),
      });
      await tacheAlertes(f.deps);
      expect(store.size).toBe(0);
    });
  });
  it("le sujet du courriel reflète le niveau", () => {
    const info = { cle: "a", titre: "t", quoi: "q", action: "a", niveau: "info" as const };
    const grave = { cle: "b", titre: "t", quoi: "q", action: "a" };
    expect(construireCourrielAlertes([info], "https://x").subject).toMatch(/^Information/);
    expect(construireCourrielAlertes([grave], "https://x").subject).toMatch(/^Alerte/);
    expect(construireCourrielAlertes([info, grave], "https://x").subject).toMatch(/1 problème /);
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
  it("envoi raté : états enregistrés sans alerte envoyée, l'alerte repart au passage suivant", async () => {
    let echec = true;
    const f = fabrique({
      depense: async () => ({ jourUsd: 1.9, moisUsd: 0, plafondJourUsd: 2, plafondMoisUsd: 30 }),
      envoyer: async () => {
        if (echec) throw new Error("smtp");
        return { messageId: "m3" };
      },
    });
    // Base d'états en mémoire : lecture possible, toute écriture est comptée.
    let stocke: unknown = null;
    const upsert = vi.fn(async (a: { update: { value: unknown } }) => {
      stocke = a.update.value;
      return {};
    });
    const cfg = f.deps.prisma.contentGenConfig as unknown as Record<string, unknown>;
    cfg["findUnique"] = vi.fn(async (a: { where: { key: string } }) =>
      a.where.key === "exploration_stats_gsc" || a.where.key === "exploration_sondeur_robots"
        ? null
        : stocke === null
          ? null
          : { value: stocke },
    );
    cfg["upsert"] = upsert;
    await expect(tacheAlertes(f.deps)).rejects.toThrow("smtp");
    // Envoi raté : les états sont enregistrés avec une liste vide (aucune alerte tenue pour envoyée).
    expect(upsert).toHaveBeenCalledTimes(1);
    echec = false;
    expect(await tacheAlertes(f.deps)).toMatchObject({ envoyees: 1 });
    expect(f.envoyer).toHaveBeenCalledTimes(2);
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
  it("départements passés en noindex exprès : aucune alerte de sorties du plan", async () => {
    const disparues = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [
        `https://axion-ia.com/fr/implantations/r/departement/${i}`,
        { le: "2026-12-04", cause: "departement_sans_contenu" },
      ]),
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
    expect(await tacheAlertes(f.deps)).toMatchObject({ detectees: 0 });
    expect(f.envoyer).not.toHaveBeenCalled();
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

  it("alerte « plan tronqué », avec la procédure de réamorçage", () => {
    for (const issue of ["plan_tronque"]) {
      const a = alertesSortiesPlan(
        { jour: "2026-12-01", sortiesDuJour: 0, passage: { jour, issue } },
        MAINTENANT,
      );
      expect(a.map((x) => x.cle)).toEqual([issue.replace("_", "-")]);
      expect(a[0]?.action).toContain("reamorcerRegistreDisparues");
      expect(a[0]?.action).toContain("dernierTotal");
    }
  });

  it("alerte « plan vide » : sa propre action (réparer le plan), sans réamorçage", () => {
    const a = alertesSortiesPlan(
      { jour: "2026-12-01", sortiesDuJour: 0, passage: { jour, issue: "plan_vide" } },
      MAINTENANT,
    );
    expect(a.map((x) => x.cle)).toEqual(["plan-vide"]);
    expect(a[0]?.action).toContain("/sitemap-index.xml");
    expect(a[0]?.action).not.toContain("reamorcer");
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

describe("alertesMotifsJour (K5)", () => {
  const NOW = new Date("2026-12-10T10:00:00Z");
  it("alerte sur un nouveau motif ou une page sortie, une seule alerte", async () => {
    const { alertesMotifsJour } = await import("../detecteurs");
    const a = alertesMotifsJour(
      { jour: "2026-12-10", etatInitial: false, nouveaux: ["soft_404"], entrees: 2 },
      NOW,
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("motifs-2026-12-10");
  });
  it("silence : état initial, relevé trop vieux, rien de neuf, source illisible", async () => {
    const { alertesMotifsJour } = await import("../detecteurs");
    expect(
      alertesMotifsJour(
        { jour: "2026-12-10", etatInitial: true, nouveaux: ["x"], entrees: 1 },
        NOW,
      ),
    ).toEqual([]);
    expect(
      alertesMotifsJour(
        { jour: "2026-12-01", etatInitial: false, nouveaux: ["x"], entrees: 1 },
        NOW,
      ),
    ).toEqual([]);
    expect(
      alertesMotifsJour({ jour: "2026-12-10", etatInitial: false, nouveaux: [], entrees: 0 }, NOW),
    ).toEqual([]);
    expect(alertesMotifsJour(null, NOW)).toEqual([]);
  });
});
