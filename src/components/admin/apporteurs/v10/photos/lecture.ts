import "server-only";
// Lecture de l'écran « Photos récentes » (DS-25) : métadonnées seulement (jamais le jeton, le chemin ni les octets).
import { prisma } from "@/lib/prisma";

export const FILTRES = ["recentes", "retirees", "refusees", "toutes"] as const;
export type Filtre = (typeof FILTRES)[number];

export function lireFiltre(v: unknown): Filtre {
  return typeof v === "string" && (FILTRES as readonly string[]).includes(v)
    ? (v as Filtre)
    : "recentes";
}

const ETATS: Record<Filtre, string[] | null> = {
  recentes: ["publiee", "precedente"],
  retirees: ["retiree"],
  refusees: ["refusee", "non_publiee"],
  toutes: null,
};

export interface LignePhotoConsole {
  id: string;
  etat: string;
  apporteurId: string | null;
  memberId: string;
  prenom: string | null;
  origine: string;
  creeAt: Date;
  retireeAt: Date | null;
  retraitOrigine: string | null;
  retraitMotif: string | null;
  refusMotif: string | null;
}

export async function listerPhotos(filtre: Filtre, limite = 60): Promise<LignePhotoConsole[]> {
  const etats = ETATS[filtre];
  const lignes = await prisma.teamMemberPhoto.findMany({
    // Apporteurs seulement : si le circuit sert un jour les collaborateurs, leurs photos n'entrent pas ici.
    where: { apporteurId: { not: null }, ...(etats ? { etat: { in: etats } } : {}) },
    orderBy: { creeAt: "desc" },
    take: limite,
    select: {
      id: true,
      etat: true,
      apporteurId: true,
      memberId: true,
      origine: true,
      creeAt: true,
      retireeAt: true,
      retraitOrigine: true,
      retraitMotif: true,
      refusMotif: true,
    },
  });
  const ids = [...new Set(lignes.map((l) => l.memberId))];
  const membres = ids.length
    ? await prisma.teamMember.findMany({
        where: { id: { in: ids } },
        select: { id: true, firstName: true },
      })
    : [];
  const prenoms = new Map(membres.map((m) => [m.id, m.firstName]));
  return lignes.map((l) => ({ ...l, prenom: prenoms.get(l.memberId) ?? null }));
}
