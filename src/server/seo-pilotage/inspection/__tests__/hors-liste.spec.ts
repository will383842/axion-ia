import { describe, expect, it, vi } from "vitest";

import {
  choisirHorsListe,
  estConforme,
  inspectionHorsListeActive,
  tacheInspectionHorsListe,
  type CandidatHorsListe,
  type DepsHorsListe,
} from "../hors-liste";
import { cleQuota, jourPacifique, type MagasinQuota } from "../quota";
import type { ResultatInspection } from "../rotation";

const MAINTENANT = new Date("2026-12-08T07:00:00Z");
const JOUR = 86_400_000;
const ENV_ALLUME = { SEO_INSPECTION_HORS_LISTE_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };

function cand(i: number, surcharge: Partial<CandidatHorsListe> = {}): CandidatHorsListe {
  return {
    adresse: `https://axion-ia.com/fr/p${String(i).padStart(4, "0")}`,
    chemin: `/fr/p${String(i).padStart(4, "0")}`,
    famille: "a_classer",
    etatAttendu: "a_classer",
    vuGscPerfLe: null,
    inspecteLe: null,
    dernierCode: null,
    ...surcharge,
  };
}

function magasin(): MagasinQuota & { etat: Map<string, Record<string, number>> } {
  const etat = new Map<string, Record<string, number>>();
  return {
    etat,
    reserver: async (cle, usage, n, plafondUsage, plafondTotal) => {
      const h = etat.get(cle) ?? {};
      const total = Object.values(h).reduce((a, b) => a + b, 0);
      const deja = h[usage] ?? 0;
      const accorde = Math.max(0, Math.min(n, plafondUsage - deja, plafondTotal - total));
      h[usage] = deja + accorde;
      etat.set(cle, h);
      return accorde;
    },
  };
}

const PASS: ResultatInspection = {
  etat: "ok",
  resultat: {
    verdict: "PASS",
    couverture: "Submitted and indexed",
    canoniqueGoogle: null,
    canoniqueDeclaree: null,
    dernierPassageRobot: null,
  },
};

function prismaFactice(candidats: CandidatHorsListe[]) {
  let lues = candidats;
  let suivies: Array<{ chemin: string }> = [];
  const findMany = vi
    .fn()
    .mockImplementation(async (args: { where: { siteRouteId: unknown } }) =>
      args.where.siteRouteId === null ? lues : suivies,
    );
  const create = vi.fn().mockResolvedValue({});
  const findFirst = vi.fn().mockResolvedValue(null);
  const update = vi.fn().mockResolvedValue({});
  return {
    prisma: {
      seoUrlConnue: {
        findMany,
        update,
        findUnique: vi.fn().mockImplementation(async (a: { where: { adresse: string } }) => {
          const c = lues.find((x) => x.adresse === a.where.adresse);
          return c ? { dernierCode: c.dernierCode } : null;
        }),
      },
      gscInspection: { create, findFirst },
    },
    definir: (l: CandidatHorsListe[]) => {
      lues = l;
    },
    suivies: (l: Array<{ chemin: string }>) => {
      suivies = l;
    },
    findMany,
    create,
    findFirst,
    update,
  };
}

function deps(
  p: ReturnType<typeof prismaFactice>,
  sur: Partial<DepsHorsListe> = {},
): DepsHorsListe {
  return {
    prisma: p.prisma as never,
    magasinQuota: magasin(),
    inspecter: vi.fn().mockResolvedValue(PASS),
    attendre: vi.fn().mockResolvedValue(undefined),
    maintenant: () => MAINTENANT,
    env: ENV_ALLUME,
    ...sur,
  };
}

