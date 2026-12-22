/**
 * Moteur de diagnostic par adresse (fiche O4). PUR, LECTURE SEULE : aucune correction appliquée,
 * aucun appel réseau. Entrée = la ligne d'inspection déjà relevée par le dépôt (`gsc_inspections`)
 * plus des constats internes optionnels. Sortie = une cause classée et sa recette (texte fixe).
 */
import { codeMotif } from "../motifs/codes";
import { canoniqueDivergente } from "../inspection/enrichis";
import { RECETTES, type CauseGoogle, type CauseInterne, type Recette } from "./recettes";

export interface EntreeDiagnostic {
  readonly chemin: string;
  readonly couverture: string | null;
  readonly canoniqueGoogle?: string | null;
  readonly canoniqueDeclaree?: string | null;
  readonly robotsTxtState?: string | null;
  readonly pageFetchState?: string | null;
  readonly indexingState?: string | null;
  /** `lastCrawlTime` de l'inspection (colonne `dernier_passage_robot`). */
  readonly dernierPassageRobot: Date | null;
  /** Dernière correction connue pour cette adresse ; une inspection plus ancienne est ignorée. */
  readonly derniereCorrection?: Date | null;
  /** Constats internes ; `undefined` = non constaté (jamais deviné). */
  readonly orpheline?: boolean;
  readonly dansPlanDuSite?: boolean;
  readonly motsDuContenu?: number;
  readonly titreEnDouble?: boolean;
  readonly descriptionEnDouble?: boolean;
  /** R10 : constats de l'instantané `seo:titres-descriptions` ; absents = non constatés. */
  readonly titreAbsent?: boolean;
  readonly descriptionAbsente?: boolean;
  readonly titreGabarit?: boolean;
  readonly anneePerimee?: boolean;
  readonly bourrage?: boolean;
}

export const SEUIL_CONTENU_MINCE = 300;

export type Diagnostic =
  | { readonly etat: "ignore"; readonly raison: "inspection_anterieure_a_la_correction" }
  | {
      readonly etat: "ok";
      readonly chemin: string;
      /** `null` = page indexée, aucun motif Google. */
      readonly causeGoogle: CauseGoogle | null;
      readonly causesInternes: readonly CauseInterne[];
      readonly recettes: ReadonlyArray<{ readonly cause: CauseGoogle | CauseInterne } & Recette>;
    };

const PAR_ETAT_FETCH: Readonly<Record<string, CauseGoogle>> = {
  SOFT_404: "soft_404",
  NOT_FOUND: "introuvable_404",
  REDIRECT_ERROR: "redirection",
  SERVER_ERROR: "erreur_serveur",
  BLOCKED_ROBOTS_TXT: "bloquee_robots",
  ACCESS_DENIED: "acces_refuse",
  ACCESS_FORBIDDEN: "acces_refuse",
  BLOCKED_4XX: "acces_refuse",
};

const PAR_CODE: Readonly<Record<string, CauseGoogle>> = {
  explore_non_indexe: "explore_non_indexe",
  detecte_non_indexe: "detecte_non_indexe",
  doublon_sans_canonique: "doublon_sans_canonique",
  doublon_canonique_google: "canonique_differente",
  redirection: "redirection",
  introuvable_404: "introuvable_404",
  soft_404: "soft_404",
  robots_txt: "bloquee_robots",
  noindex: "noindex",
  erreur_5xx: "erreur_serveur",
  inconnue_google: "inconnue_google",
  erreur_4xx: "acces_refuse",
  acces_interdit_403: "acces_refuse",
  non_autorisee_401: "acces_refuse",
};

/** Cause Google, ou `null` si la page est indexée / sans motif d'exclusion. */
export function classerCauseGoogle(e: EntreeDiagnostic): CauseGoogle | null {
  const code = e.couverture ? codeMotif(e.couverture) : null;
  if (code === "indexe") return null;
  // Les états techniques de l'inspection sont plus précis que le texte de couverture.
  if (e.robotsTxtState === "DISALLOWED") return "bloquee_robots";
  if (e.indexingState === "BLOCKED_BY_META_TAG" || e.indexingState === "BLOCKED_BY_HTTP_HEADER")
    return "noindex";
  const fetch = e.pageFetchState ? PAR_ETAT_FETCH[e.pageFetchState] : undefined;
  if (fetch) return fetch;
  if (code === null) return null;
  const direct = PAR_CODE[code];
  if (direct) return direct;
  if (code === "canonique_ok") {
    // Canonique Google = canonique déclarée : page alternative normale, rien à diagnostiquer.
    return canoniqueDivergente(e.canoniqueGoogle, e.canoniqueDeclaree)
      ? "canonique_differente"
      : null;
  }
  return "autre";
}

export function constaterCausesInternes(e: EntreeDiagnostic): CauseInterne[] {
  const r: CauseInterne[] = [];
  if (e.orpheline === true) r.push("page_orpheline");
  if (e.dansPlanDuSite === false) r.push("absente_du_plan");
  if (e.motsDuContenu !== undefined && e.motsDuContenu < SEUIL_CONTENU_MINCE)
    r.push("contenu_mince");
  if (e.titreEnDouble === true) r.push("titre_en_double");
  if (e.descriptionEnDouble === true) r.push("description_en_double");
  if (e.titreAbsent === true) r.push("titre_absent");
  if (e.descriptionAbsente === true) r.push("description_absente");
  if (e.titreGabarit === true) r.push("titre_gabarit");
  if (e.anneePerimee === true) r.push("annee_perimee");
  if (e.bourrage === true) r.push("bourrage_mots_cles");
  return r;
}

export function diagnostiquer(e: EntreeDiagnostic): Diagnostic {
  // Sans date de passage on ne peut pas savoir si l'inspection précède la correction : on l'ignore.
  if (e.derniereCorrection) {
    if (!e.dernierPassageRobot || e.dernierPassageRobot.getTime() < e.derniereCorrection.getTime())
      return { etat: "ignore", raison: "inspection_anterieure_a_la_correction" };
  }
  const causeGoogle = classerCauseGoogle(e);
  const causesInternes = constaterCausesInternes(e);
  const toutes: Array<CauseGoogle | CauseInterne> = [
    ...(causeGoogle ? [causeGoogle] : []),
    ...causesInternes,
  ];
  return {
    etat: "ok",
    chemin: e.chemin,
    causeGoogle,
    causesInternes,
    recettes: toutes.map((cause) => ({ cause, ...RECETTES[cause] })),
  };
}
