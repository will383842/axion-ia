/**
 * Console apporteurs : lecture de l'état des interrupteurs (IMP-42). N'écrit jamais.
 * Clé absente, valeur illisible, base indisponible ou build = ÉTEINT (règle de `interrupteurs.ts`).
 */
import {
  CLES_EQUIPE,
  LIBELLES_INTERRUPTEURS,
  lireAutorisesForcage,
  lireInterrupteursEquipe,
  viderCacheInterrupteursEquipe,
  type CleEquipe,
} from "@/server/equipe/interrupteurs";

import {
  NON_BRANCHES,
  VARIABLES_NON_BRANCHEES,
  RISQUES_EQUIPE,
  SOUS_REGLAGES,
  THEME_EQUIPE,
  THEMES_EQUIPE,
  VARIABLES_APPORTEUR,
  type NatureRisque,
  type ThemeEquipe,
} from "./interrupteurs-registre";

export interface LigneEquipe {
  cle: CleEquipe;
  libelle: string;
  /** « Ce que ça change » : la phrase de l'état allumé. */
  effet: string;
  /** « Ce que ça change » quand l'interrupteur est éteint. */
  effetEteint: string;
  theme: ThemeEquipe;
  /** Aucun lecteur dans le code : l'allumer ne change rien. */
  nonBranche: boolean;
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
  /** Aucun lecteur dans le code : l'allumer ne change rien. */
  nonBranche: boolean;
  risque: NatureRisque | null;
}

export interface LigneSousReglage {
  cle: string;
  libelle: string;
  actif: boolean;
  parentLibelle: string;
  parentActif: boolean;
}

export interface GroupeEquipe {
  id: ThemeEquipe;
  titre: string;
  lignes: LigneEquipe[];
}

export interface VueInterrupteurs {
  equipe: LigneEquipe[];
  groupes: GroupeEquipe[];
  sousReglages: LigneSousReglage[];
  /** Nombre de comptes autorisés à forcer une mise en ligne (jamais leurs identifiants). */
  nbAutorisesForcage: number;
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
    nonBranche: VARIABLES_NON_BRANCHEES.has(v.nom),
    risque: v.risque ?? null,
  }));
}

export async function lireInterrupteursConsole(): Promise<VueInterrupteurs> {
  // Écran d'administration : état frais, jamais celui du cache de 30 s.
  viderCacheInterrupteursEquipe();
  const cles = [...CLES_EQUIPE_ECRAN, ...SOUS_REGLAGES.map((r) => r.cle)] as const;
  const [etats, autorises] = await Promise.all([
    lireInterrupteursEquipe(cles),
    lireAutorisesForcage(),
  ]);
  const equipe: LigneEquipe[] = CLES_EQUIPE_ECRAN.map((cle) => ({
    cle,
    libelle: LIBELLES_INTERRUPTEURS[cle].nom,
    effet: LIBELLES_INTERRUPTEURS[cle].allume,
    effetEteint: LIBELLES_INTERRUPTEURS[cle].eteint,
    theme: THEME_EQUIPE[cle],
    nonBranche: NON_BRANCHES.has(cle),
    actif: etats[cle].actif,
    depuis: etats[cle].depuis,
    modifieLe: etats[cle].modifieLe,
    risque: RISQUES_EQUIPE[cle] ?? null,
  }));
  return {
    equipe,
    groupes: THEMES_EQUIPE.map((t) => ({
      id: t.id,
      titre: t.titre,
      lignes: equipe.filter((l) => l.theme === t.id),
    })).filter((g) => g.lignes.length > 0),
    sousReglages: SOUS_REGLAGES.map((r) => ({
      cle: r.cle,
      libelle: r.libelle,
      actif: etats[r.cle].actif,
      parentLibelle: LIBELLES_INTERRUPTEURS[r.parent].nom,
      parentActif: etats[r.parent].actif,
    })),
    nbAutorisesForcage: autorises.length,
    variables: lireVariables(),
  };
}
