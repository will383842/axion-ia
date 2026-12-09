/**
 * Valeur du bloc « Déduction Journée IA » (PR D5) : ce que l'éditeur envoie au serveur, calculé
 * depuis la vue et les gestes de l'admin. PUR et client-safe. Les contrôles d'ici ne servent qu'à
 * guider la saisie : le serveur rejoue la règle à chaque enregistrement et refuse ce qui ne tient pas.
 */
import type { VueDeduction } from "@/server/qualiopi/devis/deduction-journee-ia/vue";

/**
 * Type de la ligne de déduction. Même valeur que `TYPE_LIGNE_DEDUCTION` (`deduction-journee-ia/regle.ts`),
 * recopiée pour ne pas charger la règle et le catalogue des prix dans l'écran : un test verrouille l'égalité.
 */
export const TYPE_LIGNE_DEDUCTION_ECRAN = "deduction_journee_ia";

/** Même seuil que `MOTIF_MIN` des garanties (`src/server/garanties-journee-ia/regles.ts`). */
export const MOTIF_DEDUCTION_MIN = 10;

/** La déduction déjà enregistrée sur le brouillon en cours d'édition. */
export interface DeductionExistante {
  journeeDevisId: string;
  /** Montant déduit, en centimes HT (positif). */
  montantCents: number;
  /** Devis classique : la ligne telle que stockée. */
  ligne?: LigneDeductionEntree;
  /** Motif déjà enregistré (montant modifié, forçage) : prérempli, jamais redemandé. */
  motif?: string | null;
}

export interface LigneDeductionEntree {
  designation: string;
  quantite: 1;
  prixUnitaireHtCents: number;
  type: typeof TYPE_LIGNE_DEDUCTION_ECRAN;
  journeeDevisId: string;
  tauxTvaPercent?: number;
}

export interface EtatBloc {
  /** La case « Déduire la Journée IA » (cochée par défaut quand la règle la propose). */
  coche: boolean;
  /** Montant saisi en euros ; chaîne vide = le montant proposé. */
  montantEur: string;
  motif: string;
  /** Journée désignée parmi plusieurs ; absent = celle de la règle. */
  journeeDevisId?: string;
  /** « Ajouter quand même » : seuil, délai ou date forcés avec un motif. */
  force: boolean;
  /** Journée sans date : date saisie (`AAAA-MM-JJ`), jamais remplacée par celle du jour. */
  dateSaisie?: string;
}

export type DemandeFormules =
  | { journeeDevisId: string; montantCents?: number; motif?: string; dateJourneeSaisie?: string }
  | { retirer: true; motif: string };

export interface ValeurDeduction {
  /** Devis classique : la ligne à ajouter aux lignes ordinaires, ou `null`. */
  ligne: LigneDeductionEntree | null;
  /** Devis à formules : la demande conditionnelle ; `undefined` = ne rien changer. */
  demande: DemandeFormules | undefined;
  /** Devis classique : motif d'un montant modifié, d'un ajout forcé ou d'un retrait. */
  motifDeduction: string | undefined;
  /** Devis classique : date de la journée saisie quand aucune source ne la donne. */
  dateJourneeDeduction: string | undefined;
  /** Message qui bloque l'enregistrement, ou `null`. */
  erreur: string | null;
}

export const VALEUR_VIDE: ValeurDeduction = {
  ligne: null,
  demande: undefined,
  motifDeduction: undefined,
  dateJourneeDeduction: undefined,
  erreur: null,
};

/** « 1 490,5 » ou « 1490.50 » → centimes ; `null` si illisible ou négatif. */
export function eurosVersCentimes(saisie: string): number | null {
  const t = saisie.trim().replace(/\s/g, "").replace(",", ".");
  if (t === "" || !/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

const motifOk = (m: string) => m.trim().length >= MOTIF_DEDUCTION_MIN;
const MSG_MOTIF = `Indiquez un motif d'au moins ${MOTIF_DEDUCTION_MIN} caractères.`;
const MSG_DATE = "Saisissez la date de la Journée IA (elle s'imprime sur le devis).";
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function valeurDepuis(
  vue: VueDeduction | null,
  etat: EtatBloc,
  options: { formules: boolean; existante: DeductionExistante | null },
): ValeurDeduction {
  const { formules, existante } = options;

  // Interrupteur éteint (ou vue pas encore lue) : une déduction déjà enregistrée reste telle quelle.
  if (vue === null || !vue.actif || vue.proposition === null) {
    return {
      ...VALEUR_VIDE,
      ligne: !formules && existante?.ligne ? existante.ligne : null,
    };
  }

  const p = vue.proposition;
  const cible = p.applicable ? p : etat.force ? p.forcage : null;

  // Journée sans date, forçage demandé : la date est saisie, jamais inventée.
  if (!p.applicable && etat.force && etat.coche && p.dateRequise) {
    if (!etat.dateSaisie || !DATE_ISO.test(etat.dateSaisie)) {
      return { ...VALEUR_VIDE, erreur: MSG_DATE };
    }
  }

  if (cible === null || !etat.coche) {
    // Pas de déduction. Si une déduction existait, la retirer demande un motif (tracé côté serveur).
    if (existante === null) return VALEUR_VIDE;
    if (!motifOk(etat.motif)) return { ...VALEUR_VIDE, erreur: MSG_MOTIF };
    return formules
      ? { ...VALEUR_VIDE, demande: { retirer: true, motif: etat.motif.trim() } }
      : { ...VALEUR_VIDE, motifDeduction: etat.motif.trim() };
  }

  const saisi = etat.montantEur.trim() === "" ? null : eurosVersCentimes(etat.montantEur);
  if (etat.montantEur.trim() !== "" && saisi === null) {
    return { ...VALEUR_VIDE, erreur: "Montant illisible." };
  }
  const montant = saisi ?? cible.montantCents;
  if (montant <= 0) return { ...VALEUR_VIDE, erreur: "Le montant déduit doit être positif." };
  if (montant > cible.baseMiseEnPlaceCents) {
    return {
      ...VALEUR_VIDE,
      erreur: "La déduction ne peut pas dépasser le prix de mise en place.",
    };
  }
  const modifie = montant !== cible.montantCents || (!p.applicable && etat.force);
  if (modifie && !motifOk(etat.motif)) return { ...VALEUR_VIDE, erreur: MSG_MOTIF };
  const motif = modifie ? etat.motif.trim() : undefined;

  if (formules) {
    return {
      ...VALEUR_VIDE,
      demande: {
        journeeDevisId: cible.journeeDevisId,
        ...(saisi !== null && saisi !== cible.montantCents ? { montantCents: saisi } : {}),
        ...(motif !== undefined ? { motif } : {}),
        ...(etat.dateSaisie && etat.force ? { dateJourneeSaisie: etat.dateSaisie } : {}),
      },
    };
  }
  return {
    ligne: {
      designation: cible.libelle,
      quantite: 1,
      prixUnitaireHtCents: -montant,
      type: TYPE_LIGNE_DEDUCTION_ECRAN,
      journeeDevisId: cible.journeeDevisId,
    },
    demande: undefined,
    motifDeduction: motif,
    dateJourneeDeduction: etat.dateSaisie && etat.force ? etat.dateSaisie : undefined,
    erreur: null,
  };
}
