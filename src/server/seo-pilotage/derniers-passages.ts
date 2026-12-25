/**
 * Dernier passage de chaque tâche, gardé HORS de l'historique de la file (défaut 537).
 *
 * La file `seo-pilotage` ne garde que 50 réussites, soit quelques heures (neuf passages par heure au
 * moins), mais garde ses échecs 7 jours : un échec ancien réapparaissait à l'écran alors que la tâche
 * avait réussi depuis. Un champ par tâche dans un hash Redis, réécrit à chaque passage : ni migration,
 * ni croissance. Rien d'autre qu'une date, une issue, un motif fixe et un nombre.
 */
import type { TravailFile } from "./ecran/aujourdhui-lecture";

export const CLE_DERNIERS_PASSAGES = "seo:derniers-passages";

export async function noterDernierPassage(
  redis: { hset(cle: string, champ: string, valeur: string): Promise<unknown> },
  tache: string,
  retour: { readonly issue: "fait" | "saute" },
  maintenant: Date = new Date(),
): Promise<void> {
  try {
    const { issue, motif, interrompuApres } = retour as {
      issue: string;
      motif?: string;
      interrompuApres?: number;
    };
    await redis.hset(
      CLE_DERNIERS_PASSAGES,
      tache,
      JSON.stringify({ fini: maintenant.getTime(), issue, motif, interrompuApres }),
    );
  } catch {
    /* un relevé d'écran ne fait jamais échouer une tâche */
  }
}

/** Sous la forme d'un travail terminé de la file, pour passer par la même lecture. Illisible = ignoré. */
export function travauxDepuisPassages(
  hash: Readonly<Record<string, string>> | null | undefined,
): TravailFile[] {
  return Object.entries(hash ?? {}).flatMap(([name, brut]) => {
    try {
      const { fini, ...returnvalue } = JSON.parse(brut) as { fini?: unknown };
      return typeof fini === "number" && Number.isFinite(fini)
        ? [{ name, finishedOn: fini, returnvalue }]
        : [];
    } catch {
      return [];
    }
  });
}