describe("interrupteur", () => {
  it("éteint par défaut : seul « true » exact + CONTENT_PILOTAGE_SEO allument", () => {
    expect(inspectionHorsListeActive({})).toBe(false);
    expect(inspectionHorsListeActive({ SEO_INSPECTION_HORS_LISTE_ENABLED: "true" })).toBe(false);
    expect(
      inspectionHorsListeActive({ ...ENV_ALLUME, SEO_INSPECTION_HORS_LISTE_ENABLED: "1" }),
    ).toBe(false);
    expect(
      inspectionHorsListeActive({ ...ENV_ALLUME, SEO_INSPECTION_HORS_LISTE_ENABLED: "TRUE" }),
    ).toBe(false);
    expect(inspectionHorsListeActive(ENV_ALLUME)).toBe(true);
  });

  it("éteint ⇒ aucune lecture, aucun appel à Google, aucun quota", async () => {
    const p = prismaFactice([cand(1)]);
    const d = deps(p, { env: {} });
    const r = await tacheInspectionHorsListe(d);
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(p.findMany).not.toHaveBeenCalled();
    expect(d.inspecter).not.toHaveBeenCalled();
    expect((d.magasinQuota as ReturnType<typeof magasin>).etat.size).toBe(0);
  });

  it("base de build (stub.invalid) ⇒ saute sans lire", async () => {
    const p = prismaFactice([cand(1)]);
    const r = await tacheInspectionHorsListe(
      deps(p, {
        env: { ...ENV_ALLUME, DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub" },
      }),
    );
    expect(r).toEqual({ issue: "saute", motif: "build_stub" });
    expect(p.findMany).not.toHaveBeenCalled();
  });

  it("table absente ⇒ « saute : table_absente »", async () => {
    const p = prismaFactice([]);
    p.findMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    expect(await tacheInspectionHorsListe(deps(p))).toEqual({
      issue: "saute",
      motif: "table_absente",
    });
  });
});

describe("choix des adresses", () => {
  it("ne lit que des adresses SANS route suivie (siteRouteId nul)", async () => {
    const p = prismaFactice([cand(1)]);
    await tacheInspectionHorsListe(deps(p));
    expect(p.findMany.mock.calls[0]![0].where).toEqual({ siteRouteId: null });
  });

  it("ne choisit jamais une adresse dont le chemin est celui d'une page suivie (http://, www.)", async () => {
    const p = prismaFactice([
      cand(1, { adresse: "http://axion-ia.com/fr", chemin: "/fr", famille: "http_www" }),
      cand(2),
    ]);
    p.suivies([{ chemin: "/fr" }]);
    const d = deps(p);
    await tacheInspectionHorsListe(d);
    expect(d.inspecter).toHaveBeenCalledTimes(1);
    expect(d.inspecter).toHaveBeenCalledWith("https://axion-ia.com/fr/p0002");
  });

  it("n'écarte jamais une adresse qui porte un siteRouteId (garde de sécurité)", () => {
    const avecRoute = { ...cand(1), siteRouteId: "r1" } as unknown as CandidatHorsListe;
    expect(choisirHorsListe([avecRoute, cand(2)], MAINTENANT, 10).map((c) => c.chemin)).toEqual([
      "/fr/p0002",
    ]);
  });

  it("priorité 1 : « à classer » jamais inspectées ; 2 : vues dans Search Analytics récemment ; 3 : la plus ancienne inspection", () => {
    const aClasserNeuve = cand(1);
    const recente = cand(2, {
      famille: "en",
      etatAttendu: "redirection",
      vuGscPerfLe: new Date(MAINTENANT.getTime() - 3 * JOUR),
      inspecteLe: new Date(MAINTENANT.getTime() - 100 * JOUR),
      dernierCode: "redirection",
    });
    const vieille = cand(3, {
      famille: "en",
      etatAttendu: "redirection",
      inspecteLe: new Date(MAINTENANT.getTime() - 200 * JOUR),
      dernierCode: "redirection",
    });
    const moinsVieille = cand(4, {
      famille: "en",
      etatAttendu: "redirection",
      inspecteLe: new Date(MAINTENANT.getTime() - 80 * JOUR),
      dernierCode: "redirection",
    });
    const sortie = choisirHorsListe(
      [moinsVieille, vieille, recente, aClasserNeuve],
      MAINTENANT,
      10,
    );
    expect(sortie.map((c) => c.chemin)).toEqual([
      "/fr/p0001",
      "/fr/p0002",
      "/fr/p0003",
      "/fr/p0004",
    ]);
  });

  it("stratifie par famille : une famille voulue déjà conforme (< 60 jours) ne dépasse pas 10 % du lot", () => {
    const conformes = Array.from({ length: 100 }, (_, i) =>
      cand(i, {
        famille: "en",
        etatAttendu: "redirection",
        dernierCode: "redirection",
        inspecteLe: new Date(MAINTENANT.getTime() - 10 * JOUR),
      }),
    );
    const autres = Array.from({ length: 100 }, (_, i) =>
      cand(1000 + i, { famille: "faq_track_b", etatAttendu: "noindex_voulu", dernierCode: null }),
    );
    const sortie = choisirHorsListe([...conformes, ...autres], MAINTENANT, 100);
    expect(sortie).toHaveLength(100);
    expect(sortie.filter((c) => c.famille === "en").length).toBeLessThanOrEqual(10);
  });

  it("le plafond de 10 % vaut par famille, pas au total", () => {
    const fam = (nom: string, base: number) =>
      Array.from({ length: 50 }, (_, i) =>
        cand(base + i, {
          famille: nom,
          etatAttendu: "redirection",
          dernierCode: "redirection",
          inspecteLe: new Date(MAINTENANT.getTime() - 10 * JOUR),
        }),
      );
    const sortie = choisirHorsListe([...fam("en", 0), ...fam("http_www", 100)], MAINTENANT, 100);
    expect(sortie.filter((c) => c.famille === "en")).toHaveLength(10);
    expect(sortie.filter((c) => c.famille === "http_www")).toHaveLength(10);
  });

  it("une adresse conforme mais inspectée il y a plus de 60 jours n'est pas plafonnée", () => {
    const vieux = Array.from({ length: 30 }, (_, i) =>
      cand(i, {
        famille: "en",
        etatAttendu: "redirection",
        dernierCode: "redirection",
        inspecteLe: new Date(MAINTENANT.getTime() - 90 * JOUR),
      }),
    );
    expect(choisirHorsListe(vieux, MAINTENANT, 30)).toHaveLength(30);
  });

  it("estConforme : le code Google correspond à l'état attendu", () => {
    expect(estConforme("indexable", "indexe")).toBe(true);
    expect(estConforme("indexable", "noindex")).toBe(false);
    expect(estConforme("noindex_voulu", "noindex")).toBe(true);
    expect(estConforme("noindex_voulu", "indexe")).toBe(false);
    expect(estConforme("redirection", "redirection")).toBe(true);
    expect(estConforme("redirection", "introuvable_404")).toBe(false);
    expect(estConforme("a_classer", "indexe")).toBe(false);
    expect(estConforme("indexable", null)).toBe(false);
  });

  it("rend au plus la taille demandée, et rien s'il n'y a aucun candidat", () => {
    expect(choisirHorsListe([], MAINTENANT, 400)).toEqual([]);
    expect(
      choisirHorsListe(
        Array.from({ length: 900 }, (_, i) => cand(i)),
        MAINTENANT,
        400,
      ),
    ).toHaveLength(400);
  });

  it("deux adresses de même chemin (http:// et https://) : une seule par lot, pour ne pas alterner dans le même historique", () => {
    const a = cand(1, { adresse: "http://axion-ia.com/en/x", chemin: "/en/x" });
    const b = cand(2, { adresse: "https://axion-ia.com/en/x", chemin: "/en/x" });
    const choisies = choisirHorsListe([a, b, cand(3)], MAINTENANT, 400);
    expect(choisies.filter((c) => c.chemin === "/en/x")).toHaveLength(1);
    expect(choisies).toHaveLength(2);
  });
});

describe("passage", () => {
  it("réserve sur l'usage hors_liste (400 au plus), inspecte l'adresse et écrit GscInspection + inventaire", async () => {
    const p = prismaFactice([
      cand(1, { famille: "en", etatAttendu: "redirection", dernierCode: "indexe" }),
    ]);
    p.definir([cand(1, { famille: "en", etatAttendu: "redirection", dernierCode: "indexe" })]);
    const d = deps(p);
    const bilan = await tacheInspectionHorsListe(d);
    expect(bilan).toMatchObject({ issue: "fait", inspectees: 1, ecrites: 1, arret: "fini" });
    expect(d.inspecter).toHaveBeenCalledWith("https://axion-ia.com/fr/p0001");
    const etat = (d.magasinQuota as ReturnType<typeof magasin>).etat;
    expect([...etat.values()][0]).toEqual({ hors_liste: 1 });
    // GscInspection : siteRouteId nul, comme le veut la fiche.
    expect(p.create.mock.calls[0]![0].data).toMatchObject({
      chemin: "/fr/p0001",
      siteRouteId: null,
      verdict: "PASS",
      couverture: "Submitted and indexed",
    });
    // SeoUrlConnue : motif, code, verdict, date ; ancien code gardé (il a changé).
    expect(p.update).toHaveBeenCalledWith({
      where: { adresse: "https://axion-ia.com/fr/p0001" },
      data: {
        dernierMotif: "Submitted and indexed",
        dernierCode: "indexe",
        dernierVerdict: "PASS",
        inspecteLe: MAINTENANT,
      },
    });
  });

  it("garde l'ancien code quand le code change (codePrecedent, codeChangeLe)", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1, { famille: "en", etatAttendu: "redirection", dernierCode: "redirection" })]);
    await tacheInspectionHorsListe(deps(p));
    expect(p.update.mock.calls[0]![0].data).toMatchObject({
      dernierCode: "indexe",
      codePrecedent: "redirection",
      codeChangeLe: MAINTENANT,
    });
  });

  it("n'écrit pas de ligne GscInspection quand aucun champ n'a changé, mais met l'inventaire à jour", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1)]);
    p.findFirst.mockResolvedValue({
      verdict: "PASS",
      couverture: "Submitted and indexed",
      canoniqueGoogle: null,
      canoniqueDeclaree: null,
      dernierPassageRobot: null,
      robotsTxtState: null,
      pageFetchState: null,
      indexingState: null,
      richResultsResult: null,
    });
    const bilan = await tacheInspectionHorsListe(deps(p));
    expect(bilan).toMatchObject({ issue: "fait", inchangees: 1, ecrites: 0 });
    expect(p.create).not.toHaveBeenCalled();
    expect(p.update).toHaveBeenCalledTimes(1);
  });

  it("au plus 300 inspections par jour, même avec 900 candidats", async () => {
    const p = prismaFactice([]);
    p.definir(Array.from({ length: 900 }, (_, i) => cand(i)));
    const d = deps(p);
    const bilan = await tacheInspectionHorsListe(d);
    expect(bilan).toMatchObject({ issue: "fait", inspectees: 300 });
    expect(d.inspecter).toHaveBeenCalledTimes(300);
  });

  it("quota du jour déjà consommé (autres usages au plafond) ⇒ arrêt « quota_jour » sans appel à Google", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1), cand(2)]);
    const m = magasin();
    await m.reserver(cleQuota(jourPacifique(MAINTENANT)), "rotation", 700, 700, 1800);
    await m.reserver(cleQuota(jourPacifique(MAINTENANT)), "suivi", 150, 150, 1800);
    await m.reserver(cleQuota(jourPacifique(MAINTENANT)), "manuel", 200, 200, 1800);
    for (const u of ["verificateur", "enrichis", "diagnostic"]) {
      await m.reserver(cleQuota(jourPacifique(MAINTENANT)), u as never, 200, 200, 1800);
    }
    await m.reserver(cleQuota(jourPacifique(MAINTENANT)), "hors_liste", 300, 300, 1800);
    const d = deps(p, { magasinQuota: m });
    expect(await tacheInspectionHorsListe(d)).toMatchObject({
      issue: "fait",
      arret: "quota_jour",
      inspectees: 0,
    });
    expect(d.inspecter).not.toHaveBeenCalled();
  });

  it("quota Google / identifiants absents ⇒ arrêt propre", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1), cand(2)]);
    const d = deps(p, { inspecter: vi.fn().mockResolvedValue({ etat: "quota" }) });
    expect(await tacheInspectionHorsListe(d)).toMatchObject({
      arret: "quota_google",
      inspectees: 0,
    });
    const d2 = deps(p, { inspecter: vi.fn().mockResolvedValue({ etat: "identifiants_absents" }) });
    expect(await tacheInspectionHorsListe(d2)).toMatchObject({ arret: "identifiants_absents" });
  });

  it("cinq erreurs de suite ⇒ arrêt « erreurs_de_suite »", async () => {
    const p = prismaFactice([]);
    p.definir(Array.from({ length: 20 }, (_, i) => cand(i)));
    const d = deps(p, { inspecter: vi.fn().mockResolvedValue({ etat: "erreur" }) });
    const bilan = await tacheInspectionHorsListe(d);
    expect(bilan).toMatchObject({ arret: "erreurs_de_suite", echecs: 5 });
    expect(p.create).not.toHaveBeenCalled();
  });

  it("respecte le débit : attend l'intervalle minimal entre deux appels, pas avant le premier", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1), cand(2), cand(3)]);
    const d = deps(p);
    await tacheInspectionHorsListe(d);
    expect(d.attendre).toHaveBeenCalledTimes(2);
    expect(d.attendre).toHaveBeenCalledWith(200);
  });

  it("recopie dans l'inventaire en erreur ⇒ comptée dans « inventaireEchecs » (le journal le dit)", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1), cand(2)]);
    p.update.mockRejectedValue(new Error("connexion perdue"));
    const bilan = await tacheInspectionHorsListe(deps(p));
    expect(bilan).toMatchObject({ issue: "fait", inspectees: 2, inventaireEchecs: 2 });
  });

  it("recopie réussie ⇒ inventaireEchecs vaut 0", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1)]);
    const bilan = await tacheInspectionHorsListe(deps(p));
    expect(bilan).toMatchObject({ issue: "fait", inventaireEchecs: 0 });
  });

  it("table de l'inventaire disparue en cours de route ⇒ saute proprement", async () => {
    const p = prismaFactice([]);
    p.definir([cand(1)]);
    p.update.mockRejectedValue(Object.assign(new Error("colonne absente"), { code: "P2022" }));
    expect(await tacheInspectionHorsListe(deps(p))).toEqual({
      issue: "saute",
      motif: "table_absente",
    });
  });
});

