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

import { contactAutoActif } from "../contact-auto";
import { pilotesV10 } from "../design-v10/interrupteur-espace-v10";
import { emailsReservationActifs } from "../emails-reservation-regles";
import { gesteTransmissionOuvert } from "../interrupteur-carnet";
import { challengesNatureActifs } from "../interrupteur-challenges-nature";
import { changementIbanActif } from "../interrupteur-changement-iban";
import { envoiCompleterActif } from "../interrupteur-completer";
import { contrat2_11Actif } from "../interrupteur-contrat-2-11";
import { contrat2_12Actif } from "../interrupteur-contrat-2-12";
import { contrat2_13Actif } from "../interrupteur-contrat-2-13";
import { kbisAutoActif } from "../interrupteur-kbis-auto";
import { lienReservationActif } from "../interrupteur-lien-reservation";
import { validationParRendezVousActive } from "../interrupteur-rendez-vous";
import { reservationSuffitActive } from "../interrupteur-reservation-suffit";
import { modePurgeRgpd } from "../purge-rgpd";
import { emailRefusAllume } from "../refus-annonce";
import {
  NON_BRANCHES,
  VARIABLES_NON_BRANCHEES,
  RISQUES_EQUIPE,
  SOUS_REGLAGES,
  THEME_EQUIPE,
  THEMES_EQUIPE,
  AUTRES_REGLAGES,
  VARIABLES_APPORTEUR,
  type Conteneur,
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
  conteneur: Conteneur | null;
}

export interface LigneAutreReglage {
  nom: string;
  libelle: string;
  pose: boolean;
  risque?: NatureRisque;
  conteneur?: Conteneur;
}

export function lireAutresReglages(
  env: Readonly<Record<string, string | undefined>> = process.env,
): LigneAutreReglage[] {
  return AUTRES_REGLAGES.map((r) => ({
    nom: r.nom,
    libelle: r.libelle,
    pose: r.booleen ? env[r.nom] === "true" : !!env[r.nom]?.trim(),
    ...(r.risque ? { risque: r.risque } : {}),
    ...(r.conteneur ? { conteneur: r.conteneur } : {}),
  }));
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
  autresReglages?: LigneAutreReglage[];
  /** Nombre d'apporteurs pilotes du nouvel espace (jamais leurs identifiants). */
  nbPilotesV10: number;
}

export const CLES_EQUIPE_ECRAN: readonly CleEquipe[] = Object.values(CLES_EQUIPE);

/**
 * Variables lues par la MÊME fonction que le code métier (gardes comprises : un contrat 2.12 sans le 2.11 est éteint).
 * Ces fonctions lisent l'environnement du processus, ici le conteneur du site.
 */
const LECTURES_METIER: Readonly<Record<string, () => boolean>> = {
  // Allumées mais fermées par une garde du code : on affiche la fonction, pas la variable.
  APPORTEUR_CARNET_TRANSMISSION_ENABLED: gesteTransmissionOuvert,
  APPORTEUR_CHALLENGES_NATURE_ENABLED: challengesNatureActifs,
  APPORTEUR_CHANGEMENT_IBAN_ENABLED: changementIbanActif,
  APPORTEUR_COMPLETER_ENVOI_ENABLED: envoiCompleterActif,
  APPORTEURS_CONTACT_AUTO: contactAutoActif,
  APPORTEURS_CONTRAT_2_11: () => contrat2_11Actif(),
  APPORTEURS_CONTRAT_2_12: () => contrat2_12Actif(),
  APPORTEURS_CONTRAT_2_13: () => contrat2_13Actif(),
  APPORTEURS_DECLARATION_EMAILS_ENABLED: emailsReservationActifs,
  APPORTEURS_EMAIL_REFUS: emailRefusAllume,
  APPORTEURS_KBIS_AUTO: kbisAutoActif,
  APPORTEURS_LIEN_RESERVATION_ENABLED: lienReservationActif,
  APPORTEURS_PURGE_RGPD: () => modePurgeRgpd() !== null,
  APPORTEURS_RESERVATION_SUFFIT: reservationSuffitActive,
  APPORTEURS_VALIDATION_RDV: validationParRendezVousActive,
};

/** `env` ne sert qu'aux variables sans fonction métier dans `LECTURES_METIER`. */
export function lireVariables(
  env: Readonly<Record<string, string | undefined>> = process.env,
): LigneVariable[] {
  return VARIABLES_APPORTEUR.map((v) => ({
    nom: v.nom,
    libelle: v.libelle,
    effet: v.effet,
    actif: LECTURES_METIER[v.nom]?.() ?? env[v.nom] === "true",
    nonBranche: VARIABLES_NON_BRANCHEES.has(v.nom),
    risque: v.risque ?? null,
    conteneur: v.conteneur ?? null,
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
    autresReglages: lireAutresReglages(),
    nbPilotesV10: pilotesV10().length,
  };
}
