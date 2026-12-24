import { afterEach, describe, expect, it, vi } from "vitest";
import { alertesBing, lireAlertesBing } from "../alertes";
import { tacheBingElargi, type LecturesBingElargies } from "../releve-elargi";

const MAINTENANT = new Date("2026-12-23T08:00:00Z");

function base(instantane: unknown = null) {
  const ecrits: Array<{ motif: string; nombre: number }> = [];
  const config: unknown[] = [];
  return {
    ecrits,
    config,
    prisma: {
      seoMotifJour: {
        upsert: (a: { create: { motif: string; nombre: number } }) => ecrits.push(a.create),
      },
      contentGenConfig: {
        findUnique: async () => (instantane ? { value: instantane } : null),
        upsert: async (a: { create: { value: unknown } }) => void config.push(a.create.value),
      },
    } as never,
  };
}

const lire = (o: Partial<LecturesBingElargies> = {}): LecturesBingElargies => ({
  etatCle: async () => "ok",
  liens: async () => [{ liens: 3 }, { liens: 4 }],
  reglage: async (m) => ({ m, courriel: "personne@example.org" }),
  requetes: async () => ["une requete privee"],
  pageRequete: async () => [{}, {}],
  ...o,
});

afterEach(() => vi.unstubAllEnvs());

describe("relevé Bing élargi (P-bing-5)", () => {
  it("éteint par défaut : aucune lecture", async () => {
    const etatCle = vi.fn();
    await tacheBingElargi({ prisma: base().prisma, lire: lire({ etatCle }), pages: [] });
    expect(etatCle).not.toHaveBeenCalled();
  });

  it("clé refusée : compteur à 1, aucune autre lecture", async () => {
    vi.stubEnv("BING_RELEVE_ELARGI_ENABLED", "true");
    const liens = vi.fn();
    const b = base();
    await tacheBingElargi({
      prisma: b.prisma,
      lire: lire({ etatCle: async () => "refusee", liens }),
      pages: [],
      maintenant: MAINTENANT,
    });
    expect(b.ecrits).toMatchObject([{ motif: "cle_refusee", nombre: 1 }]);
    expect(liens).not.toHaveBeenCalled();
  });

  it("liens et relevé du mois : empreintes et comptes seulement", async () => {
    vi.stubEnv("BING_RELEVE_ELARGI_ENABLED", "true");
    const b = base({ mois: "2026-11", empreintes: { GetCrawlSettings: "ancienne" }, comptes: {} });
    await tacheBingElargi({
      prisma: b.prisma,
      lire: lire(),
      pages: ["https://axion-ia.com/fr/a"],
      maintenant: MAINTENANT,
    });
    expect(b.ecrits.map((e) => [e.motif, e.nombre])).toEqual([
      ["cle_refusee", 0],
      ["liens_entrants", 7],
      ["pages_liees", 2],
    ]);
    const v = b.config[0] as { mois: string; changements: string[]; comptes: object };
    expect(v.mois).toBe("2026-12");
    expect(v.changements).toEqual(["GetCrawlSettings"]);
    expect(Object.keys(v.comptes)).toContain("GetQueryPageDetailStats");
    expect(JSON.stringify(v)).not.toMatch(/example\.org|requete privee|axion-ia\.com/);
  });

  it("mois déjà relevé : pas de nouvelle lecture des réglages", async () => {
    vi.stubEnv("BING_RELEVE_ELARGI_ENABLED", "true");
    const reglage = vi.fn();
    const b = base({ mois: "2026-12", empreintes: {}, comptes: {} });
    await tacheBingElargi({
      prisma: b.prisma,
      lire: lire({ reglage }),
      pages: [],
      maintenant: MAINTENANT,
    });
    expect(reglage).not.toHaveBeenCalled();
    expect(b.config).toEqual([]);
  });
});

describe("alertesBing", () => {
  const vide = { cleRefusee: null, quotaRestant: null, plafond: null, mensuel: null };
  it("rien de lu : aucune alerte", () => expect(alertesBing(vide)).toEqual([]));
  it("clé révoquée, quota à 80 %, réglage changé", () => {
    const a = alertesBing({
      cleRefusee: 1,
      quotaRestant: 20,
      plafond: 100,
      mensuel: { mois: "2026-12", changements: ["GetBlockedUrls"] },
    });
    expect(a.map((x) => x.cle)).toEqual([
      "bing-cle-revoquee",
      "bing-quota-80",
      "bing-reglages-2026-12-GetBlockedUrls",
    ]);
    expect(alertesBing({ ...vide, quotaRestant: 30, plafond: 100 })).toEqual([]);
  });
});

describe("lireAlertesBing", () => {
  const lire = (mois: string) =>
    lireAlertesBing(
      {
        seoMotifJour: { findMany: async () => [] },
        contentGenConfig: {
          findUnique: async () => ({ value: { mois, changements: ["GetBlockedUrls"] } }),
        },
      } as never,
      MAINTENANT,
      { BING_RELEVE_ELARGI_ENABLED: "true" },
    );
  it("un relevé mensuel ancien n'alerte plus", async () => {
    expect((await lire("2026-12")).map((a) => a.cle)).toEqual([
      "bing-reglages-2026-12-GetBlockedUrls",
    ]);
    expect(await lire("2026-09")).toEqual([]);
  });
});

