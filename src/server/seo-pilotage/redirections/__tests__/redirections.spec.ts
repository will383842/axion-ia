import { describe, expect, it, vi } from "vitest";

import { SITE_URL } from "@/lib/seo";
import { listerRedirectionsServies } from "@/server/seo-redirections/liste";

import {
  annulerRedirection,
  CIBLE_TYPE_REDIRECTION,
  fusionnerArticle,
  lireRedirectionsEcran,
  PLAFOND_JOUR_301,
  validerRedirection,
} from "..";

const A = "/fr/blog/ancien";
const B = "/fr/blog/nouveau";
const T = new Date("2026-12-24T10:00:00Z");
const ENV = { SEO_REDIRECTIONS_ENABLED: "true" };

interface Ligne {
  id: string;
  source: string;
  cible: string;
  etat: string;
  auteur: string;
  motif: string;
  creeLe: Date;
  annuleeLe?: Date | null;
  annuleePar?: string | null;
}
const ligne = (source: string, cible: string, o: Partial<Ligne> = {}): Ligne => ({
  id: `r-${source}`,
  source,
  cible,
  etat: "active",
  auteur: "u0",
  motif: "introuvable_404",
  creeLe: new Date("2026-12-20T10:00:00Z"),
  ...o,
});

interface Article {
  id: string;
  status: string;
  indexationTier: string;
  promotedAt: Date | null;
  updatedAt: Date;
  isNews: boolean;
  templateVariant: string | null;
  slug: string;
}

