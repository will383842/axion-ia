/**
 * Dans combien de carnets figure une personne ? Lecture seule. Sert à la cloche (un nombre) et au geste
 * « Effacer des carnets » (`./console`), qui montre les fiches d'un numéro pour que l'administrateur coche.
 */

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { apporteursAvecCopieDe, copiesAuNumero } from "@/lib/rgpd-erase";

import { peutEtreLaMeme } from "./meme-personne";

export interface EmpreintesPersonne {
  readonly emailHash?: string | null;
  /** Une personne notée sans e-mail ne se retrouve que par son téléphone. */
  readonly phoneHash?: string | null;
  /** Le nom cherché : un numéro peut être un standard partagé, il ne relie jamais deux noms. */
  readonly nom?: string | null;
}

/** Ce que l'administrateur voit d'une fiche pour décider : ni coordonnée, ni apporteur. */
export interface FicheTrouvee {
  readonly id: string;
  readonly apporteurId: string;
  readonly prenom: string | null;
  readonly nom: string;
  readonly entreprise: string;
  /** Seule sa copie déjà transmise porte ce numéro : la cocher vide la copie, jamais la fiche. */
  readonly copieSeule?: true;
}

function lisible(v: string | null): string | null {
  try {
    return decryptPii(v);
  } catch {
    return "(illisible)";
  }
}

/**
 * Les fiches trouvées par le NUMÉRO dont le nom répond à celui cherché (nom d'un bloc compris), et
 * combien portent un autre nom (gardées). Une fiche trouvée n'est PAS la preuve que c'est la personne :
 * un collègue peut porter le même nom. Seules les fiches cochées sont effacées.
 */
export async function fichesDuNumero({ phoneHash, nom }: EmpreintesPersonne): Promise<{
  fiches: FicheTrouvee[];
  autresNoms: number;
}> {
  if (!phoneHash) return { fiches: [], autresNoms: 0 };
  const lues = await prisma.apporteurListeInterlocuteur.findMany({
    where: { phoneHash, effaceLe: null },
    orderBy: { creeLe: "asc" },
    select: { id: true, apporteurId: true, listeId: true, prenom: true, nom: true },
  });
  const voulu = { prenom: null, nom: nom?.trim() || null };
  const proches = voulu.nom ? lues.filter((f) => peutEtreLaMeme(voulu, f)) : [];
  // La fiche a pu changer de numéro depuis l'envoi : sa copie porte encore l'ancien.
  const copies = voulu.nom ? await copiesAuNumero({ phoneHash, nom: voulu.nom }) : [];
  const idsAilleurs = copies.flatMap((c) =>
    c.interlocuteurId && !proches.some((f) => f.id === c.interlocuteurId)
      ? [c.interlocuteurId]
      : [],
  );
  const ailleurs = idsAilleurs.length
    ? await prisma.apporteurListeInterlocuteur.findMany({
        where: { id: { in: idsAilleurs }, effaceLe: null },
        orderBy: { creeLe: "asc" },
        select: { id: true, apporteurId: true, listeId: true, prenom: true, nom: true },
      })
    : [];
  const entreprises = await prisma.apporteurListe.findMany({
    where: { id: { in: [...proches, ...ailleurs].map((f) => f.listeId) } },
    select: { id: true, denomination: true },
  });
  const montree = (f: (typeof lues)[number]): FicheTrouvee => ({
    id: f.id,
    apporteurId: f.apporteurId,
    prenom: lisible(f.prenom),
    nom: lisible(f.nom) ?? "",
    entreprise: entreprises.find((e) => e.id === f.listeId)?.denomination ?? "",
  });
  return {
    fiches: [
      ...proches.map(montree),
      ...ailleurs.map((f) => ({ ...montree(f), copieSeule: true as const })),
    ],
    autresNoms: lues.length - proches.length,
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
