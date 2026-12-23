/**
 * P-sitemap-8 : retrait borné d'une adresse cassée du plan, après deux relevés à 24 h.
 */
import { describe, expect, it, vi } from "vitest";

import {
  ETAT_VIDE,
  appliquerReleves,
  defautDe,
  verdictRetrait,
  type EtatRetraits,
} from "../retraits";
import { CLE_CONFIG_RETRAITS, tacheRetraitsPlans } from "../retraits-tache";

const J = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 8));
const releve = (chemin: string, motif: ReturnType<typeof defautDe> = "erreur_404") => ({
  chemin,
  motif,
});
const passe = (
  etat: EtatRetraits,
  jour: number,
  releves: ReturnType<typeof releve>[],
  extra: Partial<Parameters<typeof appliquerReleves>[0]> = {},
) =>
  appliquerReleves({
    etat,
    releves,
    maintenant: J(jour),
    clics: new Map(),
    mode: "auto",
    ...extra,
  });

describe("défaut d'une adresse", () => {
  const base = { statut: 200, corps: "<html></html>", enTeteRobots: null, location: null };
  const u = "https://axion-ia.com/fr/a";
  it("404, 410, redirection, noindex (en-tête ou balise), canonique ailleurs ; sinon saine", () => {
    expect(defautDe(u, { ...base, statut: 404 })).toBe("erreur_404");
    expect(defautDe(u, { ...base, statut: 410 })).toBe("erreur_404");
    expect(defautDe(u, { ...base, statut: 301, location: "/fr/b" })).toBe("redirection");
    expect(defautDe(u, { ...base, enTeteRobots: "noindex, nofollow" })).toBe("noindex");
    expect(defautDe(u, { ...base, corps: '<meta name="robots" content="noindex">' })).toBe(
      "noindex",
    );
    expect(
      defautDe(u, { ...base, corps: '<link rel="canonical" href="https://axion-ia.com/fr/b">' }),
    ).toBe("canonique_ailleurs");
    expect(defautDe(u, { ...base, corps: `<link rel="canonical" href="${u}">` })).toBeNull();
    expect(defautDe(u, base)).toBeNull();
  });
  it("un 500 ou un réseau muet ne prouve rien", () => {
    expect(defautDe(u, { ...base, statut: 503 })).toBe("illisible");
    expect(defautDe(u, { ...base, statut: null })).toBe("illisible");
  });
});

describe("règle des deux relevés", () => {
  it("1 relevé → rien ; 2 relevés à 24 h → retrait ; 2 relevés à 1 h → rien", () => {
    const un = passe(ETAT_VIDE, 0, [releve("/fr/a")]);
    expect(un.retires).toEqual([]);
    const deux = passe(un.etat, 1, [releve("/fr/a")]);
    expect(deux.retires).toEqual([{ chemin: "/fr/a", motif: "erreur_404" }]);
    expect(Object.keys(deux.etat.exclus)).toEqual(["/fr/a"]);
    const rapide = appliquerReleves({
      etat: un.etat,
      releves: [releve("/fr/a")],
      maintenant: new Date(J(0).getTime() + 3_600_000),
      clics: new Map(),
      mode: "auto",
    });
    expect(rapide.retires).toEqual([]);
  });

  it("URL avec des clics sur 28 jours → proposition, jamais d'exclusion", () => {
    const un = passe(ETAT_VIDE, 0, [releve("/fr/a")]);
    const deux = passe(un.etat, 1, [releve("/fr/a")], { clics: new Map([["/fr/a", 3]]) });
    expect(deux.retires).toEqual([]);
    expect(deux.propositions.map((p) => p.chemin)).toEqual(["/fr/a"]);
  });

  it("21e retrait du jour refusé (20 au plus)", () => {
    const r = Array.from({ length: 25 }, (_, i) => releve(`/fr/p${i}`));
    const deux = passe(passe(ETAT_VIDE, 0, r).etat, 1, r);
    expect(deux.retires).toHaveLength(20);
  });

  it("redevenue saine → réintégrée ; refusée (annulée) → jamais retirée à nouveau", () => {
    const deux = passe(passe(ETAT_VIDE, 0, [releve("/fr/a")]).etat, 1, [releve("/fr/a")]);
    const sain = passe(deux.etat, 2, [releve("/fr/a", null)]);
    expect(sain.reintegres).toEqual(["/fr/a"]);
    expect(sain.etat.exclus).toEqual({});
    const refuse: EtatRetraits = { ...ETAT_VIDE, refuses: ["/fr/a"] };
    const x = passe(passe(refuse, 0, [releve("/fr/a")]).etat, 1, [releve("/fr/a")]);
    expect(x.retires).toEqual([]);
  });

  it("mode proposition (défaut tant que la décision n'est pas prise) : propose, n'exclut rien", () => {
    const un = passe(ETAT_VIDE, 0, [releve("/fr/a")], { mode: "proposition" });
    const deux = passe(un.etat, 1, [releve("/fr/a")], { mode: "proposition" });
    expect(deux.retires).toEqual([]);
    expect(deux.etat.exclus).toEqual({});
    expect(deux.propositions.map((p) => p.chemin)).toEqual(["/fr/a"]);
  });

  it("un relevé illisible ne confirme ni n'efface rien", () => {
    const un = passe(ETAT_VIDE, 0, [releve("/fr/a")]);
    const deux = passe(un.etat, 1, [releve("/fr/a", "illisible")]);
    expect(deux.retires).toEqual([]);
    expect(passe(deux.etat, 2, [releve("/fr/a")]).retires).toHaveLength(1);
  });
});