function base(
  o: {
    lignes?: Ligne[];
    publies?: string[];
    details?: object;
    detecteur?: string;
    article?: Partial<Article> | null;
    renommages?: number;
    mesures?: Array<Record<string, unknown>>;
    corrigees?: Array<Record<string, unknown>>;
  } = {},
) {
  const article: Article | null =
    o.article === null
      ? null
      : {
          id: "a1",
          status: "published",
          indexationTier: "tier_1_indexable",
          promotedAt: new Date("2026-10-02T08:00:00.000Z"),
          updatedAt: new Date("2026-11-03T08:00:00.123Z"),
          isNews: false,
          templateVariant: null,
          slug: "ancien",
          ...o.article,
        };
  const lignes = o.lignes ?? [];
  const publies = o.publies ?? ["nouveau"];
  const modifications: Array<Record<string, unknown>> = [];
  /** Lignes du registre propres à l'article source (mesures ouvertes, propositions). */
  const mesures = o.mesures ?? [];
  /** Lignes du registre des recettes (`page_corrigee`), suivies par adresse. */
  const corrigees = o.corrigees ?? [];
  const opp = {
    id: "o1",
    etat: "ouverte",
    detecteur: o.detecteur ?? "m",
    details: o.details ?? {
      action: "redirection_301",
      motif: "introuvable_404",
      chemin: A,
      cibleProposee: B,
      preuves: ["successeur connu"],
      decision: false,
    },
  };
  const prisma = {
    seoOpportunite: {
      findFirst: async (a: { where: { id: string; etat: string; detecteur: string } }) =>
        opp.id === a.where.id && opp.etat === a.where.etat && opp.detecteur === a.where.detecteur
          ? opp
          : null,
      updateMany: async (a: { where: { etat: string }; data: { etat: string } }) => {
        if (opp.etat !== a.where.etat) return { count: 0 };
        opp.etat = a.data.etat;
        return { count: 1 };
      },
    },
    seoRedirection: {
      findFirst: async (a: { where: Partial<Ligne> }) =>
        lignes.find((l) =>
          (["source", "cible", "etat", "auteur"] as const).every((k) => l[k] === a.where[k]),
        ) ?? null,
      count: async (a: { where: { creeLe: { gte: Date } } }) =>
        lignes.filter((l) => l.creeLe >= a.where.creeLe.gte).length,
      findMany: async (a: { where?: { etat?: string; OR?: unknown[] } }) =>
        lignes.filter((l) =>
          a.where?.OR
            ? [l.source, l.cible].some((x) => x === A || x === B)
            : !a.where?.etat || l.etat === a.where.etat,
        ),
      findUnique: async (a: { where: { id: string } }) =>
        lignes.find((l) => l.id === a.where.id) ?? null,
      create: async (a: { data: Partial<Ligne> }) => {
        lignes.push({ ...ligne(a.data.source!, a.data.cible!), ...a.data });
      },
      updateMany: async (a: { where: { id: string; etat: string }; data: Partial<Ligne> }) => {
        const l = lignes.find((x) => x.id === a.where.id && x.etat === a.where.etat);
        if (!l) return { count: 0 };
        Object.assign(l, a.data);
        return { count: 1 };
      },
    },
    seoModification: {
      create: async (a: { data: Record<string, unknown> }) => void modifications.push(a.data),
      findFirst: async () => modifications[0] ?? null,
      updateMany: async (a: { where: { cibleType?: string; etat?: unknown }; data: object }) => {
        const cibles =
          a.where.cibleType === "article"
            ? mesures.filter((m) => m["etat"] === a.where.etat)
            : modifications;
        for (const m of cibles) Object.assign(m, a.data);
        return { count: cibles.length };
      },
      update: async (a: { where: { id: string }; data: object }) =>
        Object.assign(
          [...mesures, ...corrigees].find((m) => m["id"] === a.where.id)!,
          a.data,
        ),
      findMany: async (a: {
        where: { cibleType?: string; cibleId?: unknown; url?: string; etat?: { in: string[] } };
      }) => {
        const { cibleType, cibleId, url, etat } = a.where;
        if (cibleType === "page_corrigee")
          return corrigees.filter(
            (m) => m["url"] === url && etat!.in.includes(m["etat"] as string),
          );
        return cibleType === "article"
          ? mesures.filter(
              (m) => m["cibleId"] === cibleId && etat!.in.includes(m["etat"] as string),
            )
          : modifications;
      },
    },
    articleTranslation: {
      findMany: async (a: { where: { slug: { in: string[] } } }) =>
        publies
          .concat(article?.status === "published" && o.article ? [article.slug] : [])
          .filter((s) => a.where.slug.in.includes(s))
          .map((slug) => ({ slug, article: { isNews: false, templateVariant: null } })),
    },
    article: {
      findUnique: async (a: { where: { id: string } }) =>
        article && a.where.id === article.id
          ? { ...article, translations: [{ slug: article.slug }] }
          : null,
      updateMany: async (a: {
        where: { id: string; status: string; updatedAt?: Date };
        data: Partial<Article>;
      }) => {
        const { where: w } = a;
        if (!article || article.id !== w.id || article.status !== w.status) return { count: 0 };
        if (w.updatedAt && w.updatedAt.getTime() !== article.updatedAt.getTime())
          return { count: 0 };
        Object.assign(article, a.data);
        return { count: 1 };
      },
    },
    articleSlugHistory: { count: async () => o.renommages ?? 0 },
    $executeRaw: vi.fn(async () => 1),
    $transaction: async (f: (tx: unknown) => unknown) => f(prisma),
  };
  return { prisma: prisma as never, lignes, modifications, mesures, corrigees, opp, article };
}

const page = (chemin: string, tete = "") =>
  new Response(
    `<html><head><link rel="canonical" href="${SITE_URL}${chemin}">${tete}</head></html>`,
    { status: 200, headers: { "content-type": "text/html" } },
  );
const site = (source: () => Response, cible: () => Response = () => page(B)) =>
  vi.fn(async (u: string | URL | Request) =>
    String(u).endsWith(A) ? source() : cible(),
  ) as unknown as typeof fetch;
const introuvable = () => new Response("", { status: 404 });
const valider = (b: ReturnType<typeof base>, f = site(introuvable), env: object = ENV) =>
  validerRedirection(
    { prisma: b.prisma, env: env as never, fetchImpl: f, maintenant: () => T },
    "o1",
    "u1",
  );

