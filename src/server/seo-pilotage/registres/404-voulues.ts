/**
 * Registre des 404 VOULUES (P-ia-8). PUR : aucune lecture base, aucun réseau.
 *
 * Une 404 est « voulue » quand le site la répond exprès. Un détecteur de 404 (alertes, diagnostic par
 * adresse, redirections déclarées) la lit pour ne PAS alerter dessus. Liste fermée : ajouter une entrée
 * demande une PR qui dit pourquoi (motif, raison, PR d'origine, date).
 *
 * Cas particulier Markdown : `/api/markdown/*` répond 404 uniquement quand la page HTML est noindex
 * (route `api/markdown/[type]/[slug]/route.ts`, H3/#3278). Si la page est INDEXABLE, la 404 est une vraie
 * panne : elle alerte. Sans information sur la page, on ne devine pas : elle alerte aussi.
 *
 * ÉTAT : aucun consommateur dans le dépôt à ce jour (seul son test l'importe). Un lot suivant le branche
 * (détecteur de 404 / alertes) ; tant qu'il n'est pas fait, ce module n'a aucun effet en production.
 */

import {
  type Filters,
  FILTER_KEYS,
  hasUnknownFilter,
  parsePageNumber,
} from "@/app/[locale]/galerie/filtres";

export interface Entree404Voulue {
  /** Identifiant stable. */
  readonly id: string;
  /** Chemin (sans hôte ni requête) concerné. */
  readonly motif: RegExp;
  readonly raison: string;
  /** PR d'origine de la décision. */
  readonly pr: string;
  /** Date de la décision (AAAA-MM-JJ). */
  readonly date: string;
  /** Vrai : voulue SEULEMENT si la page HTML correspondante est noindex. */
  readonly seulementSiPageNoindex?: boolean;
  /** Vrai : voulue SEULEMENT si l'adresse porte une requête (`?filtre=…`). */
  readonly seulementAvecRequete?: boolean;
  /** Vrai : voulue SEULEMENT si l'interrupteur des avis est éteint (`avis.affichage`). */
  readonly seulementSiAvisMasques?: boolean;
  /** Chemins qui alertent TOUJOURS, même si le motif correspond. */
  readonly sauf?: RegExp;
  /** Vrai : voulue SEULEMENT si la requête porte un filtre ou une page que le hub refuse. */
  readonly seulementSiFiltreGalerieRefuse?: boolean;
}

export const REGISTRE_404_VOULUES: ReadonlyArray<Entree404Voulue> = [
  {
    id: "markdown-faq-noindex",
    motif: /^\/api\/markdown\/faq\/[^/]+$/,
    raison: "Le Markdown d'une FAQ noindex n'existe pas : 404, jamais un 200 même noindex.",
    pr: "#3278",
    date: "2026-12-08",
    seulementSiPageNoindex: true,
  },
  {
    id: "markdown-autres-noindex",
    motif: /^\/api\/markdown\/(?:blog|actualites|guides|glossaire|connaissances)\/[^/]+$/,
    raison: "Même règle H3 : une page noindex n'a pas de version Markdown.",
    pr: "#3278",
    date: "2026-12-08",
    seulementSiPageNoindex: true,
  },
  {
    id: "avis-retires",
    motif: /^\/fr\/avis(?:\/.*)?$/,
    raison:
      "Avis masqués par l'interrupteur avis.affichage : 404 assumée. /avis/charte et /avis/deposer alertent toujours.",
    pr: "#2988",
    date: "2026-12-05",
    seulementSiAvisMasques: true,
    sauf: /^\/fr\/avis\/(?:charte|deposer)\/?$/,
  },
  {
    id: "galerie-filtres-inconnus",
    motif: /^\/fr\/galerie$/,
    raison:
      "Hub galerie avec un filtre ou une page inconnus : 404 voulue (G1 pagination, G9-4 ; voir aussi #2637).",
    pr: "#2705",
    date: "2026-12-02",
    seulementAvecRequete: true,
    seulementSiFiltreGalerieRefuse: true,
  },
];

export interface AbsenceVoulue {
  readonly id: string;
  readonly raison: string;
  readonly source: string;
}

/** Absences voulues (pas des 404 : des éléments qu'on ne doit PAS publier). */
export const ABSENCES_VOULUES: ReadonlyArray<AbsenceVoulue> = [
  {
    id: "organization-sans-aggregate-rating",
    raison:
      "Pas d'étoiles d'avis sur l'Organization : absence voulue, ne pas la signaler comme manque.",
    source: "S-google-51",
  },
];

export interface ContexteClassement404 {
  /** La page HTML correspondante est indexable ? `undefined` = inconnu. */
  readonly pageIndexable?: boolean;
  /** Les avis sont affichés (`avis.affichage`) ? `undefined` = inconnu : on ne devine pas, ça alerte. */
  readonly avisAffiches?: boolean;
}

export type Classement404 =
  { readonly voulue: true; readonly entree: Entree404Voulue } | { readonly voulue: false };

function decouper(adresse: string): { chemin: string; requete: string } | null {
  try {
    const u = new URL(adresse, "https://axion-ia.com");
    return { chemin: u.pathname, requete: u.search };
  } catch {
    return null;
  }
}

/** Le hub galerie refuse-t-il cette requête (module inconnu, valeur mal formée, page non canonique) ? */
function galerieRefuse(requete: string): boolean {
  const params = new URLSearchParams(requete);
  const filtres: Filters = {};
  for (const cle of FILTER_KEYS) {
    const v = params.get(cle);
    if (v !== null) filtres[cle] = v;
  }
  const page = params.get("page") ?? undefined;
  return hasUnknownFilter(filtres) || parsePageNumber(page) === null;
}

/** Une 404 sur cette adresse est-elle voulue ? Sinon, le détecteur doit alerter. */
export function classer404(adresse: string, ctx: ContexteClassement404): Classement404 {
  const url = decouper(adresse);
  if (url === null) return { voulue: false };
  for (const entree of REGISTRE_404_VOULUES) {
    if (!entree.motif.test(url.chemin)) continue;
    if (entree.seulementAvecRequete && url.requete === "") continue;
    if (entree.sauf?.test(url.chemin)) continue;
    if (entree.seulementSiAvisMasques && ctx.avisAffiches !== false) continue;
    if (entree.seulementSiFiltreGalerieRefuse && !galerieRefuse(url.requete)) continue;
    if (entree.seulementSiPageNoindex && ctx.pageIndexable !== false) continue;
    return { voulue: true, entree };
  }
  return { voulue: false };
}
