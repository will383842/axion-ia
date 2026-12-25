/**
 * Texte alternatif des images (lot 10D) : appel du modèle pour le rôle « alt ».
 *
 * Branché APRÈS le choix de l'image : la description du fournisseur (souvent en anglais) est
 * reformulée en un alt court et descriptif en français, sans mot-clé forcé. Éteint par défaut :
 * il faut l'interrupteur général de la chaîne ET `CONTENT_CHAINE_ROLE_ALT`, exactement « true ».
 *
 * F122 (19/12/2026) : quand l'alt du fournisseur (Unsplash) est EN ANGLAIS, le rôle tourne PAR
 * DÉFAUT, sans interrupteur à poser : un alt français qui décrit l'image (125 caractères au plus,
 * rien d'inventé : le modèle ne reçoit que la description et ne voit pas l'image), un appel par
 * image, coût tracé par le grand livre des coûts et plafonné à 0,02 $. Seul un « false », « 0 »,
 * « off » ou « non » explicite sur `CONTENT_CHAINE_ROLE_ALT` le coupe. Aucun nouveau fournisseur.
 *
 * JAMAIS BLOQUANT : interrupteur éteint, appel impossible (URL stub de build comprise), erreur,
 * sortie refusée ou plafond de 0,02 $ par image dépassé ⇒ l'alt actuel est rendu, tel quel.
 * Chaque image a son propre compteur : le plafond du rôle vaut pour UNE image.
 */

import { altEstAnglais } from "@/lib/image-alt-fr";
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

/** Coupure explicite du rôle (l'activation par défaut sur alt anglais ne la contourne jamais). */
function altCoupe(env: Readonly<Record<string, string | undefined>>): boolean {
  const v = (env[INTERRUPTEUR_ALT_IMAGE] ?? "").trim().toLowerCase();
  return ["false", "0", "off", "non"].includes(v);
}

export async function altImageDescriptif(
  e: EntreeAltImage,
  deps: DependancesAltImage = {},
): Promise<string> {
  try {
    const env = deps.env ?? process.env;
    if (!roleAllume("alt", env) && !(altEstAnglais(e.altActuel) && !altCoupe(env))) {
      return e.altActuel;
    }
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
