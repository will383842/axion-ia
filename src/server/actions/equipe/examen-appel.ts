"use server";

/**
 * Le super administrateur ouvre ou clôt l'examen d'un appel déclaré. Deux gestes pour `useActionState`. La logique est
 * dans `src/server/equipe/demandes/examen-appel.ts` (ordre : session et rôle, interrupteur, validation, transaction,
 * trace, rafraîchissement). Non branché à une page ; l'interrupteur `equipe.console_appels` est relu à chaque geste, éteint par défaut.
 */
import { revalidatePath } from "next/cache";

import { adminPath } from "@/lib/admin-path";
import { auth } from "@/auth";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  cloreExamen,
  depsExamenParDefaut,
  ouvrirExamen,
  type DepsExamen,
  type ResultatExamen,
} from "@/server/equipe/demandes/examen-appel";

export type EtatExamen = ResultatExamen | null;

const chemin = (s: string): string => adminPath("fr", s);

function deps(): DepsExamen {
  return depsExamenParDefaut({
    interrupteur: () => interrupteurEquipeActif(CLES_EQUIPE.consoleAppels),
    session: async () => {
      const session = await auth();
      const id = session?.user?.id;
      if (!id) return null;
      return { userId: id, role: (session.user as { role?: string }).role ?? "" };
    },
    revalider: (chemins) => {
      for (const c of chemins) revalidatePath(c);
    },
  });
}

const texte = (fd: FormData, nom: string): string | null => {
  const v = fd.get(nom);
  return typeof v === "string" && v.trim() !== "" ? v : null;
};

const lire = (fd: FormData) => ({
  demandeId: texte(fd, "demandeId") ?? "",
  ligneId: texte(fd, "ligneId") ?? "",
  derniereLigneId: texte(fd, "derniereLigneId"),
  motif: texte(fd, "motif"),
});

export async function ouvrirExamenAppel(_etat: EtatExamen, fd: FormData): Promise<EtatExamen> {
  return ouvrirExamen(lire(fd), deps(), chemin);
}

export async function cloreExamenAppel(_etat: EtatExamen, fd: FormData): Promise<EtatExamen> {
  return cloreExamen(
    { ...lire(fd), decision: texte(fd, "decision") ?? "", faits: texte(fd, "faits") },
    deps(),
    chemin,
  );
}
