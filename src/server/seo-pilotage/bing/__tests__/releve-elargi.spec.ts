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
      "bing-reglages-2026-12",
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
    expect((await lire("2026-12")).map((a) => a.cle)).toEqual(["bing-reglages-2026-12"]);
    expect(await lire("2026-09")).toEqual([]);
  });
});
