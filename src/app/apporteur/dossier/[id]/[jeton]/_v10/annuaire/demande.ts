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
}

export function ecrireRecherche(r: Recherche): string {
  return JSON.stringify([r.departement, r.texte, r.page]);
}

/** `null` : cookie absent ou abîmé. Le contenu est de toute façon revérifié avant l'appel. */
export function lireRecherche(brut: string | undefined): Recherche | null {
  if (!brut) return null;
  try {
    const v: unknown = JSON.parse(brut);
    if (!Array.isArray(v)) return null;
    const [departement, texte, page] = v as unknown[];
    if (typeof departement !== "string" || typeof texte !== "string") return null;
    if (typeof page !== "number" || !Number.isInteger(page) || page < 1) return null;
    return { departement, texte, page };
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