describe("validerRedirection", () => {
  it("crée la 301, ferme la proposition et ouvre la mesure sur la page d'arrivée", async () => {
    const b = base();
    expect(await valider(b)).toEqual({ ok: true, source: A, cible: B });
    expect(b.lignes).toHaveLength(1);
    expect(b.lignes[0]).toMatchObject({
      source: A,
      cible: B,
      etat: "active",
      auteur: "u1",
      motif: "introuvable_404",
      creeLe: T,
    });
    expect(b.opp.etat).toBe("traitee");
    expect(b.modifications[0]).toMatchObject({
      cibleType: CIBLE_TYPE_REDIRECTION,
      url: B,
      etat: "appliquee",
      appliqueeLe: T,
      decidePar: "u1",
      recette: "redirection_301",
      indicateur: "clics",
    });
  });

  it("double clic : le second envoi rend le résultat du premier, sans rien réécrire", async () => {
    const b = base();
    await valider(b);
    expect(await valider(b)).toEqual({ ok: true, source: A, cible: B });
    expect(b.lignes).toHaveLength(1);
    expect(b.modifications).toHaveLength(1);
  });

  it.each([
    ["un autre administrateur", "u2", 1_000],
    ["plus d'une minute après", "u1", 61_000],
  ])("proposition déjà traitée, %s : refus", async (_n, auteur, apres) => {
    const b = base();
    await valider(b);
    const r = await validerRedirection(
      {
        prisma: b.prisma,
        env: ENV as never,
        fetchImpl: site(introuvable),
        maintenant: () => new Date(T.getTime() + apres),
      },
      "o1",
      auteur,
    );
    expect(r).toEqual({ ok: false, motif: "introuvable" });
  });

  it("éteint : aucune lecture ni écriture", async () => {
    const b = base();
    const f = site(introuvable);
    expect(await valider(b, f, {})).toEqual({ ok: false, motif: "eteint" });
    expect(f).not.toHaveBeenCalled();
    expect(b.opp.etat).toBe("ouverte");
  });

  it.each<[string, () => Response, (() => Response) | undefined, string]>([
    ["source qui répond 200", () => page(A), undefined, "source_vivante"],
    [
      "source déjà redirigée",
      () => new Response(null, { status: 301 }),
      undefined,
      "source_vivante",
    ],
    [
      "le site ne répond pas : dit « injoignable », pas « l'adresse existe »",
      () => {
        throw new Error("réseau");
      },
      undefined,
      "injoignable",
    ],
    ["source en erreur 500", () => new Response("", { status: 500 }), undefined, "source_vivante"],
    [
      "source retirée exprès (410)",
      () => new Response("", { status: 410 }),
      undefined,
      "source_vivante",
    ],
    ["cible 404", introuvable, introuvable, "cible_invalide"],
    ["cible redirigée", introuvable, () => new Response(null, { status: 308 }), "cible_invalide"],
    [
      "cible noindex",
      introuvable,
      () => page(B, '<meta name="robots" content="noindex">'),
      "cible_invalide",
    ],
  ])("refuse : %s", async (_n, source, cible, motif) => {
    const b = base();
    expect(await valider(b, site(source, cible))).toEqual({ ok: false, motif });
    expect(b.lignes).toHaveLength(0);
    expect(b.opp.etat).toBe("ouverte");
  });

  it.each([
    ["externe", A, "https://ailleurs.example/x"],
    ["protocole relatif", A, "//ailleurs.example"],
    ["admin", "/fr/admin-secret/x", B],
    ["API", "/api/healthz", B],
    ["accueil", "/fr", B],
    ["cible accueil", A, "/fr"],
  ])("refuse une adresse non permise : %s", async (_n, chemin, cibleProposee) => {
    const b = base({
      details: { action: "redirection_301", motif: "introuvable_404", chemin, cibleProposee },
    });
    const f = site(introuvable);
    expect(await valider(b, f)).toEqual({ ok: false, motif: "non_permise" });
    expect(f).not.toHaveBeenCalled();
  });

  it("boucle : un refus qui le dit, sans rien lire sur le site", async () => {
    const b = base({
      details: { action: "redirection_301", motif: "introuvable_404", chemin: A, cibleProposee: A },
    });
    const f = site(introuvable);
    expect(await valider(b, f)).toEqual({ ok: false, motif: "boucle" });
    expect(f).not.toHaveBeenCalled();
  });

  it("refuse une autre action et une proposition déjà tranchée", async () => {
    const b = base({ details: { action: "laisser_404", chemin: A } });
    expect(await valider(b)).toEqual({ ok: false, motif: "autre_action" });
    const c = base();
    c.opp.etat = "traitee";
    expect(await valider(c)).toEqual({ ok: false, motif: "introuvable" });
  });

  it.each([
    ["la cible est déjà redirigée", ligne(B, "/fr/blog/z"), "chaine"],
    ["la source est l'arrivée d'une autre", ligne("/fr/blog/z", A), "chaine"],
    ["déjà active", ligne(A, B), "deja_faite"],
    ["annulée par un humain", ligne(A, B, { etat: "annulee" }), "deja_annulee"],
  ])("refuse : %s", async (_n, l, motif) => {
    const b = base({ lignes: [l] });
    expect(await valider(b)).toEqual({ ok: false, motif });
    expect(b.lignes).toHaveLength(1);
    expect(b.opp.etat).toBe("ouverte");
  });

  it("une redirection annulée ne bloque pas une autre adresse", async () => {
    const b = base({ lignes: [ligne("/fr/blog/z", A, { etat: "annulee" })] });
    expect((await valider(b)).ok).toBe(true);
  });

  it("20 par jour au plus, annulées comprises", async () => {
    const jour = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        ligne(`/fr/blog/s${i}`, `/fr/blog/c${i}`, { creeLe: T, etat: i ? "active" : "annulee" }),
      );
    expect(PLAFOND_JOUR_301).toBe(20);
    expect(await valider(base({ lignes: jour(20) }))).toEqual({ ok: false, motif: "plafond" });
    expect((await valider(base({ lignes: jour(19) }))).ok).toBe(true);
  });

  it("refuse si la source est redevenue un article publié, ou si la cible ne l'est plus", async () => {
    expect(await valider(base({ publies: ["ancien", "nouveau"] }))).toMatchObject({ ok: false });
    expect(await valider(base({ publies: [] }))).toMatchObject({ ok: false });
  });
});

