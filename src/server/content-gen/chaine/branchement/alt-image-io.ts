/**
 * Texte alternatif des images (lot 10D) : appel du modèle pour le rôle « alt ».
 *
 * Branché APRÈS le choix de l'image : la description du fournisseur (souvent en anglais) est
 * reformulée en un alt court et descriptif en français, sans mot-clé forcé. Éteint par défaut :
 * il faut l'interrupteur général de la chaîne ET `CONTENT_CHAINE_ROLE_ALT`, exactement « true ».
 *
 * JAMAIS BLOQUANT : interrupteur éteint, appel impossible (URL stub de build comprise), erreur,
 * sortie refusée ou plafond de 0,02 $ par image dépassé ⇒ l'alt actuel est rendu, tel quel.
 * Chaque image a son propre compteur : le plafond du rôle vaut pour UNE image.
 */

import { CompteurCout, type AppelModele } from "../roles/commun";
import { roleAllume } from "../roles/interrupteur";
import { reformulerAlt } from "../roles/texte-alternatif";

/** Interrupteur du rôle (s'ajoute à l'interrupteur général de la chaîne). */
export const INTERRUPTEUR_ALT_IMAGE = "CONTENT_CHAINE_ROLE_ALT";

export interface EntreeAltImage {
  /** Alt actuel (celui du fournisseur) : sert de description ET de repli. */
  readonly altActuel: string;
  readonly titre?: string;
  readonly jobId: string;
  readonly contentType: string;
}

export interface DependancesAltImage {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly creerAppel?: (jobId: string, contentType: string) => AppelModele;
}

export async function altImageDescriptif(
  e: EntreeAltImage,
  deps: DependancesAltImage = {},
): Promise<string> {
  try {
    if (!roleAllume("alt", deps.env ?? process.env)) return e.altActuel;
    // Chargé à la demande : un appelant qui n'allume pas le rôle ne tire pas le grand livre des coûts.
    const creer = deps.creerAppel ?? (await import("./appel-modele-io")).creerAppelModeleChaine;
    const appel = creer(e.jobId, e.contentType);
    const r = await reformulerAlt(
      { description: e.altActuel, ...(e.titre ? { titre: e.titre } : {}) },
      appel,
      new CompteurCout(),
    );
    return r.alt ?? e.altActuel;
  } catch {
    return e.altActuel;
  }
}
