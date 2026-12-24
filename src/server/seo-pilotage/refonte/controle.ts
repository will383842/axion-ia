/**
 * SEO-REFONTE-1 : contrôle SEO d'une page passée en version 2027, à partir de son HTML rendu et de sa
 * présence au plan du site. PUR (aucun réseau, base ni variable d'environnement).
 */
export type DefautRefonte =
  | "titre"
  | "description"
  | "canonique"
  | "noindex"
  | "jsonld_absent"
  | "jsonld_illisible"
  | "fil_ariane"
  | "h1"
  | "hors_plan"
  | "sans_lastmod";

const sansBarre = (u: string) => u.replace(/\/$/, "");

function lireCanonique(html: string): string | undefined {
  return /<link[^>]+rel=["']canonical["'][^>]*>/i
    .exec(html)?.[0]
    .match(/href=["']([^"']+)["']/i)?.[1];
}

function lireBlocsJsonLd(html: string): string[] {
  return [
    ...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ].map((m) => m[1] ?? "");
}

/**
 * Note la date d'une page au plan. Une page peut figurer dans plusieurs plans (pages, images) : la date la
 * plus récente est gardée, et un plan sans date (images) n'efface jamais celle d'un autre.
 */
export function noterAuPlan(
  plan: Map<string, string | null>,
  chemin: string,
  lastmod: string | null,
): void {
  const connue = plan.get(chemin) ?? null;
  const t = (d: string | null) => (d === null ? NaN : Date.parse(d));
  const garder = connue !== null && !(t(lastmod) > t(connue) || Number.isNaN(t(connue)));
  plan.set(chemin, garder ? connue : (lastmod ?? connue));
}

export function controlerPage(
  url: string,
  html: string,
  plan: { present: boolean; lastmod: string | null },
): DefautRefonte[] {
  const out: DefautRefonte[] = [];
  if (!/<title[^>]*>[^<]+<\/title>/i.test(html)) out.push("titre");
  if (!/<meta[^>]+name=["']description["'][^>]+content=["'][^"']/i.test(html))
    out.push("description");
  const href = lireCanonique(html);
  if (!href || sansBarre(href) !== sansBarre(url)) out.push("canonique");
  if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) out.push("noindex");

  const blocs = lireBlocsJsonLd(html);
  let illisible = false;
  for (const b of blocs) {
    try {
      JSON.parse(b);
    } catch {
      illisible = true;
    }
  }
  if (blocs.length === 0) out.push("jsonld_absent");
  if (illisible) out.push("jsonld_illisible");
  const accueil = /\/fr$/.test(sansBarre(url));
  if (!accueil && !blocs.some((b) => b.includes('"BreadcrumbList"'))) out.push("fil_ariane");

  const sansScripts = html.replace(/<(script|template)\b[\s\S]*?<\/\1>/gi, "");
  if ((sansScripts.match(/<h1\b/gi) ?? []).length !== 1) out.push("h1");
  if (!plan.present) out.push("hors_plan");
  else if (!plan.lastmod) out.push("sans_lastmod");
  return out;
}

/** Ce qu'on compare d'une page, d'un côté (avant ou après). */
export type EtatSeo = {
  statut: number;
  types: string[];
  canonique: string | null;
  auPlan: boolean;
  lastmod: string | null;
};

function ajouterTypes(noeud: unknown, types: Set<string>): void {
  if (Array.isArray(noeud)) {
    for (const n of noeud) ajouterTypes(n, types);
    return;
  }
  if (!noeud || typeof noeud !== "object") return;
  for (const [cle, valeur] of Object.entries(noeud)) {
    if (cle !== "@type") ajouterTypes(valeur, types);
    else
      for (const t of Array.isArray(valeur) ? valeur : [valeur])
        if (typeof t === "string") types.add(t);
  }
}

/**
 * `origine` est celle que le plan du site de ce côté déclare : une canonique sur cette origine est
 * réduite à son chemin, pour que deux serveurs différents se comparent. Toute autre reste entière.
 */
export function lireEtatSeo(
  origine: string,
  reponse: { statut: number; html: string },
  plan: { present: boolean; lastmod: string | null },
): EtatSeo {
  const types = new Set<string>();
  for (const bloc of lireBlocsJsonLd(reponse.html)) {
    try {
      ajouterTypes(JSON.parse(bloc), types);
    } catch {
      // Bloc illisible : il n'apporte aucun type, ceux d'avant apparaîtront perdus.
    }
  }
  const href = lireCanonique(reponse.html);
  let canonique: string | null = null;
  if (href) {
    const local = href === origine || href.startsWith(`${origine}/`);
    canonique = sansBarre(local ? href.slice(origine.length) : href) || "/";
  }
  return {
    statut: reponse.statut,
    types: [...types].sort(),
    canonique,
    auPlan: plan.present,
    lastmod: plan.lastmod,
  };
}

type Change<T> = { avant: T; apres: T };

export type EcartPage = {
  cle: string;
  url: string;
  statutApres?: number;
  typesPerdus?: string[];
  typesAjoutes?: string[];
  canonique?: Change<string | null>;
  auPlan?: Change<boolean>;
  lastmod?: Change<string | null>;
};

export type BilanComparaison = {
  ecarts: EcartPage[];
  /** Rien ne permet de les dire inchangées : à regarder à la main. */
  nonComparees: Array<{ cle: string; url: string | null; motif: string }>;
  /** Liste seulement : rien n'est purgé ni envoyé. */
  aPurgerEtSignaler: string[];
};

const panne = (statut: number) => statut === 429 || statut >= 500;

export function comparerPages(
  entrees: Array<{ cle: string; url: string; avant: EtatSeo | null; apres: EtatSeo | null }>,
): BilanComparaison {
  const bilan: BilanComparaison = { ecarts: [], nonComparees: [], aPurgerEtSignaler: [] };
  for (const { cle, url, avant, apres } of entrees) {
    const motif = !avant
      ? "avant : non lue"
      : avant.statut !== 200
        ? `avant : HTTP ${avant.statut}`
        : !apres
          ? "après : non lue"
          : panne(apres.statut)
            ? `après : HTTP ${apres.statut}`
            : null;
    if (motif || !avant || !apres) {
      bilan.nonComparees.push({ cle, url, motif: motif ?? "non lue" });
      continue;
    }
    const ecart: EcartPage = { cle, url };
    if (apres.statut !== 200) ecart.statutApres = apres.statut;
    else {
      const perdus = avant.types.filter((t) => !apres.types.includes(t));
      const ajoutes = apres.types.filter((t) => !avant.types.includes(t));
      if (perdus.length) ecart.typesPerdus = perdus;
      if (ajoutes.length) ecart.typesAjoutes = ajoutes;
      if (avant.canonique !== apres.canonique)
        ecart.canonique = { avant: avant.canonique, apres: apres.canonique };
      if (avant.auPlan !== apres.auPlan)
        ecart.auPlan = { avant: avant.auPlan, apres: apres.auPlan };
      if (avant.lastmod !== apres.lastmod)
        ecart.lastmod = { avant: avant.lastmod, apres: apres.lastmod };
    }
    if (Object.keys(ecart).length > 2) {
      bilan.ecarts.push(ecart);
      bilan.aPurgerEtSignaler.push(url);
    }
  }
  return bilan;
}
