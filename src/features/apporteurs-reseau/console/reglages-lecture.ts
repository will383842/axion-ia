/**
 * Écran Réglages de la console apporteurs, LECTURE SEULE (IMP-21, C-11).
 *
 * Lit l'état des interrupteurs `equipe.*` et des variables de l'espace V10. N'écrit jamais :
 * aucun bouton, aucune action serveur. L'écriture (super administrateur, motif, journal) est un
 * lot à part, après relecture Opus (Q-CON-1) ; seule la dérogation du super administrateur de L7
 * (S3) écrit, ailleurs.
 *
 * Les trois clés de la garde des demandes sont posées par S3 : tant qu'elles ne le sont pas, leur
 * absence se lit « éteint » (clé absente = éteint, comme partout).
 */
import { CLES_EQUIPE, lireInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import {
  espaceV10Actif,
  pilotesV10,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

export interface ReglageInterrupteur {
  cle: string;
  libelle: string;
  /** Ce que fait l'interrupteur allumé, en une phrase. */
  effet: string;
}

/** Les interrupteurs de l'offre des demandes et de la page provisoire (liste fermée, demandée par IMP-21). */
export const INTERRUPTEURS_GARDE: readonly ReglageInterrupteur[] = [
  {
    cle: "equipe.garde_demandes",
    libelle: "Offre de priorité sur les demandes",
    effet:
      "Offre ouverte jusqu'à 11 h le jour même (demande reçue un jour ouvré avant 9 h), 18 h le jour même (9 h-16 h) ou 11 h le jour ouvré suivant ; « Je prends cette demande » ; sans acceptation, l'offre devient caduque et la Société s'en charge.",
  },
  {
    cle: "equipe.nouvel_arrivant",
    libelle: "Vient de rejoindre",
    effet:
      "Mention « Vient de rejoindre Axion-IA.com » sur les cartes et la page de la personne, 60 jours après la contresignature.",
  },
  {
    cle: CLES_EQUIPE.provisoireSurCarte,
    libelle: "Page provisoire sur la carte",
    effet: "La page provisoire visible figure sur la carte et les pages de département.",
  },
  {
    cle: CLES_EQUIPE.accordProvisoireSignature,
    libelle: "Accord provisoire à la signature",
    effet: "La case facultative « page provisoire » est proposée à la signature.",
  },
];

export interface LigneReglage extends ReglageInterrupteur {
  actif: boolean;
  depuis: Date | null;
  modifieLe: Date | null;
}

export interface VueReglages {
  interrupteurs: LigneReglage[];
  espaceV10: { allume: boolean; nombrePilotes: number };
  /** Rythme du virement groupé : valeur par défaut, affichée telle quelle (aucune écriture). */
  rythmeVirementGroupe: string;
}

export const RYTHME_VIREMENT_GROUPE_PAR_DEFAUT = "Chaque jour ouvré";

export async function lireReglages(): Promise<VueReglages> {
  const cles = INTERRUPTEURS_GARDE.map((i) => i.cle);
  // Les clés S3 ne sont pas encore dans la liste fermée : la lecture est la même (clé absente = éteint).
  const etats = (await lireInterrupteursEquipe(cles as never[])) as unknown as Record<
    string,
    { actif: boolean; depuis: Date | null; modifieLe: Date | null }
  >;
  return {
    interrupteurs: INTERRUPTEURS_GARDE.map((i) => ({
      ...i,
      actif: etats[i.cle]?.actif === true,
      depuis: etats[i.cle]?.depuis ?? null,
      modifieLe: etats[i.cle]?.modifieLe ?? null,
    })),
    // Jamais les identifiants des pilotes : leur nombre seulement.
    espaceV10: { allume: espaceV10Actif(), nombrePilotes: pilotesV10().length },
    rythmeVirementGroupe: RYTHME_VIREMENT_GROUPE_PAR_DEFAUT,
  };
}