describe("verdict J+14 / J+28", () => {
  it("sortie de l'index → efficace ; toujours indexée → sans effet ; revenue → nuisible", () => {
    expect(verdictRetrait({ inspection: "FAIL", reintegree: false, perturbe: false })).toBe(
      "efficace",
    );
    expect(verdictRetrait({ inspection: "NEUTRAL", reintegree: false, perturbe: false })).toBe(
      "efficace",
    );
    expect(verdictRetrait({ inspection: "PASS", reintegree: false, perturbe: false })).toBe(
      "sans_effet",
    );
    expect(verdictRetrait({ inspection: null, reintegree: false, perturbe: false })).toBe(
      "inconnu",
    );
    expect(verdictRetrait({ inspection: "FAIL", reintegree: true, perturbe: false })).toBe(
      "nuisible",
    );
    expect(verdictRetrait({ inspection: "FAIL", reintegree: false, perturbe: true })).toBe(
      "perturbe",
    );
  });
});

describe("tâche", () => {
  const env = {
    SEO_PLANS_CORRECTION_AUTO_ENABLED: "true",
    CONTENT_PILOTAGE_SEO: "true",
    DATABASE_URL: "postgresql://x",
  };
  const prisma = () => {
    const config = new Map<string, unknown>();
    return {
      config,
      client: {
        contentGenConfig: {
          findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
            config.has(where.key) ? { value: config.get(where.key) } : null,
          ),
          upsert: vi.fn(
            async (a: { where: { key: string }; update: { value: unknown } }) =>
              void config.set(a.where.key, a.update.value),
          ),
        },
        gscPageJour: { groupBy: vi.fn(async () => []) },
        gscInspection: { findFirst: vi.fn(async () => null) },
        seoModification: {
          create: vi.fn(async () => ({})),
          updateMany: vi.fn(async () => ({ count: 1 })),
          findMany: vi.fn(async () => []),
          update: vi.fn(async () => ({})),
        },
      },
    };
  };
  const site = (async (url: string) => {
    if (url.endsWith("/sitemap-index.xml"))
      return new Response(
        "<sitemapindex><sitemap><loc>https://axion-ia.com/sitemap/pages.xml</loc></sitemap>" +
          "<sitemap><loc>https://axion-ia.com/sitemaps/images-fr.xml</loc></sitemap></sitemapindex>",
      );
    if (url.endsWith("/sitemap/pages.xml"))
      return new Response("<urlset><url><loc>https://axion-ia.com/fr/morte</loc></url></urlset>");
    return new Response("x", { status: 404 });
  }) as unknown as typeof fetch;

  it("éteinte par défaut : aucune lecture", async () => {
    const p = prisma();
    const f = vi.fn();
    expect(
      await tacheRetraitsPlans({
        prisma: p.client as never,
        env: { CONTENT_PILOTAGE_SEO: "true" },
        fetchImpl: f as never,
      }),
    ).toEqual({ issue: "saute", motif: "eteint" });
    expect(f).not.toHaveBeenCalled();
    expect(p.client.contentGenConfig.findUnique).not.toHaveBeenCalled();
  });

  it("mode proposition par défaut : deux passages → une proposition, aucun journal ni exclusion", async () => {
    const p = prisma();
    const alerter = vi.fn(async () => true);
    for (const j of [0, 1])
      await tacheRetraitsPlans({
        prisma: p.client as never,
        env,
        fetchImpl: site,
        base: "https://axion-ia.com",
        maintenant: () => J(j),
        alerter,
      });
    const etat = p.config.get(CLE_CONFIG_RETRAITS) as EtatRetraits;
    expect(etat.exclus).toEqual({});
    expect(p.client.seoModification.create).not.toHaveBeenCalled();
    expect(alerter).toHaveBeenCalledTimes(1);
  });

  it("mode auto : retrait journalisé au 2e passage", async () => {
    const p = prisma();
    p.config.set(CLE_CONFIG_RETRAITS, { ...ETAT_VIDE, mode: "auto" });
    for (const j of [0, 1])
      await tacheRetraitsPlans({
        prisma: p.client as never,
        env,
        fetchImpl: site,
        base: "https://axion-ia.com",
        maintenant: () => J(j),
      });
    const etat = p.config.get(CLE_CONFIG_RETRAITS) as EtatRetraits;
    expect(Object.keys(etat.exclus)).toEqual(["/fr/morte"]);
    expect(p.client.seoModification.create).toHaveBeenCalledTimes(1);
  });

  const siteAvec = (chemin: string, pendant?: () => void) =>
    (async (url: string) => {
      if (url.endsWith("/sitemap-index.xml"))
        return new Response(
          "<sitemapindex><sitemap><loc>https://axion-ia.com/sitemap/pages.xml</loc></sitemap></sitemapindex>",
        );
      if (url.endsWith("/sitemap/pages.xml"))
        return new Response(`<urlset><url><loc>https://axion-ia.com${chemin}</loc></url></urlset>`);
      pendant?.();
      return new Response("x", { status: 404 });
    }) as unknown as typeof fetch;
  const deuxPassages = async (p: ReturnType<typeof prisma>, f: typeof fetch) => {
    for (const j of [0, 1])
      await tacheRetraitsPlans({
        prisma: p.client as never,
        env,
        fetchImpl: f,
        base: "https://axion-ia.com",
        maintenant: () => J(j),
      });
    return p.config.get(CLE_CONFIG_RETRAITS) as EtatRetraits;
  };

  it("adresse accentuée : ses clics (chemin décodé en base) la protègent", async () => {
    const p = prisma();
    p.config.set(CLE_CONFIG_RETRAITS, { ...ETAT_VIDE, mode: "auto" });
    p.client.gscPageJour.groupBy = vi.fn(async () => [
      { chemin: "/fr/été", _sum: { clics: 3 } },
    ]) as never;
    const etat = await deuxPassages(p, siteAvec("/fr/%C3%A9t%C3%A9"));
    expect(etat.exclus).toEqual({});
  });

  it("annulation pendant le passage : elle n'est pas écrasée", async () => {
    const p = prisma();
    p.config.set(CLE_CONFIG_RETRAITS, { ...ETAT_VIDE, mode: "auto" });
    let n = 0;
    const f = siteAvec("/fr/morte", () => {
      if (++n === 2)
        p.config.set(CLE_CONFIG_RETRAITS, {
          ...(p.config.get(CLE_CONFIG_RETRAITS) as EtatRetraits),
          refuses: ["/fr/morte"],
        });
    });
    const etat = await deuxPassages(p, f);
    expect(etat.refuses).toEqual(["/fr/morte"]);
    expect(etat.exclus).toEqual({});
  });
});