describe("imports du module", () => {
  it("ne dépend ni de l'API Google ni de Telegram (l'appel est injecté)", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/server/seo-pilotage/inspection/hors-liste.ts", "utf8");
    expect(src).not.toMatch(/gsc-client|telegram|from "@\/lib\/redis"/);
  });
});

describe("adresses que Google refuse toujours (répétition du 24/12)", () => {
  /** Mémoire des échecs partagée d'un jour à l'autre, comme dans Redis. */
  function memoire() {
    const m = new Map<string, number>();
    return {
      m,
      lire: async () => m as ReadonlyMap<string, number>,
      noter: async (adresse: string, quand: Date) => void m.set(adresse, quand.getTime()),
    };
  }
  const refusees = new Set([1, 2, 3, 4, 5, 6].map((i) => cand(i).adresse));
  const inspecter = async (url: string): Promise<ResultatInspection> =>
    refusees.has(url) ? { etat: "erreur" } : PASS;

  it("six refus en tête ne bloquent pas les jours suivants : la file avance", async () => {
    const echecs = memoire();
    const p = prismaFactice(Array.from({ length: 50 }, (_, i) => cand(i + 1)));
    const jour1 = await tacheInspectionHorsListe(deps(p, { inspecter, echecs }));
    expect(jour1).toMatchObject({ inspectees: 0, echecs: 5, arret: "erreurs_de_suite" });
    const jour2 = await tacheInspectionHorsListe(
      deps(p, { inspecter, echecs, maintenant: () => new Date(MAINTENANT.getTime() + JOUR) }),
    );
    expect(jour2).toMatchObject({ inspectees: 44 });
  });

  it("une adresse refusée est retentée après 30 jours, en fin de lot, même si le lot est plein", () => {
    const refus = (jours: number) =>
      new Map([[cand(1).adresse, MAINTENANT.getTime() - jours * JOUR]]);
    const ordre = (jours: number) =>
      choisirHorsListe(
        [1, 2, 3, 4].map((i) => cand(i)),
        MAINTENANT,
        3,
        refus(jours),
      ).map((c) => c.chemin);
    expect(ordre(1)).toEqual(["/fr/p0002", "/fr/p0003", "/fr/p0004"]);
    expect(ordre(31)).toEqual(["/fr/p0002", "/fr/p0003", "/fr/p0001"]);
  });

  it("une adresse inspectée depuis son refus reprend son rang", () => {
    const guerie = cand(1, { inspecteLe: new Date(MAINTENANT.getTime() - 5 * JOUR) });
    const autre = cand(2, { inspecteLe: new Date(MAINTENANT.getTime() - 2 * JOUR) });
    const refus = new Map([[guerie.adresse, MAINTENANT.getTime() - 10 * JOUR]]);
    expect(choisirHorsListe([autre, guerie], MAINTENANT, 10, refus)[0]).toBe(guerie);
  });

  it("trente refus anciens ne bloquent pas de nouveau la tâche un mois plus tard", async () => {
    const vieux = new Set(Array.from({ length: 30 }, (_, i) => cand(i + 1).adresse));
    const echecs = memoire();
    for (const a of vieux) echecs.m.set(a, MAINTENANT.getTime() - 31 * JOUR);
    const p = prismaFactice(Array.from({ length: 500 }, (_, i) => cand(i + 1)));
    const r = await tacheInspectionHorsListe(
      deps(p, {
        echecs,
        inspecter: async (url) => (vieux.has(url) ? { etat: "erreur" } : PASS),
      }),
    );
    expect(r).toMatchObject({ inspectees: 296, echecs: 4, arret: "fini" });
  });

  it("mémoire en panne : le passage continue comme avant", async () => {
    const panne = async (): Promise<never> => {
      throw new Error("redis");
    };
    const p = prismaFactice([cand(1), cand(9)]);
    const r = await tacheInspectionHorsListe(
      deps(p, { inspecter, echecs: { lire: panne, noter: panne } }),
    );
    expect(r).toMatchObject({ issue: "fait", inspectees: 1, echecs: 1, arret: "fini" });
  });
});
