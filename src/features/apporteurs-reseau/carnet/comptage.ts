/**
 * Dans combien de carnets figure une personne ? Lecture seule : des identifiants d'apporteur, jamais une
 * saisie. Sert à la cloche et au geste « Effacer des carnets » (`./console`).
 */

import { prisma } from "@/lib/prisma";
import { apporteursAvecCopieDe } from "@/lib/rgpd-erase";

import { cleNom } from "./retours-crm";

export interface EmpreintesPersonne {
  readonly emailHash?: string | null;
  /** Une personne notée sans e-mail ne se retrouve que par son téléphone. */
  readonly phoneHash?: string | null;
  /** Nom de famille : un numéro peut être un standard partagé, il ne relie jamais deux noms. */
  readonly nom?: string | null;
}

/**
 * Les fiches trouvées par le NUMÉRO : celles du nom donné, et combien portent un autre nom (gardées).
 * Le nom noté se compare ici, il ne sort pas.
 */
export async function fichesDuNumero({ phoneHash, nom }: EmpreintesPersonne): Promise<{
  fiches: { id: string; apporteurId: string }[];
  autresNoms: number;
}> {
  if (!phoneHash) return { fiches: [], autresNoms: 0 };
  const lues = await prisma.apporteurListeInterlocuteur.findMany({
    where: { phoneHash, effaceLe: null },
    select: { id: true, apporteurId: true, nom: true },
  });
  const voulu = cleNom(nom ?? null);
  const fiches = lues.filter((f) => voulu !== "" && cleNom(f.nom) === voulu);
  return {
    fiches: fiches.map(({ id, apporteurId }) => ({ id, apporteurId })),
    autresNoms: lues.length - fiches.length,
  };
}

export async function apporteursDontLeCarnetContient({
  emailHash,
  phoneHash,
  nom,
}: EmpreintesPersonne): Promise<string[]> {
  const parAdresse = emailHash
    ? await prisma.apporteurListeInterlocuteur.findMany({
        where: { emailHash, effaceLe: null },
        select: { apporteurId: true },
      })
    : [];
  const fiches = [
    ...parAdresse,
    ...(await fichesDuNumero({ phoneHash: phoneHash ?? null, nom: nom ?? null })).fiches,
  ];
  // L'adresse a pu changer sur la fiche après l'envoi : la copie transmise porte encore l'ancienne.
  const copies = emailHash ? await apporteursAvecCopieDe(emailHash) : [];
  return [...new Set([...fiches.map((f) => f.apporteurId), ...copies])];
}