describe("texte et garde du quota", () => {
  const q = { cleRefusee: null, quotaRestant: 10, plafond: 100, mensuel: null };
  it("« s'arrête seul » seulement quand la garde est allumée", () => {
    expect(alertesBing({ ...q, gardeActive: true })[0]?.action).toContain("s'arrête seul");
    expect(alertesBing({ ...q, gardeActive: false })[0]?.action).not.toContain("s'arrête seul");
  });
});

describe("lireAlertesBing, clé et quota", () => {
  const lire = (motifs: Record<string, number>, env: Record<string, string>, debut?: number) =>
    lireAlertesBing(
      {
        seoMotifJour: {
          findMany: async () =>
            Object.entries(motifs).map(([motif, nombre]) => ({
              date: new Date("2026-12-23T00:00:00Z"),
              motif,
              nombre,
            })),
        },
        contentGenConfig: {
          findUnique: async (a: { where: { key: string } }) =>
            debut !== undefined && a.where.key === "seo:bing-quota-debut"
              ? {
                  value: {
                    jour: "2026-12-23",
                    restantJour: debut,
                    vus: { "2026-12-21": debut, "2026-12-22": debut },
                  },
                }
              : null,
        },
      } as never,
      MAINTENANT,
      { BING_RELEVE_ELARGI_ENABLED: "true", ...env },
    );
  it("clé refusée sans aucun autre relevé : alerte", async () => {
    expect((await lire({ cle_refusee: 1 }, {})).map((a) => a.cle)).toEqual(["bing-cle-revoquee"]);
  });
  it("quota : la garde allumée se lit dans l'environnement", async () => {
    const env = { BING_QUOTA_PLAFOND_JOUR: "100", BING_QUOTA_GARDE_ENABLED: "true" };
    const a = await lire({ quota_soumission_jour: 10 }, env, 100);
    expect(a[0]?.action).toContain("s'arrête seul");
  });
  it("plafond incohérent : aucune fausse alerte de quota", async () => {
    const env = { BING_QUOTA_PLAFOND_JOUR: "10000" };
    expect(await lire({ quota_soumission_jour: 90 }, env, 100)).toEqual([]);
  });
});

describe("relevé mensuel partiel", () => {
  it("le mois reste ouvert tant qu'un réglage manque, et seuls les manquants sont relus", async () => {
    vi.stubEnv("BING_RELEVE_ELARGI_ENABLED", "true");
    let garde: unknown = null;
    const prisma = {
      seoMotifJour: { upsert: () => null },
      contentGenConfig: {
        findUnique: async () => (garde ? { value: garde } : null),
        upsert: async (x: { update: { value: unknown } }) => void (garde = x.update.value),
      },
    } as never;
    let panne = true;
    const lus: string[] = [];
    const lecture = lire({
      reglage: async (m) => {
        lus.push(m);
        return panne && m === "GetSiteRoles" ? null : [m];
      },
    });
    const passer = () => tacheBingElargi({ prisma, lire: lecture, pages: [] });
    await passer();
    panne = false;
    lus.length = 0;
    await passer();
    expect(lus).toEqual(["GetSiteRoles"]);
    lus.length = 0;
    await passer();
    expect(lus).toEqual([]);
  });
});

describe("lireAlertesBing, sans plafond ou avec un début bas", () => {
  const lire = (
    restants: ReadonlyArray<readonly [string, number]>,
    env: Record<string, string>,
    memoire: unknown = null,
  ) =>
    lireAlertesBing(
      {
        seoMotifJour: {
          findMany: async () =>
            restants.map(([date, nombre]) => ({
              date: new Date(`${date}T00:00:00Z`),
              motif: "quota_soumission_jour",
              nombre,
            })),
        },
        contentGenConfig: {
          findUnique: async (a: { where: { key: string } }) =>
            a.where.key === "seo:bing-quota-debut" && memoire ? { value: memoire } : null,
        },
      } as never,
      MAINTENANT,
      { BING_RELEVE_ELARGI_ENABLED: "true", ...env },
    ).then((a) => a.map((x) => x.cle));

  it("sans plafond : 80 % du plus grand restant vu ces derniers jours", async () => {
    const jours = [
      ["2026-12-23", 10],
      ["2026-12-22", 100],
    ] as const;
    expect(await lire(jours, {})).toEqual(["bing-quota-80"]);
    expect(await lire([["2026-12-23", 90], jours[1]], {})).toEqual([]);
    // Un seul relevé : rien à quoi comparer.
    expect(await lire([jours[0]], {})).toEqual([]);
  });
  it("sans plafond : le repère des envois compte aussi", async () => {
    const memoire = { vus: { "2026-12-22": 100 } };
    expect(await lire([["2026-12-23", 10]], {}, memoire)).toEqual(["bing-quota-80"]);
  });
  it("plafond juste, début à 5 : l'alerte 80 % n'est pas perdue", async () => {
    const memoire = { jour: "2026-12-23", restantJour: 5, vus: { "2026-12-23": 5 } };
    expect(await lire([["2026-12-23", 5]], { BING_QUOTA_PLAFOND_JOUR: "100" }, memoire)).toEqual([
      "bing-quota-80",
    ]);
  });
});
