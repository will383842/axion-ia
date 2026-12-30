/**
 * Le contrat EN VIGUEUR d'un apporteur (version signée, ou mise en vigueur par un avenant accepté)
 * est-il l'un de ceux de `versions` ? Lecture en échec ou signature illisible : non.
 */
import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { versionEnVigueur } from "./avenant/cible";
import { lireAvenantEnregistre } from "./avenant/depot";
import { erreurNeutre } from "./nom-erreur-neutre";
import { versionContratSignee } from "./regles";

export async function contratEnVigueurParmi(
  apporteurId: string,
  versions: readonly string[],
  action: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    });
    if (!a) return false;
    const version = versionEnVigueur(
      versionContratSignee(a.signatureApporteur),
      await lireAvenantEnregistre(apporteurId),
      maintenant,
    );
    return version !== null && versions.includes(version);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), { tags: { action } });
    return false;
  }
}
