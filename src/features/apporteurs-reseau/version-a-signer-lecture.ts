/**
 * Lecture SERVEUR de la version à faire signer (`version-a-signer.ts`). Interrupteur éteint : aucune lecture de
 * plus, la version en service est rendue telle quelle (strictement comme avant).
 */
import "server-only";

import { prisma } from "@/lib/prisma";

import { contrat2_11Actif } from "./interrupteur-contrat-2-11";
import { contrat2_12Actif } from "./interrupteur-contrat-2-12";
import { contrat2_13Actif } from "./interrupteur-contrat-2-13";
import { choisirVersionASigner, type VersionASigner } from "./version-a-signer";

export async function lireVersionASigner(apporteurId: string): Promise<VersionASigner> {
  if (!contrat2_11Actif())
    return choisirVersionASigner({ allume: false, signatureAnterieure: null });
  const lu = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signatureApporteur: true },
  });
  return choisirVersionASigner({
    allume: true,
    allume2_12: contrat2_12Actif(),
    allume2_13: contrat2_13Actif(),
    signatureAnterieure: lu?.signatureApporteur ?? null,
  });
}
