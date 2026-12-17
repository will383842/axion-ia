/**
 * Console apporteurs : lecture de l'état des interrupteurs (IMP-42). N'écrit jamais.
 * Clé absente, valeur illisible, base indisponible ou build = ÉTEINT (règle de `interrupteurs.ts`).
 */
import {
  CLES_EQUIPE,
  LIBELLES_INTERRUPTEURS,
  lireInterrupteursEquipe,
  viderCacheInterrupteursEquipe,
  type CleEquipe,
} from "@/server/equipe/interrupteurs";

import { RISQUES_EQUIPE, VARIABLES_APPORTEUR, type NatureRisque } from "./interrupteurs-registre";

export interface LigneEquipe {
  cle: CleEquipe;
  libelle: string;
  /** « Ce que ça change » : la phrase de l'état allumé. */
  effet: string;
  actif: boolean;
  depuis: Date | null;
  modifieLe: Date | null;
  risque: NatureRisque | null;
}

export interface LigneVariable {
  nom: string;
  libelle: string;
  effet: string;
  actif: boolean;
  risque: NatureRisque | null;
}

export interface VueInterrupteurs {
  equipe: LigneEquipe[];
  variables: LigneVariable[];
}

export const CLES_EQUIPE_ECRAN: readonly CleEquipe[] = Object.values(CLES_EQUIPE);

export function lireVariables(
  env: Readonly<Record<string, string | undefined>> = process.env,
): LigneVariable[] {
  return VARIABLES_APPORTEUR.map((v) => ({
    nom: v.nom,
    libelle: v.libelle,
    effet: v.effet,
    actif: env[v.nom] === "true",
    risque: v.risque ?? null,
  }));
}

export async function lireInterrupteursConsole(): Promise<VueInterrupteurs> {
  // Écran d'administration : état frais, jamais celui du cache de 30 s.
  viderCacheInterrupteursEquipe();
  const etats = await lireInterrupteursEquipe(CLES_EQUIPE_ECRAN);
  return {
    equipe: CLES_EQUIPE_ECRAN.map((cle) => ({
      cle,
      libelle: LIBELLES_INTERRUPTEURS[cle].nom,
      effet: LIBELLES_INTERRUPTEURS[cle].allume,
      actif: etats[cle].actif,
      depuis: etats[cle].depuis,
      modifieLe: etats[cle].modifieLe,
      risque: RISQUES_EQUIPE[cle] ?? null,
    })),
    variables: lireVariables(),
  };
}
