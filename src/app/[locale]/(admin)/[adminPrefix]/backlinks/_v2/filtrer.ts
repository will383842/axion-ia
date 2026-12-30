// Tri, filtres et pagination de la page Backlinks. Fonctions pures.

import type { SiteBacklinks } from "@/server/backlinks/schema";
import { possibleDe, resteAMettre } from "./contenus";

export const CASES = ["fait", "en-cours", "a-refaire", "idee", "mis-de-cote"] as const;
export type CaseSite = (typeof CASES)[number];

export const PUBLICS = ["tous", "apporteurs", "marque", "dirigeant"] as const;
export type PublicVise = (typeof PUBLICS)[number];

export const CONTENUS = ["tous", "articles", "produits", "a-mettre"] as const;
export type FiltreContenu = (typeof CONTENUS)[number];

export const PAR_PAGE = 30;
const RECHERCHE_MAX = 100;
const TROIS_JOURS_MS = 3 * 24 * 60 * 60 * 1000;

/** Vrai quand la copie a plus de 3 jours. */
export function estAncienne(genereLe: string, maintenant: number = Date.now()): boolean {
  return maintenant - Date.parse(genereLe) > TROIS_JOURS_MS;
}

export interface Filtres {
  case?: CaseSite | null;
  public?: PublicVise;
  contenu?: FiltreContenu;
  q?: string;
}

export interface Parametres {
  case: CaseSite | null;
  public: PublicVise;
  contenu: FiltreContenu;
  q: string;
  page: number;
}

type ValeurUrl = string | string[] | undefined;

const premiere = (v: ValeurUrl): string => (Array.isArray(v) ? (v[0] ?? "") : (v ?? ""));

/** Les paramètres d'URL, validés et bornés. */
export function lireParametres(sp: Record<string, ValeurUrl>): Parametres {
  const caseLue = premiere(sp["case"]);
  const publicLu = premiere(sp["public"]);
  const contenuLu = premiere(sp["contenu"]);
  const page = Number(premiere(sp["page"]));
  return {
    // Ancien lien « pas encore fait » : ces sites sont maintenant les idées.
    case: caseLue === "pas-fait" ? "idee" : (CASES.find((c) => c === caseLue) ?? null),
    public: PUBLICS.find((p) => p === publicLu) ?? "tous",
    contenu: CONTENUS.find((c) => c === contenuLu) ?? "tous",
    q: premiere(sp["q"]).trim().slice(0, RECHERCHE_MAX),
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}

export const aUneAlerteForte = (site: SiteBacklinks): boolean =>
  site.alertes.some((a) => a.niveau === 1);

/**
 * La case d'un site, première règle vraie : un site fait le reste (sauf alerte forte non suivie) ;
 * écarté ou suivi, il est mis de côté ; puis alerte forte, en cours, sinon c'est une idée.
 */
export function caseDe(site: SiteBacklinks): CaseSite {
  const aRefaire = site.suivi === null && aUneAlerteForte(site);
  if (site.statut === "fait") return aRefaire ? "a-refaire" : "fait";
  if (site.rang === "ecarte" || site.suivi !== null) return "mis-de-cote";
  if (aRefaire) return "a-refaire";
  return site.statut === "en cours" ? "en-cours" : "idee";
}

export function compter(sites: readonly SiteBacklinks[]): Record<CaseSite, number> {
  const nombres: Record<CaseSite, number> = {
    fait: 0,
    "en-cours": 0,
    "a-refaire": 0,
    idee: 0,
    "mis-de-cote": 0,
  };
  for (const site of sites) nombres[caseDe(site)] += 1;
  return nombres;
}

export const simplifier = (texte: string): string =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const comparerNoms = (a: { nom: string }, b: { nom: string }): number =>
  a.nom.localeCompare(b.nom, "fr");

function convient(site: SiteBacklinks, contenu: FiltreContenu): boolean {
  if (contenu === "tous") return true;
  if (contenu === "a-mettre") {
    return resteAMettre(site, "articles") || resteAMettre(site, "produits");
  }
  return possibleDe(site, contenu) === "oui";
}

/** Les sites du public visé qui répondent à la recherche, toutes cases confondues. */
export function retenir(
  sites: readonly SiteBacklinks[],
  filtres: Pick<Filtres, "public" | "contenu" | "q">,
): SiteBacklinks[] {
  const publicVise = filtres.public ?? "tous";
  const q = simplifier(filtres.q?.trim() ?? "");
  return sites
    .filter((site) => publicVise === "tous" || site.axes.includes(publicVise))
    .filter((site) => convient(site, filtres.contenu ?? "tous"))
    .filter(
      (site) =>
        !q ||
        [site.nom, site.famille ?? "", ...site.contenus.map((c) => c.titre)].some((t) =>
          simplifier(t).includes(q),
        ),
    );
}

const ORDRE: Record<CaseSite, number> = {
  "a-refaire": 0,
  "en-cours": 1,
  fait: 2,
  idee: 3,
  "mis-de-cote": 4,
};

/**
 * La liste affichée. Sans case ni recherche : les sites commencés seulement (ni idées, ni mis de
 * côté). Une recherche sans case cherche partout. Tri par case puis par nom.
 */
export function filtrer(sites: readonly SiteBacklinks[], filtres: Filtres): SiteBacklinks[] {
  const caseVoulue = filtres.case ?? null;
  const cherche = Boolean(filtres.q?.trim());
  return retenir(sites, filtres)
    .filter((site) => {
      const c = caseDe(site);
      if (caseVoulue) return c === caseVoulue;
      return cherche || (c !== "idee" && c !== "mis-de-cote");
    })
    .sort((a, b) => ORDRE[caseDe(a)] - ORDRE[caseDe(b)] || comparerNoms(a, b));
}

export function paginer<T>(
  liste: readonly T[],
  page: number,
  parPage: number = PAR_PAGE,
): { elements: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(liste.length / parPage));
  const bornee = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages);
  return {
    elements: liste.slice((bornee - 1) * parPage, bornee * parPage),
    page: bornee,
    totalPages,
  };
}
