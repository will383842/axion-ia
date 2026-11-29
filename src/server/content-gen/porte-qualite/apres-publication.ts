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

import { signalementsElagage, type SignalementElagage, type PagePublieeElagage } from "./elagage";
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
  /**
   * Écrit la ligne de suivi. **Idempotent par `cle`** (contenu + échéance) :
   * réécrire la même clé met à jour la ligne existante au lieu d'en créer une
   * seconde. Une implémentation peut tenir ce contrat sans migration en
   * cherchant d'abord la ligne par `url` + `echeance`.
   */
  readonly ecrireLigne: (ligne: LigneSuivi, cle: string) => Promise<unknown>;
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

const CLE_SUIVI = (url: string, echeance: EcheanceSuivi): string => `suivi-${echeance}:${url}`;
const CLE_MAILLAGE = (url: string): string => `maillage-j7:${url}`;
const CLE_SIGNAL_ELAGAGE = (url: string): string => `elagage-j90:${url}`;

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

  // Corpus lu au plus une fois, et seulement si un maillage est réellement dû.
  let corpusCharge = false;
  let sourcesMaillage: ReadonlyArray<PageSourceMaillage> | null = null;
  const chargerSourcesMaillage = async (): Promise<ReadonlyArray<PageSourceMaillage> | null> => {
    if (!corpusCharge) {
      corpusCharge = true;
      sourcesMaillage = await deps.lireSourcesMaillage().catch(() => null);
    }
    return sourcesMaillage;
  };

  for (const contenu of contenus) {
    // Une erreur sur un contenu (lecture, écriture, signalement) ne doit ni arrêter
    // les contenus suivants ni faire croire que ce contenu a été évalué.
    try {
      // ── Maillage entrant à J+7 (B13) ──────────────────────────────────────────────
      const age = joursDepuisPublication(contenu.publieLe, maintenant);
      if (
        contenu.indexable !== false &&
        Number.isFinite(age) &&
        age >= JOURS_MAILLAGE_ENTRANT &&
        !(await deps.dejaFait(CLE_MAILLAGE(contenu.url)))
      ) {
        const sources = await chargerSourcesMaillage();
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
            // Signaler AVANT de marquer : un signalement en échec sera retenté.
            if (evaluation.signalement !== null) {
              await deps.signaler(evaluation.signalement);
              signalements += 1;
            }
            await deps.marquer(CLE_MAILLAGE(contenu.url));
          }
        }
      }

      // ── Suivi J+28 et J+90 ────────────────────────────────────────────────────────
      const dues = echeancesSuiviDues(contenu.publieLe, new Set(), maintenant);
      for (const echeance of dues) {
        const cle = CLE_SUIVI(contenu.url, echeance);
        if (await deps.dejaFait(cle)) continue;
        const mesure = await deps.lireMesure(contenu.url, echeance).catch(() => null);
        const ligne = construireLigneSuivi({
          url: contenu.url,
          echeance,
          mesure,
          maintenant,
        });
        // Source indisponible ou mesure vide : non évalué, jamais 0 ; aucune ligne,
        // aucune clé marquée, on retentera au prochain passage.
        if (ligne.etat !== "ok") {
          nonEvalues += 1;
          continue;
        }
        // Même clé qu'au passage précédent : réécrire ne crée pas de doublon
        // si `marquer` a échoué après le signalement.
        await deps.ecrireLigne(ligne, cle);
        lignes += 1;

        // Élagage : seulement une mesure J+90 réellement à 0. Le signalement est
        // informatif ; la page n'est ni supprimée, ni fusionnée, ni désindexée.
        // Signaler AVANT de marquer : un signalement en échec sera retenté.
        if (zeroImpressionJ90(ligne)) {
          // Garde de type : ici `ligne.impressions` vaut forcément 0.
          const rapport = signalementsElagage(
            [pageElagage(contenu, ligne.impressions)],
            maintenant,
          );
          const cleSignal = CLE_SIGNAL_ELAGAGE(contenu.url);
          // Un signalement déjà émis n'est pas réémis si seul le marquage de
          // l'échéance a échoué au passage précédent.
          if (rapport.signalements.length > 0 && !(await deps.dejaFait(cleSignal))) {
            for (const signalement of rapport.signalements) {
              await deps.signaler(signalement);
              signalements += 1;
            }
            await deps.marquer(cleSignal);
          }
        }
        await deps.marquer(cle);
      }
    } catch (erreur) {
      // Une exception sur ce contenu : non évalué, mais les suivants sont traités.
      // Journalisé avec le seul identifiant interne, sans donnée personnelle.
      console.error(`[porte-qualite] après-publication : contenu ${contenu.id} non évalué`, erreur);
      nonEvalues += 1;
    }
  }

  return { issue: "fait", lignes, signalements, nonEvalues };
}

/** Alias explicite pour les appelants qui nomment la veille « suivi ». */
export const tacheSuiviApresPublication = tacheApresPublication;