describe("page du registre des recettes devenue la source d'une 301", () => {
  const corrigees = () => [
    { id: "p1", url: A, etat: "appliquee", mesureApres: null },
    {
      id: "p2",
      url: A,
      etat: "appliquee",
      mesureApres: { releves: [], verdict: "neutre", final: true },
    },
    { id: "p3", url: B, etat: "appliquee", mesureApres: null },
  ];
  const attendu = (c: Array<Record<string, unknown>>) => {
    // Ouverte : fermée sans conclure, sinon la baisse se lirait comme une correction ratée.
    expect(c[0]).toMatchObject({
      verdict: "non_concluant",
      mesureApres: { final: true, verdict: "non_concluant", fermee: "fusion" },
    });
    // Déjà finie, ou page d'arrivée : intactes.
    expect(c.slice(1)).toEqual(corrigees().slice(1));
  };

  it("fusion : sa mesure ouverte est fermée", async () => {
    const b = base({ article: {}, corrigees: corrigees() });
    const r = await fusionnerArticle(
      { prisma: b.prisma, env: ENV, fetchImpl: site(introuvable), maintenant: () => T },
      { articleId: "a1", cible: B },
      "u1",
    );
    expect(r.ok).toBe(true);
    attendu(b.corrigees);
  });

  it("301 validée : sa mesure ouverte est fermée ; refusée, rien ne bouge", async () => {
    const b = base({ corrigees: corrigees() });
    expect((await valider(b)).ok).toBe(true);
    attendu(b.corrigees);
    const c = base({ corrigees: corrigees() });
    expect(
      (
        await valider(
          c,
          site(() => page(A)),
        )
      ).ok,
    ).toBe(false);
    expect(c.corrigees).toEqual(corrigees());
  });
});

