/**
 * Pour qui le carnet s'ouvre : interrupteur allumé ET contrat EN VIGUEUR qui le prévoit (article 7.9,
 * version 2.13, signée ou mise en vigueur par l'avenant n° 4). Sans cet article, rien ne couvre
 * l'hébergement des contacts. Lecture en échec ou signature illisible : fermé.
 */
import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { versionEnVigueur } from "../avenant/cible";
import { lireAvenantEnregistre } from "../avenant/depot";
import { carnetActif } from "../interrupteur-carnet";
import { erreurNeutre } from "../nom-erreur-neutre";
import { versionContratSignee } from "../regles";

/** Liste EXPLICITE : une version suivante s'ajoute ici. */
const VERSIONS_AVEC_CARNET: readonly string[] = ["2.13"];

export async function carnetOuvertPour(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  if (!carnetActif()) return false;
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
    return version !== null && VERSIONS_AVEC_CARNET.includes(version);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteur-carnet-ouverture" },
    });
    return false;
  }
}
