// « Voir un exemple de page » : la cible du lien (EXEMPLE-1).
//
// Module sans `server-only`, importable par le worker : toute lecture de base passe par un
// paramètre. Jamais d'exception ; jamais une page non publiée.

import { SITE_URL } from "@/lib/site-url";

export const PAGE_EXEMPLE_PAR_DEFAUT = "/fr/equipe/williams";
export const CLE_PAGES_EXEMPLE = "equipe.pages_exemple";
export const NB_PAGES_EXEMPLE_MAX = 3;

const FORME_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LONGUEUR_SLUG_MAX = 120;

export function slugExempleValide(s: unknown): s is string {
  return typeof s === "string" && s.length <= LONGUEUR_SLUG_MAX && FORME_SLUG.test(s);
}

/** Valeur lue en base (`SiteSetting`) → slugs de bonne forme, trois au plus. Tout le reste → []. */
export function lireSlugsExemple(valeur: unknown): string[] {
  if (!Array.isArray(valeur)) return [];
  return valeur.filter(slugExempleValide).slice(0, NB_PAGES_EXEMPLE_MAX);
}

export interface LecteurPagesExemple {
  slugs: () => Promise<string[]>;
  estPublie: (slug: string) => Promise<boolean>;
}

export async function lienPageExemple(lire: LecteurPagesExemple, absolu = false): Promise<string> {
  let chemin = PAGE_EXEMPLE_PAR_DEFAUT;
  try {
    for (const slug of lireSlugsExemple(await lire.slugs())) {
      if (await lire.estPublie(slug)) {
        chemin = `/fr/equipe/${slug}`;
        break;
      }
    }
  } catch {
    chemin = PAGE_EXEMPLE_PAR_DEFAUT;
  }
  return absolu ? `${SITE_URL}${chemin}` : chemin;
}