describe("annulerRedirection", () => {
  it("change l'état, garde la ligne et ferme la mesure", async () => {
    const b = base();
    await valider(b);
    const id = b.lignes[0]!.id;
    expect(await annulerRedirection(b.prisma, id, "u2", T)).toEqual({ source: A, article: null });
    expect(b.lignes[0]).toMatchObject({ etat: "annulee", annuleePar: "u2", annuleeLe: T });
    expect(b.modifications[0]).toMatchObject({ etat: "annulee", annulePar: "u2" });
    // Double clic : le second envoi de la même personne rend le résultat du premier, sans rien réécrire.
    expect(await annulerRedirection(b.prisma, id, "u2", T)).toEqual({ source: A, article: null });
    expect(b.lignes[0]).toMatchObject({ annuleeLe: T });
    expect(await annulerRedirection(b.prisma, id, "u3", T)).toBeNull();
    const plusTard = new Date(T.getTime() + 60_000);
    expect(await annulerRedirection(b.prisma, id, "u2", plusTard)).toBeNull();
    expect(await listerRedirectionsServies(b.prisma)).toEqual([]);
  });
});

describe("listerRedirectionsServies", () => {
  it("actives seulement ; jamais une source publiée, une cible dépubliée ni une chaîne", async () => {
    const b = base({
      lignes: [
        ligne(A, B),
        ligne("/fr/blog/revenu", B),
        ligne("/fr/blog/x", "/fr/blog/depublie"),
        ligne("/fr/blog/y", B, { etat: "annulee" }),
      ],
      publies: ["nouveau", "revenu"],
    });
    expect(await listerRedirectionsServies(b.prisma)).toEqual([{ source: A, cible: B }]);
  });
});

describe("lireRedirectionsEcran", () => {
  it("rend les actives avec leur mesure", async () => {
    const b = base();
    await valider(b);
    b.modifications[0]!["mesureApres"] = { verificateur: { etat: "provisoire", jour: 14 } };
    expect(await lireRedirectionsEcran(b.prisma)).toEqual([
      expect.objectContaining({
        source: A,
        cible: B,
        creeLe: "2026-12-24",
        mesure: { etat: "provisoire", jour: 14 },
      }),
    ]);
  });
});

const fusionner = (
  b: ReturnType<typeof base>,
  f = site(() => page(A)),
  env: object = ENV,
  cible = B,
) =>
  fusionnerArticle(
    { prisma: b.prisma, env: env as never, fetchImpl: f, maintenant: () => T },
    { articleId: "a1", cible },
    "u1",
  );
const ORIGINE = {
  status: "published",
  indexationTier: "tier_1_indexable",
  promotedAt: new Date("2026-10-02T08:00:00.000Z"),
  updatedAt: new Date("2026-11-03T08:00:00.123Z"),
};
const aFusionner = (o: Parameters<typeof base>[0] = {}) => base({ article: {}, ...o });

