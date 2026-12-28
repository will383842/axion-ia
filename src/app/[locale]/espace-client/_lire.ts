/** Espace client (ADR 0086, lot L7), commun aux quatre pages : distinguer une PANNE d'une réponse. Jamais autour de `redirect` ni de `notFound`. */
import { CHEMIN_DEMANDER } from "@/server/espace-client/routes";

/** Session fermée ou accès retiré : la même suite, « demander un lien ». */
export const CHEMIN_SESSION_FERMEE = `${CHEMIN_DEMANDER}?etat=session`;

export type Lu<T> = { readonly panne: false; readonly valeur: T } | { readonly panne: true };

export const EN_PANNE = { panne: true } as const;

export async function lireOuPanne<T>(page: string, lecture: () => Promise<T>): Promise<Lu<T>> {
  try {
    return { panne: false, valeur: await lecture() };
  } catch (e) {
    // Le type d'erreur seulement : un message de base peut citer une donnée du client.
    console.error(
      `[espace-client] ${page} : lecture en panne (${e instanceof Error ? e.name : "?"})`,
    );
    return EN_PANNE;
  }
}
