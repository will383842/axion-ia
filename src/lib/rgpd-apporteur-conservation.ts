// Un dossier d'apporteur dont on demande l'effacement : la loi oblige-t-elle à le garder ? Règle unique, lue par
// l'effacement (`rgpd-erase.ts`) et par l'écran qui l'annonce avant. Pur.
import { estDossierEssaiPoseParLEquipe } from "@/features/apporteurs-reseau/dossier-essai";

export interface DossierAJuger {
  readonly signeParSocieteAt: Date | null;
  readonly contratSigneCle: string | null;
  readonly noteInterne?: string | null;
  readonly commissions: number;
}

export interface VerdictConservation {
  readonly conserver: boolean;
  /** Contresigné sans PDF référencé (hors dossier d'essai) : gardé, et signalé à la direction. */
  readonly sansPdf: boolean;
  readonly essai: boolean;
}

/**
 * Contresigné = date ET PDF signé référencé (posés ensemble, à la fin de la contresignature) : une
 * contresignature interrompue ne fait jamais conserver un dossier. Un contrat résilié après contresignature reste
 * conservé (obligation légale), d'où le PDF et non le statut. Contresigné SANS PDF référencé (hors dossier
 * d'essai) : la date n'est posée qu'avec le contrat, le dossier est donc gardé et signalé, plutôt que d'effacer la
 * dernière trace d'un vrai contrat.
 */
export function jugerConservation(a: DossierAJuger): VerdictConservation {
  const essai = estDossierEssaiPoseParLEquipe({ noteInterne: a.noteInterne ?? null });
  const sansPdf = a.signeParSocieteAt !== null && a.contratSigneCle === null && !essai;
  return {
    essai,
    sansPdf,
    conserver:
      (a.signeParSocieteAt !== null && a.contratSigneCle !== null) || sansPdf || a.commissions > 0,
  };
}
