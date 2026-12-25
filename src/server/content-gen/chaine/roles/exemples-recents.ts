/**
 * Exemples récents d'un secteur (LOT 7, futurs articles seulement).
 *
 * Module PUR : de la donnée et du texte. La lecture des derniers articles du secteur est faite
 * par `branchement/ports-io.ts` (jamais ici). Les blocs ne sont ajoutés au message utilisateur
 * QUE si des exemples sont fournis : sans eux, le prompt reste identique octet pour octet.
 */

import { encadrerDonnees } from "./commun";

export interface ExemplesRecents {
  /** Titres des derniers articles du secteur (au plus `MAX_TITRES`). */
  readonly titresRecents: ReadonlyArray<string>;
  /** Tâches de la fiche du secteur (« tâche : avant → après »). */
  readonly tachesSecteur: ReadonlyArray<string>;
  /** Libellés des tâches déjà traitées par ces articles récents. */
  readonly tachesDejaUtilisees: ReadonlyArray<string>;
}

export const MAX_TITRES_EXEMPLES = 10;
const MAX_CARACTERES_LIGNE = 300;
export const MAX_TACHES_SECTEUR = 12;
const MAX_CARACTERES_TITRE = 120;

export const CONSIGNE_EXEMPLES_RECENTS =
  "Le sujet et la tâche principale sont fixés par le titre. Pour les exemples et scènes qui l'illustrent, n'en reprenez aucun déjà utilisé dans les articles récents du secteur ; prenez de préférence une tâche de la fiche qui n'a pas encore servi.";

const ligne = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, MAX_CARACTERES_LIGNE);

/** Blocs à ajouter au message utilisateur ; vide si aucun exemple (comportement inchangé). */
export function blocsExemplesRecents(e: ExemplesRecents | undefined): string[] {
  if (e === undefined) return [];
  const titres = e.titresRecents
    .map((t) => ligne(t).slice(0, MAX_CARACTERES_TITRE))
    .filter(Boolean)
    .slice(0, MAX_TITRES_EXEMPLES);
  const taches = e.tachesSecteur.map(ligne).filter(Boolean).slice(0, MAX_TACHES_SECTEUR);
  const utilisees = e.tachesDejaUtilisees.map(ligne).filter(Boolean);
  if (titres.length === 0 && taches.length === 0 && utilisees.length === 0) return [];
  const blocs: string[] = [];
  if (titres.length > 0) blocs.push(encadrerDonnees("secteur-articles-recents", titres.join("\n")));
  if (taches.length > 0) blocs.push(encadrerDonnees("secteur-taches", taches.join("\n")));
  if (utilisees.length > 0) {
    blocs.push(encadrerDonnees("secteur-taches-deja-utilisees", utilisees.join("\n")));
  }
  blocs.push(CONSIGNE_EXEMPLES_RECENTS);
  return blocs;
}
