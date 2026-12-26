/**
 * Console V10, liste des apporteurs : les vues enregistrées.
 *
 * Elles sont gardées dans un cookie du navigateur de la personne (aucune table). Une vue retient le
 * tri, les filtres et les colonnes ; JAMAIS la recherche, qui peut porter un nom.
 */

import {
  lireCriteres,
  parametresDe,
  type VueEnregistree,
} from "@/components/admin/apporteurs/v10/criteres-liste";

export const COOKIE_VUES = "apporteurs_vues";
export const VUES_MAX = 8;
export const NOM_DE_VUE_MAX = 40;

/** Un code postal (ou son début) ou un nom de commune : jamais une rue ni un texte libre. */
const VILLE_GARDEE = /^(\d{2,5}|\p{L}[\p{L}' ’-]*)$/u;

/** Ne garde que les paramètres connus, retire la recherche et toute autre saisie dans « ville ». */
export function requeteDeVue(brute: string, identiteSeulement = false): string {
  const criteres = lireCriteres(Object.fromEntries(new URLSearchParams(brute)), {
    identiteSeulement,
  });
  const ville = VILLE_GARDEE.test(criteres.ville) ? criteres.ville : "";
  return new URLSearchParams(parametresDe({ ...criteres, q: "", ville })).toString();
}

export function lireVues(valeur: string | undefined): VueEnregistree[] {
  if (!valeur) return [];
  try {
    const lu: unknown = JSON.parse(valeur);
    if (!Array.isArray(lu)) return [];
    return lu
      .flatMap((v: unknown) => {
        const x = v as { nom?: unknown; requete?: unknown } | null;
        return typeof x?.nom === "string" && typeof x.requete === "string" && x.nom.trim()
          ? [{ nom: x.nom.slice(0, NOM_DE_VUE_MAX), requete: requeteDeVue(x.requete) }]
          : [];
      })
      .slice(0, VUES_MAX);
  } catch {
    return [];
  }
}
