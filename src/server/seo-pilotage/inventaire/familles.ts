/**
 * Inventaire des adresses connues de Google (V2-4) : familles et état ATTENDU. PUR.
 *
 * Table ordonnée de règles (la première qui correspond gagne ; l'ordre est figé par un test) tirée du
 * rapport C : pour chaque adresse, ce que le site DOIT répondre. L'écart entre cet état attendu et ce que
 * dit Google (V2-4 c) est ce que la console montre.
 *
 * Le contexte vient du plan du site et de `SiteRoute` : une page présente au plan est indexable (le plan
 * est déjà filtré par l'indexabilité, y compris `isFaqItemIndexable` pour les FAQ) ; une FAQ, une ville ou
 * un service × ville ABSENT du plan est « noindex voulu ».
 */
import { classer404 } from "../registres/404-voulues";
import type { AdresseNormalisee } from "./adresse";

export const ETATS_ATTENDUS = [
  "indexable",
  "redirection",
  "noindex_voulu",
  "bloquee_voulue",
  "canonique_ailleurs",
  "introuvable_voulue",
  "a_classer",
] as const;
export type EtatAttendu = (typeof ETATS_ATTENDUS)[number];

export type FamilleHorsIndex =
  "page_redirigee" | "page_canonique_ailleurs" | "page_privee" | "page_fermee" | "page_eteinte";

export interface ContexteFamilles {
  /** Chemins (avec requête triée) présents dans les plans du site. */
  readonly cheminsDuPlan: ReadonlySet<string>;
  /** Chemins des `SiteRoute` publiques marquées indexables. */
  readonly routesIndexables: ReadonlySet<string>;
  /** Pages du site hors index EXPRÈS (chemin → famille), d'après `SiteRoute.noindexReason`. */
  readonly horsIndex?: ReadonlyMap<string, FamilleHorsIndex>;
  /** Le site redirige-t-il ce chemin exprès (`redirections-declarees`) ? */
  readonly estRedirigee?: (pathname: string) => boolean;
}

export interface Classement {
  readonly famille: string;
  readonly etatAttendu: EtatAttendu;
}

interface Regle {
  readonly famille: string;
  readonly etatAttendu: EtatAttendu;
  readonly test: (a: AdresseNormalisee, ctx: ContexteFamilles) => boolean;
}

const PARAMETRES_SUIVI = /(?:^|[?&])(?:depuis|service|q|utm_[a-z]+|gclid|fbclid)=/;
const PAGES_CONSOLIDEES = /^\/fr\/(?:appel|contact|demande-devis)$/;
const LIENS_PERSONNELS =
  /^\/(?:document|questionnaire|guide-reseau|apporteur\/dossier|formateur\/dossier)\//;
const ESPACES_ET_SERVICES =
  /^\/fr\/(?:espace-client|espace-formateur|portail|mes-donnees|confirmation|desabonnement|vivier-opposition|completer-ma-candidature|apercu-contenu|recherche)(?:\/|$)/;
const segments = (p: string): string[] => p.split("/").filter(Boolean);
const estFichier = (p: string): boolean => /\.[a-z0-9]{2,5}$/i.test(p);

/** Un article change de rubrique sans changer de slug : on cherche sa page dans les trois. */
const RUBRIQUES_ARTICLE = ["blog", "actualites", "guides"];

/**
 * Version Markdown d'une page noindex : 404 VOULUE (registre `404-voulues`). Si la page est à indexer, sa
 * version Markdown doit répondre : une 404 y reste un écart.
 */
function markdownFerme(a: AdresseNormalisee, c: ContexteFamilles): boolean {
  const [, , type = "", slug = ""] = segments(a.pathname);
  const rubriques = RUBRIQUES_ARTICLE.includes(type) ? RUBRIQUES_ARTICLE : [type];
  const pageIndexable = rubriques.some((r) => {
    const page = `/fr/${r}/${slug}`;
    return c.cheminsDuPlan.has(page) || c.routesIndexables.has(page);
  });
  return classer404(a.pathname, { pageIndexable }).voulue;
}

const horsIndex =
  (famille: FamilleHorsIndex) =>
  (a: AdresseNormalisee, c: ContexteFamilles): boolean =>
    c.horsIndex?.get(a.chemin) === famille;

