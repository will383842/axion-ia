/**
 * P-sitemap-6 : écart entre le plan du site et la base. Deux comptes, LECTURE SEULE des sources :
 *  - « hors plan » : page publique, en ligne et indexable, absente de tout plan de pages ;
 *  - « retirées encore au plan » : adresse au plan dont la page est retirée (route supprimée, article non
 *    publié, entrée de la base de connaissances supprimée ou non publiée) et qu'aucune autre source ne publie.
 *
 * Calculé par l'inventaire (mêmes plans, mêmes routes), rangé dans `ContentGenConfig`, clé `seo:ecart-plan`.
 * ÉTEINT PAR DÉFAUT : sans `SEO_ECART_PLAN_ENABLED="true"` EXACT, rien n'est lu ni écrit.
 * Plan illisible ou vide : le relevé précédent est gardé (jamais de « 0 » inventé).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { buildKbPublicUrl } from "../adaptateur/axion-content-knowledge-routes";
import { requeteBornee, texteBorne, type Fetcher } from "../sondes/http";
import { normaliserAdresse } from "./adresse";

export const CLE_ECART_PLAN = "seo:ecart-plan";
export const CHEMINS_MAX = 200;
const LOT = 500;

export function ecartPlanActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ECART_PLAN_ENABLED"] === "true";
}

export interface Liste {
  readonly total: number;
  /** Au plus `CHEMINS_MAX`, triés. */
  readonly chemins: ReadonlyArray<string>;
}

export interface EcartPlan {
  readonly jour: string;
  readonly horsPlan: Liste;
  readonly retireesAuPlan: Liste;
  /** Hubs en `noindex`, avec du contenu, absents du plan. Absent = pas encore mesuré. */
  readonly aRemettre?: Liste;
  readonly hubsNonLus?: number;
}

export interface PrismaEcartPlan {
  readonly siteRoute: Pick<PrismaClient["siteRoute"], "findMany">;
  readonly articleTranslation?: Pick<PrismaClient["articleTranslation"], "findMany">;
  readonly knowledgeTranslation?: Pick<PrismaClient["knowledgeTranslation"], "findMany">;
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique" | "upsert">;
}

export interface EntreeEcart {
  readonly cheminsDuPlan: ReadonlySet<string>;
  readonly routesIndexables: ReadonlySet<string>;
  /** Toutes les routes publiques en ligne (indexables ou non). */
  readonly routesVivantes: ReadonlySet<string>;
}

const lots = <T>(l: ReadonlyArray<T>): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < l.length; i += LOT) out.push(l.slice(i, i + LOT));
  return out;
};

const liste = (chemins: ReadonlyArray<string>): Liste => ({
  total: chemins.length,
  chemins: [...chemins].sort().slice(0, CHEMINS_MAX),
});

export async function calculerEcartPlan(
  prisma: PrismaEcartPlan,
  e: EntreeEcart,
): Promise<{ readonly horsPlan: Liste; readonly retireesAuPlan: Liste }> {
  // EN désactivé : les plans ne portent que le français.
  const horsPlan = [...e.routesIndexables].filter(
    (c) => (c === "/fr" || c.startsWith("/fr/")) && !e.cheminsDuPlan.has(c),
  );

  const retirees = new Set<string>();
  const publiees = new Set<string>(e.routesVivantes);
  const plan = [...e.cheminsDuPlan];
  for (const lot of lots(plan)) {
    const routes = await prisma.siteRoute.findMany({
      where: { removedAt: { not: null }, pathRendered: { in: lot } },
      select: { pathRendered: true },
    });
    for (const r of routes) if (r.pathRendered) retirees.add(r.pathRendered);
  }
  const slugs = [...new Set(plan.map((c) => c.split("/").at(-1) ?? "").filter(Boolean))];
  for (const lot of lots(slugs)) {
    if (prisma.articleTranslation) {
      const articles = await prisma.articleTranslation.findMany({
        where: { locale: "fr", slug: { in: lot } },
        select: { slug: true, article: { select: { status: true } } },
      });
      for (const a of articles) {
        (a.article.status === "published" ? publiees : retirees).add(`/fr/blog/${a.slug}`);
      }
    }
    if (prisma.knowledgeTranslation) {
      const entrees = await prisma.knowledgeTranslation.findMany({
        where: { locale: "fr", slug: { in: lot } },
        select: { slug: true, entry: { select: { type: true, status: true, deletedAt: true } } },
      });
      for (const k of entrees) {
        const url = buildKbPublicUrl(k.entry.type, "fr", k.slug);
        if (!url) continue;
        const vivante = k.entry.status === "published" && k.entry.deletedAt === null;
        (vivante ? publiees : retirees).add(`/fr${url}`);
      }
    }
  }
  const retireesAuPlan = [...retirees].filter((c) => e.cheminsDuPlan.has(c) && !publiees.has(c));
  return { horsPlan: liste(horsPlan), retireesAuPlan: liste(retireesAuPlan) };
}

export const HUBS_LUS_MAX = 40;

