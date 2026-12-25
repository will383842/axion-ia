// Tri, filtres et pagination de la page Backlinks. Fonctions pures.

import type { SiteBacklinks } from "@/server/backlinks/schema";

export const CASES = ["a-refaire", "en-cours", "fait", "pas-fait"] as const;
export type CaseSite = (typeof CASES)[number];

export const PUBLICS = ["tous", "apporteurs", "marque", "dirigeant"] as const;
export type PublicVise = (typeof PUBLICS)[number];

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
  q?: string;
}

export interface Parametres {
  case: CaseSite | null;
  public: PublicVise;
  q: string;
  page: number;
}

type ValeurUrl = string | string[] | undefined;

const premiere = (v: ValeurUrl): string => (Array.isArray(v) ? (v[0] ?? "") : (v ?? ""));

/** Les paramètres d'URL, validés et bornés. */
export function lireParametres(sp: Record<string, ValeurUrl>): Parametres {
  const caseLue = premiere(sp["case"]);
  const publicLu = premiere(sp["public"]);
  const page = Number(premiere(sp["page"]));
  return {
    case: CASES.find((c) => c === caseLue) ?? null,
    public: PUBLICS.find((p) => p === publicLu) ?? "tous",
    q: premiere(sp["q"]).trim().slice(0, RECHERCHE_MAX),
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}

const aUneAlerteForte = (site: SiteBacklinks): boolean => site.alertes.some((a) => a.niveau === 1);

/** La case d'un site : un site suivi garde son statut, sinon une alerte forte le met à refaire. */
export function caseDe(site: SiteBacklinks): CaseSite {
  if (site.suivi === null && aUneAlerteForte(site)) return "a-refaire";
  if (site.statut === "fait") return "fait";
  if (site.statut === "en cours") return "en-cours";
  return "pas-fait";
}

export function compter(sites: readonly SiteBacklinks[]): Record<CaseSite, number> {
  const nombres: Record<CaseSite, number> = {
    "a-refaire": 0,
    "en-cours": 0,
    fait: 0,
    "pas-fait": 0,
  };
  for (const site of sites) nombres[caseDe(site)] += 1;
  return nombres;
}

const simplifier = (texte: string): string =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Les sites retenus, alertes fortes d'abord puis par nom. */
export function filtrer(sites: readonly SiteBacklinks[], filtres: Filtres): SiteBacklinks[] {
  const { case: caseVoulue, public: publicVise = "tous" } = filtres;
  const q = simplifier(filtres.q?.trim() ?? "");
  return sites
    .filter((site) => !caseVoulue || caseDe(site) === caseVoulue)
    .filter((site) => publicVise === "tous" || site.axes.includes(publicVise))
    .filter(
      (site) =>
        !q ||
        [site.nom, site.famille ?? "", ...site.contenus.map((c) => c.titre)].some((t) =>
          simplifier(t).includes(q),
        ),
    )
    .sort(
      (a, b) =>
        Number(aUneAlerteForte(b)) - Number(aUneAlerteForte(a)) || a.nom.localeCompare(b.nom, "fr"),
    );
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
