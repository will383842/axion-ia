/**
 * Défaut 537 : une série de redémarrages du worker (mises en ligne, réglages posés coup sur coup) ne
 * doit ni perdre l'avance d'une tâche longue, ni lui faire refaire ou sauter une page.
 */
import { describe, expect, it, vi } from "vitest";

import { ArretTache, pauseQuiSarrete } from "../arret";
import { tacheCoherencePlan } from "../coherence-plan";
import { tacheEchantillonFamilles } from "../inspection/echantillon-familles";
import { tacheInspectionHorsListe } from "../inspection/hors-liste";
import { deplierEtat, passageLiens } from "../liens/rotation";
import { tacheSondes } from "../sondes";

const BASE = "https://axion-ia.com";
const MAINTENANT = () => new Date("2026-12-25T05:00:00Z");

function configMemoire() {
  let valeur: unknown;
  return {
    contentGenConfig: {
      findUnique: async () => (valeur === undefined ? null : { value: valeur }),
      upsert: async (a: { update: { value: unknown } }) => {
        valeur = a.update.value;
      },
    },
    lire: () => valeur as Record<string, never>,
  };
}

/** Vrai après `n` lectures : comme un SIGTERM reçu en plein passage. */
const arretApres = (n: number) => {
  let vus = 0;
  return () => ++vus > n;
};

describe("contrôle du plan du site", () => {
  const URLS = Array.from({ length: 30 }, (_, i) => `${BASE}/fr/p${i}`);
  const lues: string[] = [];
  const liensLus: string[] = [];
  const fetchImpl = (async (u: string | URL, init?: RequestInit) => {
    const url = String(u);
    if (url.endsWith("/sitemap-index.xml"))
      return new Response(`<sitemap><loc>${BASE}/s.xml</loc></sitemap>`);
    if (url.endsWith("/s.xml"))
      return new Response(URLS.map((x) => `<url><loc>${x}</loc></url>`).join(""));
    if (url.endsWith("/robots.txt")) return new Response("");
    if (init?.method === "HEAD") {
      liensLus.push(url);
      return new Response("", { status: url.endsWith("/lien-p7") ? 404 : 200 });
    }
    lues.push(url);
    const nom = url.split("/").pop();
    return new Response(
      `<html><head><link rel="canonical" href="${url}"></head><body><a href="/fr/lien-${nom}">x</a></body></html>`,
      { headers: { "content-type": "text/html" } },
    );
  }) as unknown as typeof fetch;
  const passer = (
    prisma: unknown,
    arretDemande?: () => boolean,
    alerter = vi.fn(async () => true),
  ) =>
    tacheCoherencePlan({
      prisma: prisma as never,
      env: { SEO_COHERENCE_PLAN_ENABLED: "true" },
      base: BASE,
      fetchImpl,
      maintenant: MAINTENANT,
      pause: async () => {},
      arretDemande,
      alerter,
    });

  it("coupé six fois, il finit : chaque URL et chaque lien vus une seule fois, même résultat", async () => {
    const db = configMemoire();
    let coupures = 0;
    for (let i = 0; i < 6; i++) {
      const r = await passer(db, arretApres(i === 5 ? 12 : 6));
      expect(r).toMatchObject({ issue: "fait", termine: false, interrompu: true });
      coupures += 1;
    }
    let r = await passer(db);
    expect(r).toMatchObject({ issue: "fait", termine: true });
    expect(r).not.toHaveProperty("interrompu");
    expect(coupures).toBe(6);
    expect([...lues].sort()).toEqual([...URLS].sort());
    expect(new Set(liensLus).size).toBe(30);
    expect(liensLus).toHaveLength(30);
    expect(db.lire()).toMatchObject({
      termine: true,
      ok: 30,
      liens: { verifies: 30, casses: 1, rediriges: 0 },
    });
    expect(db.lire()).not.toHaveProperty("liensEnAttente");
    r = await passer(db);
    expect(r).toEqual({ issue: "saute", motif: "deja_fait" });
  });

  it("coupé pendant les liens, toutes les URL lues : le jour n'est pas déclaré terminé", async () => {
    const db = configMemoire();
    const alerter = vi.fn(async () => true);
    // 30 URL, 2 fins de voie, puis 3 liens.
    expect(await passer(db, arretApres(35), alerter)).toMatchObject({
      controlees: 30,
      termine: false,
      interrompu: true,
    });
    expect(alerter).not.toHaveBeenCalled();
    expect(await passer(db, undefined, alerter)).toMatchObject({ controlees: 0, termine: true });
    expect(alerter).toHaveBeenCalledTimes(1);
  });
});

