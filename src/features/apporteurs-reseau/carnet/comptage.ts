/**
 * Dans combien de carnets figure une personne ? Lecture seule : des identifiants d'apporteur, jamais une
 * saisie. Sert à la cloche et au geste « Effacer des carnets » (`./console`).
 */

import { prisma } from "@/lib/prisma";
import { apporteursAvecCopieDe } from "@/lib/rgpd-erase";

export interface EmpreintesPersonne {
  readonly emailHash?: string | null;
  /** Une personne notée sans e-mail ne se retrouve que par son téléphone. */
  readonly phoneHash?: string | null;
}

export async function apporteursDontLeCarnetContient({
  emailHash,
  phoneHash,
}: EmpreintesPersonne): Promise<string[]> {
  const OU = [...(emailHash ? [{ emailHash }] : []), ...(phoneHash ? [{ phoneHash }] : [])];
  if (OU.length === 0) return [];
  const fiches = await prisma.apporteurListeInterlocuteur.findMany({
    where: { OR: OU, effaceLe: null },
    select: { apporteurId: true },
  });
  // L'adresse a pu changer sur la fiche après l'envoi : la copie transmise porte encore l'ancienne.
  const copies = emailHash ? await apporteursAvecCopieDe(emailHash) : [];
  return [...new Set([...fiches.map((f) => f.apporteurId), ...copies])];
}