describe("fusionnerArticle", () => {
  it("éteint : aucune lecture ni écriture", async () => {
    const b = aFusionner();
    const f = site(() => page(A));
    expect(await fusionner(b, f, {})).toEqual({ ok: false, motif: "eteint" });
    expect(f).not.toHaveBeenCalled();
    expect(b.article).toMatchObject(ORIGINE);
    expect(b.lignes).toHaveLength(0);
  });

  it("source en ligne (200) : archive, crée la 301 servie et journalise de quoi revenir", async () => {
    const b = aFusionner();
    expect(await fusionner(b)).toEqual({ ok: true, source: A, cible: B });
    expect(b.article).toMatchObject({
      status: "archived",
      indexationTier: "tier_3_noindex_nofollow",
      updatedAt: T,
    });
    expect(b.lignes).toEqual([expect.objectContaining({ source: A, cible: B, etat: "active" })]);
    expect(b.modifications[0]).toMatchObject({
      cibleType: CIBLE_TYPE_REDIRECTION,
      url: B,
      etat: "appliquee",
      decidePar: "u1",
      avant: {
        source: A,
        cible: null,
        article: {
          id: "a1",
          status: "published",
          indexationTier: "tier_1_indexable",
          promotedAt: "2026-10-02T08:00:00.000Z",
          updatedAt: "2026-11-03T08:00:00.123Z",
        },
      },
      apres: { source: A, cible: B, article: { updatedAt: T.toISOString() } },
    });
    expect(await listerRedirectionsServies(b.prisma)).toEqual([{ source: A, cible: B }]);
  });

  it.each<[string, () => Response]>([
    ["noindex", () => page(B, '<meta name="robots" content="noindex">')],
    ["404", introuvable],
    ["redirigée", () => new Response(null, { status: 308 })],
  ])("arrivée %s : refus, l'article reste publié", async (_n, cible) => {
    const b = aFusionner();
    expect(
      await fusionner(
        b,
        site(() => page(A), cible),
      ),
    ).toEqual({ ok: false, motif: "cible_invalide" });
    expect(b.article).toMatchObject(ORIGINE);
    expect(b.lignes).toHaveLength(0);
  });

  it.each<[string, Parameters<typeof base>[0], string]>([
    ["arrivée non publiée en base", { publies: [] }, "cible_invalide"],
    ["arrivée déjà redirigée", { lignes: [ligne(B, "/fr/blog/z")] }, "chaine"],
    ["source arrivée d'une autre", { lignes: [ligne("/fr/blog/z", A)] }, "chaine"],
    ["adresse déjà annulée", { lignes: [ligne(A, B, { etat: "annulee" })] }, "deja_annulee"],
    [
      "plafond du jour",
      {
        lignes: Array.from({ length: PLAFOND_JOUR_301 }, (_, i) =>
          ligne(`/fr/blog/s${i}`, `/fr/blog/c${i}`, { creeLe: T }),
        ),
      },
      "plafond",
    ],
    ["article renommé", { renommages: 1 }, "deja_renomme"],
    ["article inexistant", { article: null }, "source_absente"],
    ["article non publié", { article: { status: "draft" } }, "source_absente"],
    ["actualité", { article: { isNews: true } }, "source_absente"],
  ])("refuse sans rien écrire : %s", async (_n, o, motif) => {
    const b = aFusionner(o);
    const avant = b.article && { ...b.article };
    const lignes = b.lignes.length;
    expect(await fusionner(b)).toEqual({ ok: false, motif });
    expect(b.article).toEqual(avant);
    expect(b.lignes).toHaveLength(lignes);
    expect(b.modifications).toHaveLength(0);
  });

  it("refuse une arrivée hors du blog ou égale à la source, sans lire le site", async () => {
    for (const cible of [A, "/fr", "https://ailleurs.example/x"]) {
      const b = aFusionner();
      const f = site(() => page(A));
      expect(await fusionner(b, f, ENV, cible)).toEqual({ ok: false, motif: "non_permise" });
      expect(f).not.toHaveBeenCalled();
    }
  });

  it("deux clics : une seule fusion", async () => {
    const b = aFusionner();
    expect((await fusionner(b)).ok).toBe(true);
    expect(await fusionner(b)).toEqual({ ok: false, motif: "deja_faite" });
    expect(b.lignes).toHaveLength(1);
    expect(b.modifications).toHaveLength(1);
  });
});