describe("maillage", () => {
  const plan = Array.from({ length: 20 }, (_, i) => `/fr/p${String(i).padStart(2, "0")}`);
  const passer = (st: { v: unknown }, lues: string[], arretDemande?: () => boolean) =>
    passageLiens({
      lirePlan: async () => plan,
      lirePage: async (c) => {
        lues.push(c);
        return { statut: 200, liens: [] };
      },
      stockage: {
        lire: async () => st.v,
        ecrire: async (e) => {
          st.v = JSON.parse(JSON.stringify(e));
        },
      },
      env: { LIENS_PILOTAGE_ENABLED: "true" },
      arretDemande,
    });

  it("coupé, il garde les pages lues et repart à la suivante ; aucun cycle bouclé trop tôt", async () => {
    const st = { v: null as unknown };
    const lues: string[] = [];
    expect(await passer(st, lues, arretApres(7))).toMatchObject({
      interrompu: true,
      traitees: 7,
      cycleBoucle: false,
    });
    expect(deplierEtat(st.v)!.curseur).toBe("/fr/p06");
    // Coupé avant la première page : rien ne bouge.
    expect(await passer(st, lues, () => true)).toMatchObject({ interrompu: true, traitees: 0 });
    expect(deplierEtat(st.v)!.curseur).toBe("/fr/p06");
    expect(await passer(st, lues)).toMatchObject({ interrompu: false, cycleBoucle: true });
    expect(lues).toEqual(plan);
  });
});

describe("inspections sous quota", () => {
  const PASS = {
    etat: "ok" as const,
    resultat: {
      verdict: "PASS",
      couverture: "Submitted and indexed",
      canoniqueGoogle: null,
      canoniqueDeclaree: null,
      dernierPassageRobot: null,
    },
  };

  it("échantillon par famille : les relevés déjà faits sont écrits, la suite ne les refait pas", async () => {
    const db = configMemoire();
    const vues: string[] = [];
    const reserver = vi.fn(async () => 1);
    const passer = (arretDemande?: () => boolean) =>
      tacheEchantillonFamilles({
        prisma: {
          ...db,
          seoUrlConnue: {
            findMany: async () =>
              Array.from({ length: 10 }, (_, i) => ({ chemin: `/fr/blog/a${i}` })),
          },
        } as never,
        magasinQuota: { reserver } as never,
        inspecter: async (u) => {
          vues.push(u);
          return PASS as never;
        },
        attendre: async () => {},
        maintenant: MAINTENANT,
        env: { INSPECTION_FAMILLES_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" },
        arretDemande,
      });
    expect(await passer(arretApres(4))).toMatchObject({ inspectees: 4, arret: "arret_worker" });
    expect(await passer()).toMatchObject({ inspectees: 6, arret: "fini" });
    expect(new Set(vues).size).toBe(10);
    // Aucun quota réservé pour une page non demandée.
    expect(reserver).toHaveBeenCalledTimes(10);
  });

  it("hors liste : s'arrête entre deux adresses, sans quota réservé pour rien", async () => {
    const reserver = vi.fn(async () => 1);
    const r = await tacheInspectionHorsListe({
      prisma: {
        seoUrlConnue: {
          findMany: async (a: { where: { siteRouteId: unknown } }) =>
            a.where.siteRouteId === null
              ? Array.from({ length: 9 }, (_, i) => ({
                  adresse: `${BASE}/fr/x${i}`,
                  chemin: `/fr/x${i}`,
                  famille: "a_classer",
                  etatAttendu: "a_classer",
                  vuGscPerfLe: null,
                  inspecteLe: null,
                  dernierCode: null,
                }))
              : [],
          findUnique: async () => ({ dernierCode: null }),
          update: async () => ({}),
        },
        gscInspection: { findFirst: async () => null, create: async () => ({}) },
      } as never,
      magasinQuota: { reserver } as never,
      inspecter: async () => PASS as never,
      attendre: async () => {},
      maintenant: MAINTENANT,
      env: { SEO_INSPECTION_HORS_LISTE_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" },
      arretDemande: arretApres(3),
    });
    expect(r).toMatchObject({ issue: "fait", inspectees: 3, arret: "arret_worker" });
    expect(reserver).toHaveBeenCalledTimes(3);
  });
});

describe("tâches qui n'écrivent qu'à la fin", () => {
  it("une longue attente est coupée en une seconde environ, pas en deux minutes", async () => {
    vi.useFakeTimers();
    try {
      let arret = false;
      const fin = pauseQuiSarrete(() => arret)(120_000).then(
        () => "au bout",
        (e: unknown) => e,
      );
      await vi.advanceTimersByTimeAsync(5_000);
      arret = true;
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await fin).toBeInstanceOf(ArretTache);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sans arrêt, la pause dure le temps demandé", async () => {
    await expect(pauseQuiSarrete(undefined)(5)).resolves.toBeUndefined();
  });

  it("sondes : l'arrêt n'est pas pris pour une sonde en erreur, et rien n'est écrit", async () => {
    const upsert = vi.fn();
    await expect(
      tacheSondes({
        prisma: { contentGenConfig: { findUnique: async () => null, upsert } } as never,
        env: { SEO_SONDES_ENABLED: "true" },
        fetcher: (async () => new Response("", { status: 200 })) as never,
        lireCertificat: (async () => null) as never,
        maintenant: () => new Date("2026-12-24T09:00:00Z"),
        pause: () => pauseQuiSarrete(() => true)(1),
      }),
    ).rejects.toBeInstanceOf(ArretTache);
    expect(upsert).not.toHaveBeenCalled();
  });
});