/** Lit un hub : délai court, et une redirection n'est jamais suivie (elle peut quitter le site). */
export async function lireHub(f: Fetcher, url: string): Promise<string | null> {
  const r = await requeteBornee(f, url, {
    redirect: "manual",
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; AxionIA-SEO-Inventaire/1.0; +https://axion-ia.com)",
    },
  });
  return r.ok && r.res.status === 200 ? (await texteBorne(r.res)) || null : null;
}

/** Liens du contenu (`<main>` s'il existe : le menu et le pied de page ne comptent pas). */
function cheminsLies(html: string, base: string): Set<string> {
  const corps = /<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ?? html;
  const hote = new URL(base).hostname;
  const out = new Set<string>();
  for (const m of corps.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']*)["']/gi)) {
    try {
      const u = new URL(m[1] ?? "", base);
      if (u.hostname === hote) out.add(u.pathname.replace(/\/+$/, "") || "/");
    } catch {
      /* lien mal formé */
    }
  }
  return out;
}

/**
 * « Hub vide devenu plein » : page publique non indexable, hors plan, qui a des pages filles au plan.
 * Elle est relue : si son contenu lie au moins une de ces pages, elle est à remettre au plan. Lecture
 * seule ; une page illisible est comptée « non lue », jamais signalée.
 */
export async function calculerHubsARemettre(e: {
  readonly base: string;
  readonly routesVivantes: ReadonlySet<string>;
  readonly routesIndexables: ReadonlySet<string>;
  readonly cheminsDuPlan: ReadonlySet<string>;
  readonly lire: (url: string) => Promise<string | null>;
}): Promise<{ readonly liste: Liste; readonly nonLus: number }> {
  const hubs = new Map<string, string[]>();
  for (const c of e.routesVivantes) {
    if (c.startsWith("/fr/") && !e.routesIndexables.has(c) && !e.cheminsDuPlan.has(c)) {
      hubs.set(c, []);
    }
  }
  // Chaque page du plan est rangée sous ses pages parentes : une seule passe sur le plan.
  for (const c of e.cheminsDuPlan) {
    for (let i = c.lastIndexOf("/"); i > 0; i = c.lastIndexOf("/", i - 1)) {
      if (!c.startsWith("/page/", i)) hubs.get(c.slice(0, i))?.push(c);
    }
  }
  const candidats = [...hubs]
    .map(([hub, filles]) => ({ hub, filles }))
    .filter((x) => x.filles.length > 0)
    .sort((a, b) => a.hub.localeCompare(b.hub));
  const aRemettre: string[] = [];
  let nonLus = Math.max(0, candidats.length - HUBS_LUS_MAX);
  for (const { hub, filles } of candidats.slice(0, HUBS_LUS_MAX)) {
    const html = await e.lire(`${e.base}${hub}`);
    if (html === null) {
      nonLus += 1;
      continue;
    }
    const lies = cheminsLies(html, e.base);
    if (filles.some((f) => lies.has(f))) aRemettre.push(hub);
  }
  return { liste: liste(aRemettre), nonLus };
}

export async function majEcartPlan(
  prisma: PrismaEcartPlan,
  e: {
    readonly adressesPlan: ReadonlyArray<string> | null;
    readonly routesIndexables: ReadonlySet<string>;
    readonly routesVivantes: ReadonlySet<string>;
    readonly jour: string;
    readonly env?: Readonly<Record<string, string | undefined>>;
    /** Relecture des hubs en `noindex` ; absents = liste « à remettre au plan » non mesurée. */
    readonly base?: string;
    readonly lire?: (url: string) => Promise<string | null>;
  },
): Promise<void> {
  if (!ecartPlanActif(e.env)) return;
  const cheminsDuPlan = new Set<string>();
  for (const u of e.adressesPlan ?? []) {
    const n = normaliserAdresse(u);
    if (n) cheminsDuPlan.add(n.chemin);
  }
  if (cheminsDuPlan.size === 0) return;
  const calcul = await calculerEcartPlan(prisma, { ...e, cheminsDuPlan });
  const hubs =
    e.base && e.lire
      ? await calculerHubsARemettre({
          base: e.base,
          lire: e.lire,
          cheminsDuPlan,
          routesVivantes: e.routesVivantes,
          routesIndexables: e.routesIndexables,
        })
      : null;
  const value = JSON.parse(
    JSON.stringify({
      jour: e.jour,
      ...calcul,
      ...(hubs ? { aRemettre: hubs.liste, hubsNonLus: hubs.nonLus } : {}),
    }),
  ) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_ECART_PLAN },
    create: {
      key: CLE_ECART_PLAN,
      value,
      description: "P-sitemap-6 : pages hors plan et pages retirées encore au plan",
    },
    update: { value },
  });
}

/** `null` = jamais relevé, illisible ou mal formé : jamais un zéro. */
export async function lireEcartPlan(prisma: {
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique">;
}): Promise<EcartPlan | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_ECART_PLAN } });
    const v = ligne?.value as Partial<EcartPlan> | null | undefined;
    if (
      !v ||
      typeof v.jour !== "string" ||
      typeof v.horsPlan?.total !== "number" ||
      !Array.isArray(v.horsPlan.chemins) ||
      typeof v.retireesAuPlan?.total !== "number" ||
      !Array.isArray(v.retireesAuPlan.chemins)
    ) {
      return null;
    }
    return v as EcartPlan;
  } catch {
    return null;
  }
}
