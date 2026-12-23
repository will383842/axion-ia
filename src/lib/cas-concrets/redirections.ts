/**
 * Renvois préparés depuis `redirections.json` (111 anciens identifiants de fiches retirées ou fusionnées).
 * Module PUR : il reçoit les données, il ne les importe pas (ni `server-only`, ni catalogue), pour pouvoir être lu
 * un jour par `next.config.ts`. INACTIF : rien n'appelle `renvois301` tant que la clé est éteinte (voir la PR).
 *
 * Une ancienne fiche n'a jamais eu de page sur le site. Le renvoi sert aux liens qui citeraient un identifiant
 * (`/fr/cas-concrets/cv-05`) : il mène au cas d'accueil s'il est PUBLIÉ. Sans cas d'accueil publié, aucun renvoi
 * n'est émis (une 301 reste en mémoire des navigateurs : on ne la pose pas vers une cible provisoire).
 */
import type { CasConcret, RedirectionCas } from "./types";

export interface RenvoiPrepare {
  ancien: string;
  /** Cas d'accueil final (chaînes suivies), ou `null` si la revue n'en donne pas. */
  accueil: string | null;
  raison: string;
}

/** Suit les chaînes (A → B → C) jusqu'à un cas du catalogue. Une boucle ou une impasse rend `null`. */
export function accueilFinal(
  ancien: string,
  redirections: ReadonlyArray<RedirectionCas>,
  idsCatalogue: ReadonlySet<string>,
): string | null {
  const parAncien = new Map(redirections.map((r) => [r.ancien, r.accueil]));
  const vus = new Set<string>();
  let courant: string | null = ancien;
  while (courant !== null && !idsCatalogue.has(courant)) {
    if (vus.has(courant)) return null;
    vus.add(courant);
    courant = parAncien.get(courant) ?? null;
  }
  return courant;
}

export function tableRenvois(
  redirections: ReadonlyArray<RedirectionCas>,
  catalogue: ReadonlyArray<Pick<CasConcret, "id">>,
): RenvoiPrepare[] {
  const ids = new Set(catalogue.map((c) => c.id));
  return redirections.map((r) => ({
    ancien: r.ancien,
    accueil: accueilFinal(r.ancien, redirections, ids),
    raison: r.raison,
  }));
}

export interface Renvoi301 {
  source: string;
  destination: string;
  statusCode: 301;
}

/**
 * Règles 301 au format de `next.config.ts` (`redirects()`). Clé éteinte : tableau VIDE.
 * `publies` = les cas publics (identifiant et adresse) ; seuls les renvois vers un cas public sont émis.
 */
export function renvois301(
  redirections: ReadonlyArray<RedirectionCas>,
  catalogue: ReadonlyArray<Pick<CasConcret, "id">>,
  publies: ReadonlyArray<Pick<CasConcret, "id" | "slug">>,
  allume: boolean,
): Renvoi301[] {
  if (!allume) return [];
  const slugPublie = new Map(publies.map((c) => [c.id, c.slug]));
  return tableRenvois(redirections, catalogue).flatMap((r) => {
    const slug = r.accueil ? slugPublie.get(r.accueil) : undefined;
    if (!slug) return [];
    return [
      {
        source: `/fr/cas-concrets/${r.ancien.toLowerCase()}`,
        destination: `/fr/cas-concrets/${slug}`,
        statusCode: 301 as const,
      },
    ];
  });
}
