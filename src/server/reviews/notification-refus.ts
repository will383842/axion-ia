// Lecture de l'interrupteur « informer l'auteur d'un avis refusé » (écran Réglages).
// Toute lecture absente, non booléenne ou en erreur = ÉTEINT (même règle que l'envoi).

import { prisma } from "@/lib/prisma";
import { CLE_INTERRUPTEUR_REFUS } from "./envoi-avis";

export async function lireNotificationRefus(): Promise<boolean> {
  try {
    const l = await prisma.siteSetting.findUnique({
      where: { key: CLE_INTERRUPTEUR_REFUS },
      select: { value: true },
    });
    return l?.value === true;
  } catch {
    return false;
  }
}
