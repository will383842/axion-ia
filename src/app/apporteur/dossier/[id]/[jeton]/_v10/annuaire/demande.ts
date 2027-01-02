/**
 * La recherche en cours et la fiche ouverte, gardées dans deux cookies courts lisibles du seul
 * serveur : ni le texte saisi ni un SIRET ne passent jamais par une adresse de page. Module PUR.
 */

export const COOKIE_RECHERCHE = "annuaire_recherche";
export const COOKIE_FICHE = "annuaire_fiche";
export const COOKIE_ANNUAIRE_SECONDES = 600;

export interface Recherche {
  departement: string;
  texte: string;
  page: number;
  /** Filtres allumés seulement : la famille de métiers et la taille choisies. */
  metier?: string;
  taille?: string;
  /** Filtres allumés seulement : ce qui est écrit dans « Où ? » ; il remplace alors `departement`. */
  ou?: string;
}

export function ecrireRecherche(r: Recherche): string {
  const base = [r.departement, r.texte, r.page];
  const filtres = [r.metier ?? "", r.taille ?? "", r.ou ?? null];
  return JSON.stringify(r.metier || r.taille || r.ou !== undefined ? [...base, ...filtres] : base);
}

/** `null` : cookie absent ou abîmé. Le contenu est de toute façon revérifié avant l'appel. */
export function lireRecherche(brut: string | undefined): Recherche | null {
  if (!brut) return null;
  try {
    const v: unknown = JSON.parse(brut);
    if (!Array.isArray(v)) return null;
    const [departement, texte, page, metier, taille, ou] = v as unknown[];
    if (typeof departement !== "string" || typeof texte !== "string") return null;
    if (typeof page !== "number" || !Number.isInteger(page) || page < 1) return null;
    return {
      departement,
      texte,
      page,
      ...(typeof metier === "string" && metier && { metier }),
      ...(typeof taille === "string" && taille && { taille }),
      ...(typeof ou === "string" && { ou }),
    };
  } catch {
    return null;
  }
}

/** Une ancre par page de résultats : la même adresse laisserait l'écran en bas de la nouvelle page. */
export const ancreResultats = (page: number) => (page > 1 ? `resultats-${page}` : "resultats");

export const cheminTrouver = (id: string, jeton: string) =>
  `/apporteur/dossier/${id}/${jeton}/entreprises/trouver`;

export const cheminEchanges = (id: string, jeton: string) =>
  `/apporteur/dossier/${id}/${jeton}/entreprises/echanges`;
