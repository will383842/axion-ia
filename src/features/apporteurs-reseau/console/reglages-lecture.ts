/**
 * Écran Réglages de la console apporteurs, LECTURE SEULE (IMP-21, C-11).
 *
 * Lit l'état des interrupteurs `equipe.*` et des variables de l'espace V10. N'écrit jamais :
 * aucun bouton, aucune action serveur ici. L'écriture se fait ailleurs : écran « Interrupteurs »
 * (`actions/apporteurs/interrupteurs.ts`, super administrateur, confirmation, trace) et commande du
 * pilote ; la dérogation du super administrateur de L7 (S3) écrit aussi, ailleurs.
 *
 * Les libellés viennent de `LIBELLES_INTERRUPTEURS` (une seule source avec l'écran « Interrupteurs »).
 * Clé absente = éteint, comme partout.
 */
import {
  CLES_EQUIPE,
  LIBELLES_INTERRUPTEURS,
  lireInterrupteursEquipe,
  type CleEquipe,
} from "@/server/equipe/interrupteurs";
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

const CLES_REGLAGES: readonly CleEquipe[] = [
  CLES_EQUIPE.gardeDemandes,
  CLES_EQUIPE.nouvelArrivant,
  CLES_EQUIPE.provisoireSurCarte,
  CLES_EQUIPE.accordProvisoireSignature,
];

/** Les interrupteurs de l'offre des demandes et de la page provisoire : libellé et effet pris dans le registre. */
export const INTERRUPTEURS_GARDE: readonly ReglageInterrupteur[] = CLES_REGLAGES.map((cle) => ({
  cle,
  libelle: LIBELLES_INTERRUPTEURS[cle].nom,
  effet: LIBELLES_INTERRUPTEURS[cle].allume,
}));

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
  const etats = await lireInterrupteursEquipe(CLES_REGLAGES);
  return {
    interrupteurs: INTERRUPTEURS_GARDE.map((i) => ({
      ...i,
      actif: etats[i.cle as CleEquipe]?.actif === true,
      depuis: etats[i.cle as CleEquipe]?.depuis ?? null,
      modifieLe: etats[i.cle as CleEquipe]?.modifieLe ?? null,
    })),
    // Jamais les identifiants des pilotes : leur nombre seulement.
    espaceV10: { allume: espaceV10Actif(), nombrePilotes: pilotesV10().length },
    rythmeVirementGroupe: RYTHME_VIREMENT_GROUPE_PAR_DEFAUT,
  };
}
