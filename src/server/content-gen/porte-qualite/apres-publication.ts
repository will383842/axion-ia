/**
 * Porte qualité : TÂCHE APRÈS PUBLICATION (Q16, conception § 10.4 et § 4.1 B13).
 *
 * Une seule tâche, trois gestes, tous éteints par défaut (`CONTENT_PORTE_QUALITE`) :
 *   1. suivi des mesures à J+28 et J+90 (une ligne par échéance, sans jamais inventer 0) ;
 *   2. à J+90, signalement d'élagage si 0 impression MESURÉE (jamais de suppression) ;
 *   3. à J+7, signalement de maillage si les liens entrants sont sous le seuil (B13).
 *
 * Aucun article n'est modifié, aucune URL ne change, rien n'est supprimé ni désindexé.
 * Toutes les E/S sont injectées : le module reste pur et testable sans base.
 */

import {
  signalementsElagage,
  type SignalementElagage,
  type PagePublieeElagage,
} from "./elagage";
import {
  evaluerLiensEntrants,
  evaluerMaillageApresPublication,
  joursDepuisPublication,
  JOURS_MAILLAGE_ENTRANT,
  type PageSourceMaillage,
  type SignalementMaillage,
} from "./maillage-apres-publication";
import { suiviApresPublicationActif } from "./interrupteur";
import {
  construireLigneSuivi,
  echeancesSuiviDues,
  zeroImpressionJ90,
  type EcheanceSuivi,
  type LigneSuivi,
  type MesureSuivi,
} from "./suivi-apres-publication";

export interface ContenuPublieSuivi {
  readonly id: string;
  readonly url: string;
  readonly titre: string;
  readonly categorie: string;
  readonly publieLe: Date;
  /** `false` = noindex : ne peut pas être jugé sur ses impressions ni son maillage. */
  readonly indexable?: boolean;
}

export type SignalementApresPublication = SignalementElagage | SignalementMaillage;

export interface DepsApresPublication {
  /** Mesure Search Console d'une échéance ; `null` = indisponible. */
  readonly lireMesure: (url: string, echeance: EcheanceSuivi) => Promise<MesureSuivi | null>;
  readonly ecrireLigne: (ligne: LigneSuivi) => Promise<unknown>;
  /** Tous les contenus publiés du site ; `null` = corpus indisponible. */
  readonly lireSourcesMaillage: () => Promise<ReadonlyArray<PageSourceMaillage> | null>;
  /** Enregistre un signalement pour un humain. Aucune action automatique n'en découle. */
  readonly signaler: (signalement: SignalementApresPublication) => Promise<unknown>;
  readonly dejaFait: (cle: string) => Promise<boolean>;
  readonly marquer: (cle: string) => Promise<void>;
  readonly maintenant: () => Date;
}

export interface BilanApresPublication {
  readonly issue: "eteint" | "fait";
  readonly lignes: number;
  readonly signalements: number;
  /** Mesures ou corpus indisponibles : aucune ligne, aucun signalement inventé. */
  readonly nonEvalues: number;
}

const CLE_SUIVI = (url: string, echeance: EcheanceSuivi): string =>
  `suivi-${echeance}:${url}`;
const CLE_MAILLAGE = (url: string): string => `maillage-j7:${url}`;

function pageElagage(contenu: ContenuPublieSuivi, impressions90j: number): PagePublieeElagage {
  return {
    id: contenu.id,
    url: contenu.url,
    titre: contenu.titre,
    categorie: contenu.categorie,
    publieLe: contenu.publieLe,
    impressions90j,
    ...(contenu.indexable !== undefined ? { indexable: contenu.indexable } : {}),
  };
}

/**
 * Exécute la veille après publication. Interrupteur éteint : aucune lecture, aucune
 * écriture. L'ordre est déterministe (ordre des contenus reçus, J+28 avant J+90).
 */
export async function tacheApresPublication(
  contenus: ReadonlyArray<ContenuPublieSuivi>,
  deps: DepsApresPublication,
  env: Readonly<Record<string, string | undefined>>,
): Promise<BilanApresPublication> {
  if (!suiviApresPublicationActif(env)) {
    return { issue: "eteint", lignes: 0, signalements: 0, nonEvalues: 0 };
  }
  const maintenant = deps.maintenant();
  let lignes = 0;
  let signalements = 0;
  let nonEvalues = 0;

  for (const contenu of contenus) {
    // ── Maillage entrant à J+7 (B13) ────────────────────────────────────────────────
    const age = joursDepuisPublication(contenu.publieLe, maintenant);
    if (
      contenu.indexable !== false &&
      Number.isFinite(age) &&
      age >= JOURS_MAILLAGE_ENTRANT &&
      !(await deps.dejaFait(CLE_MAILLAGE(contenu.url)))
    ) {
      const sources = await deps.lireSourcesMaillage().catch(() => null);
      if (sources === null) {
        nonEvalues += 1;
      } else {
        const comptage = evaluerLiensEntrants({ cible: contenu.url, sources });
        if (comptage === null) {
          nonEvalues += 1;
        } else {
          const evaluation = evaluerMaillageApresPublication({
            cible: contenu.url,
            publieLe: contenu.publieLe,
            maintenant,
            liensEntrants: comptage,
          });
          if (evaluation.signalement !== null) {
            await deps.signaler(evaluation.signalement);
            signalements += 1;
          }
          await deps.marquer(CLE_MAILLAGE(contenu.url));
        }
      }
    }

    // ── Suivi J+28 et J+90 ──────────────────────────────────────────────────────────
    const dues = echeancesSuiviDues(contenu.publieLe, new Set(), maintenant);
    for (const echeance of dues) {
      const cle = CLE_SUIVI(contenu.url, echeance);
      if (await deps.dejaFait(cle)) continue;
      const mesure = await deps.lireMesure(contenu.url, echeance).catch(() => null);
      if (mesure === null) {
        // Source indisponible : non évalué, jamais 0 ; on retentera au prochain passage.
        nonEvalues += 1;
        continue;
      }
      const ligne = construireLigneSuivi({
        url: contenu.url,
        echeance,
        mesure,
        maintenant,
      });
      await deps.ecrireLigne(ligne);
      await deps.marquer(cle);
      lignes += 1;

      // Élagage : seulement une mesure J+90 réellement à 0. Le signalement est
      // informatif ; la page n'est ni supprimée, ni fusionnée, ni désindexée.
      if (zeroImpressionJ90(ligne) && ligne.impressions !== null) {
        const rapport = signalementsElagage([pageElagage(contenu, ligne.impressions)], maintenant);
        for (const signalement of rapport.signalements) {
          await deps.signaler(signalement);
          signalements += 1;
        }
      }
    }
  }

  return { issue: "fait", lignes, signalements, nonEvalues };
}

/** Alias explicite pour les appelants qui nomment la veille « suivi ». */
export const tacheSuiviApresPublication = tacheApresPublication;