describe("annulation en un clic", () => {
  it("l'adresse revient au plan et devient « refusée »", async () => {
    const { annulerModification } = await import("../../actions/annuler");
    let valeur: unknown = {
      ...ETAT_VIDE,
      mode: "auto",
      exclus: { "/fr/a": { motif: "erreur_404", retireLe: "x" } },
    };
    const tx = {
      seoModification: {
        findUnique: async () => ({
          id: "m1",
          cibleType: "plan",
          cibleId: "/fr/a",
          champ: "exclusion_plan",
          etat: "appliquee",
          avant: null,
          apres: null,
          hashApres: null,
          dateAvant: null,
        }),
        updateMany: async () => ({ count: 1 }),
      },
      articleTranslation: {},
      article: {},
      contentGenConfig: {
        findUnique: async () => ({ value: valeur }),
        updateMany: async (a: { data: { value: unknown } }) => {
          valeur = a.data.value;
          return { count: 1 };
        },
      },
    };
    expect(await annulerModification(tx as never, "m1", "admin")).toEqual({ ok: true });
    expect(valeur).toMatchObject({ exclus: {}, refuses: ["/fr/a"] });
  });

  it("adresse de plus de 120 caractères : c'est l'adresse entière qui revient au plan", async () => {
    const { annulerModification } = await import("../../actions/annuler");
    const longue = `/fr/blog/${"a".repeat(150)}`;
    let valeur: unknown = {
      ...ETAT_VIDE,
      exclus: { [longue]: { motif: "erreur_404", retireLe: "x" } },
    };
    const tx = {
      seoModification: {
        findUnique: async () => ({
          id: "m1",
          cibleType: "plan",
          cibleId: longue.slice(0, 120),
          url: longue,
          champ: "exclusion_plan",
          etat: "appliquee",
        }),
        updateMany: async () => ({ count: 1 }),
      },
      contentGenConfig: {
        findUnique: async () => ({ value: valeur }),
        updateMany: async (a: { data: { value: unknown } }) => {
          valeur = a.data.value;
          return { count: 1 };
        },
      },
    };
    expect(await annulerModification(tx as never, "m1", "admin")).toEqual({ ok: true });
    expect(valeur).toMatchObject({ exclus: {}, refuses: [longue] });
  });
});