/** Ordre FIGÉ (test) : les règles techniques d'abord, puis « au plan », puis les familles hors plan. */
export const REGLES: ReadonlyArray<Regle> = [
  { famille: "mal_codee", etatAttendu: "introuvable_voulue", test: (a) => a.malCodee },
  {
    famille: "http_www",
    etatAttendu: "redirection",
    test: (a) => a.schema === "http" || a.hote.startsWith("www."),
  },
  {
    famille: "markdown_ferme",
    etatAttendu: "introuvable_voulue",
    test: (a, c) => a.pathname.startsWith("/api/markdown/") && markdownFerme(a, c),
  },
  {
    famille: "markdown",
    etatAttendu: "noindex_voulu",
    test: (a) => a.pathname.startsWith("/api/markdown/"),
  },
  {
    famille: "api",
    etatAttendu: "bloquee_voulue",
    test: (a) => a.pathname === "/api" || a.pathname.startsWith("/api/"),
  },
  { famille: "en", etatAttendu: "redirection", test: (a) => /^\/en(?:\/|$)/.test(a.pathname) },
  {
    famille: "telecharger",
    etatAttendu: "bloquee_voulue",
    test: (a) => segments(a.pathname).includes("telecharger"),
  },
  {
    famille: "appel_reserver",
    etatAttendu: "bloquee_voulue",
    test: (a) => /\/appel\/(?:[^/]+\/)?reserver(?:\/|$)/.test(a.pathname),
  },
  {
    // Espaces à lien personnel, servis SANS /fr/ avec `X-Robots-Tag: noindex` (next.config) : avant
    // « sans_fr », qui attendrait à tort une redirection.
    famille: "lien_personnel",
    etatAttendu: "noindex_voulu",
    test: (a) => LIENS_PERSONNELS.test(a.pathname),
  },
  {
    famille: "fichier_technique",
    etatAttendu: "a_classer",
    test: (a) => !a.pathname.startsWith("/fr/") && estFichier(a.pathname),
  },
  {
    famille: "sans_fr",
    etatAttendu: "redirection",
    // Une page réellement servie sans /fr/ (page de maintenance, liens de dossier) est classée plus bas.
    test: (a, c) =>
      a.pathname !== "/fr" && !/^\/fr(?:\/|$)/.test(a.pathname) && !c.horsIndex?.has(a.chemin),
  },
  {
    famille: "parametre_suivi",
    etatAttendu: "canonique_ailleurs",
    test: (a) =>
      a.requete !== "" && (PARAMETRES_SUIVI.test(a.requete) || PAGES_CONSOLIDEES.test(a.pathname)),
  },
  {
    famille: "au_plan",
    etatAttendu: "indexable",
    test: (a, c) => c.cheminsDuPlan.has(a.chemin),
  },
  // Après « au plan » : une page fermée ou redirigée que le plan annonce encore reste un écart.
  {
    famille: "page_redirigee",
    etatAttendu: "redirection",
    test: (a, c) => (c.estRedirigee?.(a.pathname) ?? false) || horsIndex("page_redirigee")(a, c),
  },
  {
    famille: "page_canonique_ailleurs",
    etatAttendu: "canonique_ailleurs",
    test: horsIndex("page_canonique_ailleurs"),
  },
  { famille: "page_privee", etatAttendu: "noindex_voulu", test: horsIndex("page_privee") },
  { famille: "page_fermee", etatAttendu: "noindex_voulu", test: horsIndex("page_fermee") },
  {
    famille: "page_eteinte",
    etatAttendu: "introuvable_voulue",
    test: horsIndex("page_eteinte"),
  },
  {
    // Espaces connectés et pages de service du site : noindex par leur page ou leur gabarit.
    famille: "espace_ou_service",
    etatAttendu: "noindex_voulu",
    test: (a) => ESPACES_ET_SERVICES.test(a.pathname),
  },
  {
    // L10 : un département absent du plan l'est exprès (ni collaborateur, ni contenu propre).
    famille: "departement_sans_contenu",
    etatAttendu: "noindex_voulu",
    test: (a) => /^\/fr\/implantations\/[^/]+\/departement\/[^/]+$/.test(a.pathname),
  },
  {
    famille: "siteroute_indexable",
    etatAttendu: "indexable",
    test: (a, c) => c.routesIndexables.has(a.chemin),
  },
  {
    famille: "faq_track_b",
    etatAttendu: "noindex_voulu",
    test: (a) => /^\/fr\/faq\/[^/]+$/.test(a.pathname),
  },
  {
    famille: "ville_hors_liste",
    etatAttendu: "noindex_voulu",
    test: (a) => /^\/fr\/implantations\/[^/]+\/[^/]+(?:\/.*)?$/.test(a.pathname),
  },
  {
    famille: "service_ville",
    etatAttendu: "noindex_voulu",
    test: (a) => /^\/fr\/[^/]+\/par-ville\/[^/]+$/.test(a.pathname),
  },
  {
    famille: "offre_close",
    etatAttendu: "redirection",
    test: (a) => /^\/fr\/carrieres\/[^/]+$/.test(a.pathname),
  },
  {
    famille: "galerie_inconnue",
    etatAttendu: "introuvable_voulue",
    test: (a) =>
      /^\/fr\/galerie\/.+/.test(a.pathname) || (a.pathname === "/fr/galerie" && a.requete !== ""),
  },
];

export const FAMILLE_DEFAUT: Classement = { famille: "a_classer", etatAttendu: "a_classer" };

export function classerAdresse(a: AdresseNormalisee, ctx: ContexteFamilles): Classement {
  for (const r of REGLES)
    if (r.test(a, ctx)) return { famille: r.famille, etatAttendu: r.etatAttendu };
  return FAMILLE_DEFAUT;
}
