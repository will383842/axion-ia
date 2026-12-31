/**
 * Content Generator : la ville saisie à la main, ramenée à son identifiant.
 *
 * « Saint-Étienne », « L'Haÿ-les-Roses » ou « Lyon 3e » sont de vrais noms : on les convertit, on ne
 * les refuse pas. Un identifiant déjà écrit (`saint-etienne`) ressort inchangé.
 *
 * Fichier SANS "use server" (il exporte des constantes).
 */
import { z } from "zod";

import { slugify } from "@/lib/slug";

const LONGUEUR_MAX = 120;

export const REFUS_VILLE = "Ville : écrivez son nom (ex. Saint-Étienne).";

/** `undefined` quand rien de lisible ne reste. */
export function identifiantVille(saisie: string): string | undefined {
  if (saisie.length > LONGUEUR_MAX) return undefined;
  const lisible = saisie.replace(/œ/gi, "oe").replace(/æ/gi, "ae");
  return slugify(lisible, { maxLen: LONGUEUR_MAX }) || undefined;
}

export const VilleSaisieSchema = z.string().transform((saisie, ctx) => {
  const identifiant = identifiantVille(saisie);
  if (identifiant === undefined) {
    ctx.addIssue({ code: "custom", message: REFUS_VILLE });
    return z.NEVER;
  }
  return identifiant;
});
