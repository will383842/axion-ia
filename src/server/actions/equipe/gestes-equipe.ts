"use server";

/**
 * Trois gestes de l'équipe sur une demande, pour `useActionState` : reprendre, ajouter le SIRET, ne plus relancer.
 * La logique est dans `src/server/equipe/demandes/gestes-equipe.ts` (ordre : session et rôle, interrupteur,
 * validation, transaction, trace, rafraîchissement). L'interrupteur `equipe.console_appels` est relu à chaque geste.
 */
import { revalidatePath } from "next/cache";

import { adminPath } from "@/lib/admin-path";
import { auth } from "@/auth";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  completerSiret,
  depsGestesParDefaut,
  exclureDesRelances,
  reprendreDemandeAppel,
  type DepsGestes,
  type ResultatGeste,
} from "@/server/equipe/demandes/gestes-equipe";

export type EtatGeste = ResultatGeste | null;

const chemin = (s: string): string => adminPath("fr", s);

function deps(): DepsGestes {
  return depsGestesParDefaut({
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

const texte = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v : "";
};

export async function reprendreDemande(_etat: EtatGeste, fd: FormData): Promise<EtatGeste> {
  return reprendreDemandeAppel({ demandeId: texte(fd, "demandeId") }, deps(), chemin);
}

export async function ajouterSiret(_etat: EtatGeste, fd: FormData): Promise<EtatGeste> {
  return completerSiret(
    { demandeId: texte(fd, "demandeId"), siret: texte(fd, "siret") },
    deps(),
    chemin,
  );
}

export async function neplusRelancer(_etat: EtatGeste, fd: FormData): Promise<EtatGeste> {
  return exclureDesRelances({ demandeId: texte(fd, "demandeId") }, deps(), chemin);
}
