/**
 * Un e-mail écrit à la main peut viser une prestation (un `Projet`) du client. Une seule règle,
 * relue en base à l'ouverture, à l'aperçu, à l'envoi, au rejeu et au départ (worker) : la prestation
 * existe et c'est celle du client du destinataire. N'importe que la base : le worker l'importe.
 */

import { prisma } from "@/lib/prisma";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `true` = refus. Sans prestation : rien à vérifier. Une lecture impossible LÈVE : rien ne part. */
export async function prestationRefusee(
  projetId: string | null | undefined,
  clientId: string | null | undefined,
): Promise<boolean> {
  if (projetId === null || projetId === undefined) return false;
  if (!clientId || !UUID.test(projetId)) return true;
  const projet = await prisma.projet.findFirst({
    where: { id: projetId, clientId },
    select: { id: true },
  });
  return projet === null;
}
