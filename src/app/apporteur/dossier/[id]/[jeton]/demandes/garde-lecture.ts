/**
 * Lecture du régime « garde » pour l'espace de l'apporteur (lot L6). Tout passe par l'interrupteur
 * `equipe.garde_demandes` (éteint : aucune lecture, `garde` reste absent, l'ancienne vue s'affiche telle quelle)
 * et par `lireGarde` du dépôt. Colonne ou table absente : on ne garde rien, jamais d'exception.
 */
import { prisma } from "@/lib/prisma";
import { lireGarde, REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import type { GardeEspace } from "./garde-vue";
import type { DemandeEspace } from "./types";

export async function gardeAllumee(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes);
  } catch {
    return false;
  }
}

export async function absencesAllumees(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.indisponibilites);
  } catch {
    return false;
  }
}

/** Ajoute `garde` aux demandes du régime. Interrupteur éteint ou erreur : la liste revient inchangée. */
export async function avecGardes(demandes: DemandeEspace[]): Promise<DemandeEspace[]> {
  if (demandes.length === 0 || !(await gardeAllumee())) return demandes;
  try {
    const vues = await Promise.all(demandes.map((d) => lireGarde(d.id)));
    const reprises = vues.flatMap((v) =>
      v && v.regime === REGIME_GARDE && v.repriseAt ? [v.id] : [],
    );
    const blocages = reprises.length
      ? await prisma.apporteurBlocageDeclaration.findMany({
          where: { demandeId: { in: reprises }, leveAt: null },
          select: { demandeId: true, finAt: true },
        })
      : [];
    const finParDemande = new Map(blocages.map((b) => [b.demandeId, b.finAt]));
    return demandes.map((d, i) => {
      const v = vues[i];
      if (!v || v.regime !== REGIME_GARDE) return d;
      const { etat: _etat, ...ligne } = v;
      const garde: GardeEspace = { ...ligne, declarableLe: finParDemande.get(d.id) ?? null };
      return { ...d, garde };
    });
  } catch {
    return demandes;
  }
}

export interface AbsenceAVenir {
  id: string;
  debutJour: string;
  finJour: string;
}

const jourIso = (d: Date) => d.toISOString().slice(0, 10);

/** Absences non annulées dont la fin n'est pas passée (jour de Paris). Table absente : liste vide. */
export async function lireAbsencesAVenir(
  apporteurId: string,
  maintenant: Date,
): Promise<AbsenceAVenir[]> {
  const aujourdhui = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
    maintenant,
  );
  try {
    const l = await prisma.apporteurIndisponibilite.findMany({
      where: {
        apporteurId,
        annuleeAt: null,
        finJour: { gte: new Date(`${aujourdhui}T00:00:00.000Z`) },
      },
      orderBy: { debutJour: "asc" },
      take: 50,
      select: { id: true, debutJour: true, finJour: true },
    });
    return l.map((x) => ({
      id: x.id,
      debutJour: jourIso(x.debutJour),
      finJour: jourIso(x.finJour),
    }));
  } catch {
    return [];
  }
}