describe("fusionner ferme la mesure ouverte de l'article source (constat 465)", () => {
  const mesure = (id: string, o: Record<string, unknown> = {}) => ({
    id,
    cibleId: "a1",
    etat: "appliquee",
    mesureApres: null,
    ...o,
  });

  it("mesure ouverte : finale et non concluante, relevés gardés", async () => {
    const releves = [{ jour: 7 }];
    const b = aFusionner({
      mesures: [
        mesure("m1"),
        mesure("m2", {
          etat: "mesuree",
          mesureApres: { releves, verdict: "degradation_unique", final: false },
        }),
      ],
    });
    await fusionner(b);
    expect(b.mesures[0]).toMatchObject({
      verdict: "non_concluant",
      mesureApres: { releves: [], verdict: "non_concluant", final: true, fermee: "fusion" },
    });
    expect(b.mesures[1]).toMatchObject({
      verdict: "non_concluant",
      mesureApres: { releves, verdict: "non_concluant", final: true },
    });
  });

  it("mesure déjà finale, annulée ou d'un autre article : intacte", async () => {
    const finale = { releves: [], verdict: "amelioration", final: true };
    const mesures = [
      mesure("m1", { etat: "mesuree", mesureApres: finale }),
      mesure("m2", { etat: "annulee" }),
      mesure("m3", { cibleId: "a2" }),
    ];
    const avant = structuredClone(mesures);
    const b = aFusionner({ mesures });
    await fusionner(b);
    expect(b.mesures).toEqual(avant);
  });

  it("proposition en attente : expirée, sinon la valider rouvrirait une mesure", async () => {
    const b = aFusionner({ mesures: [mesure("m1", { etat: "proposee" })] });
    await fusionner(b);
    expect(b.mesures[0]).toMatchObject({ etat: "expiree" });
  });

  it("fusion refusée : aucune mesure touchée", async () => {
    const b = aFusionner({ mesures: [mesure("m1")], renommages: 1 });
    await fusionner(b);
    expect(b.mesures[0]).toMatchObject({ mesureApres: null });
  });

  it("recette et indicateur remplis", async () => {
    const b = aFusionner();
    await fusionner(b);
    expect(b.modifications[0]).toMatchObject({ recette: "fusion_article", indicateur: "clics" });
  });
});

describe("annuler une fusion", () => {
  const fusionnee = async () => {
    const b = aFusionner();
    await fusionner(b);
    return { b, id: b.lignes[0]!.id };
  };

  it("rend le statut, le palier et les dates d'origine", async () => {
    const { b, id } = await fusionnee();
    expect(await annulerRedirection(b.prisma, id, "u2", T)).toEqual({
      source: A,
      article: "rendu",
    });
    expect(b.article).toMatchObject(ORIGINE);
    expect(b.lignes[0]).toMatchObject({ etat: "annulee" });
    expect(await listerRedirectionsServies(b.prisma)).toEqual([]);
  });

  it.each<[string, Partial<Article>, string]>([
    [
      "remis en ligne",
      { status: "published", indexationTier: "tier_2_noindex_follow" },
      "en_ligne",
    ],
    [
      "modifié en restant archivé",
      { updatedAt: new Date("2026-12-25T00:00:00Z") },
      "reste_archive",
    ],
  ])("article %s entre-temps : intact, et c'est dit", async (_n, geste, article) => {
    const { b, id } = await fusionnee();
    Object.assign(b.article!, geste);
    const avant = { ...b.article };
    expect(await annulerRedirection(b.prisma, id, "u2", T)).toEqual({ source: A, article });
    expect(b.article).toEqual(avant);
  });

  it("ligne sans `avant.article` : aucune écriture sur un article", async () => {
    const b = aFusionner({ article: { status: "archived" } });
    await valider(b);
    const avant = { ...b.article };
    expect(await annulerRedirection(b.prisma, b.lignes[0]!.id, "u2", T)).toEqual({
      source: A,
      article: null,
    });
    expect(b.article).toEqual(avant);
  });

  it("l'écran distingue une fusion d'une redirection simple", async () => {
    const { b } = await fusionnee();
    expect(await lireRedirectionsEcran(b.prisma)).toEqual([
      expect.objectContaining({ source: A, fusion: true }),
    ]);
    const c = base();
    await valider(c);
    expect(await lireRedirectionsEcran(c.prisma)).toEqual([
      expect.objectContaining({ fusion: false }),
    ]);
  });
});
