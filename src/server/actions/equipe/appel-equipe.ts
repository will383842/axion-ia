"use server";

/**
 * L'équipe note un appel au client. Trois gestes, tous pour `useActionState` : enregistrer, corriger, réessayer
 * l'opposition. La logique est dans `src/server/equipe/demandes/appel-equipe.ts` (ordre : session et rôle,
 * interrupteur, validation, transaction, trace, rafraîchissement). Branché sur la fiche de la demande, derrière l'interrupteur `equipe.console_appels`.
 */
import { revalidatePath } from "next/cache";

import { adminPath } from "@/lib/admin-path";
import { auth } from "@/auth";
import {
  corrigerLigne,
  depsParDefaut,
  enregistrerAppel,
  reessayerOpposition,
  type Deps,
  type Resultat,
} from "@/server/equipe/demandes/appel-equipe";

export type EtatAppel = Resultat | null;

const chemin = (s: string): string => adminPath("fr", s);

function deps(): Deps {
  return depsParDefaut({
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

function lireFormulaire(fd: FormData) {
  return {
    demandeId: texte(fd, "demandeId") ?? "",
    cleEnvoi: texte(fd, "cleEnvoi") ?? "",
    derniereLigneId: texte(fd, "derniereLigneId"),
    resultat: texte(fd, "resultat") ?? "",
    moyen: texte(fd, "moyen") ?? "",
    souhait: texte(fd, "souhait"),
    motifRien: texte(fd, "motifRien"),
    rappelLe: texte(fd, "rappelLe"),
    resume: texte(fd, "resume"),
    confirmeOpposition: fd.get("confirmeOpposition") === "on",
  };
}

export async function enregistrerAppelEquipe(_etat: EtatAppel, fd: FormData): Promise<EtatAppel> {
  return enregistrerAppel(lireFormulaire(fd), deps(), chemin);
}

export async function corrigerAppel(_etat: EtatAppel, fd: FormData): Promise<EtatAppel> {
  return corrigerLigne(texte(fd, "ligneId"), lireFormulaire(fd), deps(), chemin);
}

export async function reessayerOppositionAppel(_etat: EtatAppel, fd: FormData): Promise<EtatAppel> {
  return reessayerOpposition(texte(fd, "demandeId"), deps(), chemin);
}
