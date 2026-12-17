/**
 * Lecture du dernier relevé des alertes de valeur (P-mesure-4), écrit par la tâche « alertes ».
 * `undefined` = aucun relevé jamais écrit (fonction éteinte côté worker, `SEO_ALERTES_VALEUR_ENABLED`) :
 * aucun feu. `null` = illisible ou relevé périmé (plus de 3 jours) : le feu dit « indisponible »,
 * jamais vert. L'interrupteur vit sur le worker : le site ne le lit pas, il lit seulement le relevé.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_ALERTES_VALEUR } from "../alertes/tache";

export interface AlerteValeurLue {
  readonly cle: string;
  readonly titre: string;
  readonly quoi: string;
}

/** Au-delà, le relevé ne dit plus rien de l'état actuel. */
export const FRAICHEUR_ALERTES_VALEUR_JOURS = 3;

export async function lireAlertesValeur(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date = new Date(),
): Promise<ReadonlyArray<AlerteValeurLue> | null | undefined> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_ALERTES_VALEUR } });
    if (!ligne) return undefined;
    const v = ligne.value as { mesureLe?: unknown; alertes?: unknown } | null | undefined;
    if (!v || typeof v.mesureLe !== "string" || !Array.isArray(v.alertes)) return null;
    const t = Date.parse(v.mesureLe);
    if (
      !Number.isFinite(t) ||
      maintenant.getTime() - t > FRAICHEUR_ALERTES_VALEUR_JOURS * 86_400_000
    )
      return null;
    return v.alertes.flatMap((a: unknown) => {
      const x = a as Partial<AlerteValeurLue> | null;
      return x &&
        typeof x.cle === "string" &&
        typeof x.titre === "string" &&
        typeof x.quoi === "string"
        ? [{ cle: x.cle, titre: x.titre, quoi: x.quoi }]
        : [];
    });
  } catch {
    return null;
  }
}
