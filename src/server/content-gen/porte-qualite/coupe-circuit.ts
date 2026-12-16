/**
 * Porte qualité : COUPE-CIRCUIT et PROPOSITION DE RELÈVEMENT DU PLAFOND (Q13,
 * conception § 10.2, § 10.3, § 12.2 et décision D6).
 *
 * Module PUR : aucune E/S. L'appelant fournit les cohortes, la config et l'envoi
 * d'alerte. Le coupe-circuit vaut `actif: true` tant que Will ne l'a pas réarmé :
 * un contenu retenu par B17 reste en attente, jamais refusé ni abandonné (§ 5).
 *
 * `null` n'est pas 0 : une source indisponible n'est pas « sous le seuil ». Elle
 * ne déclenche donc pas le coupe-circuit — le plafond reste bas, c'est la sûreté —
 * et elle interdit le relèvement (principe « mesurer avant d'agir », § 10.2).
 *
 * Interrupteur : `CONTENT_PORTE_QUALITE === "true"` (le wrapper serveur le lit).
 * Éteint, ce module n'est ni appelé ni écrit : rien ne change en production.
 */

import { CLE_PLAFOND_SECURITE } from "./plafond-securite";
import type { Source } from "./types";

/** Clé `ContentGenConfig` de l'état du coupe-circuit (lue par B17, `point-final.ts`). */
export const CLE_COUPE_CIRCUIT = "porte_coupe_circuit";
/** Clé `ContentGenConfig` de la vérification hebdomadaire de la Search Console par Will (D6). */
export const CLE_ACTIONS_MANUELLES = "porte_actions_manuelles";
/** Clé `ContentGenConfig` d'une faute de doctrine constatée dans le contenu public. */
export const CLE_FAUTE_DOCTRINE_PUBLIEE = "porte_faute_doctrine_publiee";

/** Une seule alerte par motif au plus tous les 30 jours (§ 10.3). */
export const ANTI_REPETITION_ALERTE_SEC = 30 * 24 * 60 * 60;
/** Sans confirmation récente de Will, le plafond ne monte pas (D6, rappel hebdomadaire). */
export const FRAICHEUR_ACTION_MANUELLE_JOURS = 7;
/** Une cohorte n'est « arrivée à 28 jours » qu'une fois sa publication vieille d'autant. */
export const FENETRE_COHORTE_28J_JOURS = 28;
const JOUR_MS = 24 * 60 * 60 * 1000;

export const SEUILS_COUPE_CIRCUIT = Object.freeze({
  indexation28jMinPct: 50,
  haussePartExploreeNonIndexeePts: 15,
  perteImpressionsPagesAnciennesPct: 25,
  tauxDerogationMaxPct: 10,
});

export const SEUILS_RELEVEMENT = Object.freeze({
  indexation28jMinPct: 70,
  partExploreeNonIndexeeMaxPct: 20,
  partPagesAvecImpressionMinPct: 50,
  evolutionImpressionsParPageMinPct: -30,
  evolutionImpressionsPagesAnciennesMinPct: -15,
  tauxDerogationMaxPct: 5,
  /** « bas et en baisse » : plafond de départ, à calibrer (§ 10.2). */
  tauxRefusMaxPct: 20,
});

export type CodeMotifCoupe =
  | "indexation_sous_50"
  | "exploree_non_indexee_hausse_15"
  | "pages_anciennes_perte_25"
  | "action_manuelle"
  | "derogations_superieures_10"
  | "doctrine_publiee";

/** Ordre stable des motifs dans l'écran et dans les alertes. */
export const ORDRE_MOTIFS: ReadonlyArray<CodeMotifCoupe> = Object.freeze([
  "doctrine_publiee",
  "indexation_sous_50",
  "exploree_non_indexee_hausse_15",
  "pages_anciennes_perte_25",
  "action_manuelle",
  "derogations_superieures_10",
]);

export const LIBELLES_MOTIFS: Readonly<Record<CodeMotifCoupe, string>> = Object.freeze({
  doctrine_publiee: "Faute de doctrine atteinte du public : arrêt complet et enquête",
  indexation_sous_50: "Indexation de la cohorte à 28 jours sous 50 %",
  exploree_non_indexee_hausse_15:
    "Part « Explorée, non indexée » en hausse de plus de 15 points en une semaine",
  pages_anciennes_perte_25:
    "Pages anciennes : perte de plus de 25 % d’impressions dans les 21 jours après une vague",
  action_manuelle: "Action manuelle signalée dans la Search Console",
  derogations_superieures_10: "Taux de dérogation supérieur à 10 %",
});

export type Tendance = "hausse" | "stable" | "insuffisant";

/**
 * Indicateurs lus par l'écran. `null` = indisponible, jamais 0. Les champs
 * « coupe-circuit » et « relèvement » viennent des mêmes cohortes ; certains ne
 * sont pas encore alimentés par Q12 et restent `null` (le plafond ne monte pas).
 */
export interface IndicateursPilotage {
  // Coupe-circuit (§ 10.3)
  readonly indexation28jPct: number | null;
  readonly haussePartExploreeNonIndexeePts: number | null;
  readonly perteImpressionsPagesAnciennesPct: number | null;
  readonly vagueDePublicationsDansLes21Jours: boolean | null;
  readonly actionManuelleSignalee: boolean | null;
  readonly tauxDerogationPct: number | null;
  readonly fauteDoctrinePubliee: boolean | null;

  // Relèvement du plafond (§ 10.2)
  readonly partExploreeNonIndexeePct: number | null;
  readonly partPagesAvecImpression28jPct: number | null;
  readonly evolutionImpressionsParPagePct: number | null;
  readonly clicsEtPosition: Tendance | null;
  readonly citationsIa: Tendance | null;
  readonly evolutionImpressionsPagesAnciennesPct: number | null;
  readonly actionManuelleOuMessageQualite: boolean | null;
  readonly tauxRefusPct: number | null;
  readonly tauxRefusEnBaisse: boolean | null;
}

export const INDICATEURS_VIDES: IndicateursPilotage = Object.freeze({
  indexation28jPct: null,
  haussePartExploreeNonIndexeePts: null,
  perteImpressionsPagesAnciennesPct: null,
  vagueDePublicationsDansLes21Jours: null,
  actionManuelleSignalee: null,
  tauxDerogationPct: null,
  fauteDoctrinePubliee: null,
  partExploreeNonIndexeePct: null,
  partPagesAvecImpression28jPct: null,
  evolutionImpressionsParPagePct: null,
  clicsEtPosition: null,
  citationsIa: null,
  evolutionImpressionsPagesAnciennesPct: null,
  actionManuelleOuMessageQualite: null,
  tauxRefusPct: null,
  tauxRefusEnBaisse: null,
});

export interface EtatCoupeCircuit {
  readonly actif: boolean;
  readonly motifs: ReadonlyArray<CodeMotifCoupe>;
  readonly depuis: string | null;
  /** Dernière alerte envoyée par motif (ISO). Sert d'anti-rafale durable (base > mémoire). */
  readonly alertes: Readonly<Partial<Record<CodeMotifCoupe, string>>>;
  readonly rearmeLe: string | null;
  readonly rearmePar: string | null;
  /**
   * Dernière vérification dont TOUTES les sources ont été lues sans erreur (ISO).
   * Absent tant qu'aucune n'a abouti. Stocké dans le JSON existant (pas de migration).
   */
  readonly derniereVerificationOk?: string;
}

export const ETAT_COUPE_CIRCUIT_INACTIF: EtatCoupeCircuit = Object.freeze({
  actif: false,
  motifs: Object.freeze([]),
  depuis: null,
  alertes: Object.freeze({}),
  rearmeLe: null,
  rearmePar: null,
});

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const estCodeMotif = (v: unknown): v is CodeMotifCoupe =>
  typeof v === "string" && (ORDRE_MOTIFS as ReadonlyArray<string>).includes(v);

function lireAlertes(brut: unknown): Partial<Record<CodeMotifCoupe, string>> {
  if (!estObjet(brut)) return {};
  const out: Partial<Record<CodeMotifCoupe, string>> = {};
  for (const code of ORDRE_MOTIFS) {
    const v = brut[code];
    if (typeof v === "string" && v.trim()) out[code] = v;
  }
  return out;
}

/** État stocké → état lisible. Un objet illisible est « indisponible », jamais « éteint ». */
export function lireEtatCoupeCircuit(brut: unknown): Source<EtatCoupeCircuit> {
  if (brut === null || brut === undefined)
    return { etat: "ok", valeur: ETAT_COUPE_CIRCUIT_INACTIF };
  if (!estObjet(brut)) {
    return { etat: "indisponible", raison: "état du coupe-circuit illisible" };
  }
  const actif = brut.actif;
  if (actif !== undefined && typeof actif !== "boolean") {
    return { etat: "indisponible", raison: "état du coupe-circuit illisible" };
  }
  return {
    etat: "ok",
    valeur: {
      actif: actif === true,
      motifs: Array.isArray(brut.motifs) ? brut.motifs.filter(estCodeMotif) : [],
      depuis: typeof brut.depuis === "string" && brut.depuis ? brut.depuis : null,
      alertes: lireAlertes(brut.alertes),
      rearmeLe: typeof brut.rearmeLe === "string" && brut.rearmeLe ? brut.rearmeLe : null,
      rearmePar: typeof brut.rearmePar === "string" && brut.rearmePar ? brut.rearmePar : null,
      ...(typeof brut.derniereVerificationOk === "string" && brut.derniereVerificationOk
        ? { derniereVerificationOk: brut.derniereVerificationOk }
        : {}),
    },
  };
}

export interface ResultatCoupeCircuit {
  readonly declenche: boolean;
  readonly motifs: ReadonlyArray<CodeMotifCoupe>;
}

/**
 * § 10.3 : chaque condition mesurée et franchie déclenche le coupe-circuit.
 * Une valeur `null` (source indisponible) ne déclenche rien : elle n'est pas 0.
 */
export function evaluerCoupeCircuit(indicateurs: IndicateursPilotage): ResultatCoupeCircuit {
  const motifs: CodeMotifCoupe[] = [];

  if (indicateurs.fauteDoctrinePubliee === true) motifs.push("doctrine_publiee");

  if (
    indicateurs.indexation28jPct !== null &&
    indicateurs.indexation28jPct < SEUILS_COUPE_CIRCUIT.indexation28jMinPct
  ) {
    motifs.push("indexation_sous_50");
  }

  if (
    indicateurs.haussePartExploreeNonIndexeePts !== null &&
    indicateurs.haussePartExploreeNonIndexeePts >
      SEUILS_COUPE_CIRCUIT.haussePartExploreeNonIndexeePts
  ) {
    motifs.push("exploree_non_indexee_hausse_15");
  }

  if (
    indicateurs.perteImpressionsPagesAnciennesPct !== null &&
    indicateurs.vagueDePublicationsDansLes21Jours === true &&
    indicateurs.perteImpressionsPagesAnciennesPct >
      SEUILS_COUPE_CIRCUIT.perteImpressionsPagesAnciennesPct
  ) {
    motifs.push("pages_anciennes_perte_25");
  }

  if (indicateurs.actionManuelleSignalee === true) motifs.push("action_manuelle");

  if (
    indicateurs.tauxDerogationPct !== null &&
    indicateurs.tauxDerogationPct > SEUILS_COUPE_CIRCUIT.tauxDerogationMaxPct
  ) {
    motifs.push("derogations_superieures_10");
  }

  return { declenche: motifs.length > 0, motifs };
}

export type StatutRegle = "ok" | "sous_le_seuil" | "indisponible";

export interface RegleRelevement {
  readonly code: string;
  readonly libelle: string;
  readonly attendu: string;
  readonly observe: string;
  readonly statut: StatutRegle;
}

export interface ResultatRelevement {
  readonly propose: boolean;
  readonly plafondActuel: number;
  /** Un pas prudent : +1 par défaut, réglable (`pasRelevement`), validé par Will. */
  readonly plafondPropose: number;
  readonly regles: ReadonlyArray<RegleRelevement>;
}

const nombreFr = (n: number): string => {
  const arrondi = Math.round(n * 10) / 10;
  return String(arrondi).replace(".", ",");
};
const pct = (n: number): string => `${nombreFr(n)} %`;
const evolution = (n: number): string => `${n > 0 ? "+" : ""}${nombreFr(n)} %`;

function regleSeuil(
  code: string,
  libelle: string,
  attendu: string,
  valeur: number | null,
  seuil: number,
  sens: "min" | "max",
  formater: (n: number) => string = pct,
): RegleRelevement {
  if (valeur === null) {
    return { code, libelle, attendu, observe: "indisponible", statut: "indisponible" };
  }
  const ok = sens === "min" ? valeur >= seuil : valeur <= seuil;
  return { code, libelle, attendu, observe: formater(valeur), statut: ok ? "ok" : "sous_le_seuil" };
}

function regleTendance(code: string, libelle: string, valeur: Tendance | null): RegleRelevement {
  const attendu = "en hausse ou stable";
  if (valeur === null) {
    return { code, libelle, attendu, observe: "indisponible", statut: "indisponible" };
  }
  if (valeur === "insuffisant") {
    return { code, libelle, attendu, observe: "pas assez de données", statut: "indisponible" };
  }
  return {
    code,
    libelle,
    attendu,
    observe: valeur === "hausse" ? "en hausse" : "stable",
    statut: "ok",
  };
}

function regleAucunSignal(
  code: string,
  libelle: string,
  attendu: string,
  valeur: boolean | null,
): RegleRelevement {
  if (valeur === null) {
    return { code, libelle, attendu, observe: "indisponible", statut: "indisponible" };
  }
  return {
    code,
    libelle,
    attendu,
    observe: valeur ? "signalé" : "aucun",
    statut: valeur ? "sous_le_seuil" : "ok",
  };
}

const pasValide = (pas: number | undefined): number =>
  typeof pas === "number" && Number.isInteger(pas) && pas >= 1 ? pas : 1;

/**
 * § 10.2 : le plafond n'est proposé au relèvement que si TOUTES les conditions
 * sont vraies sur la dernière cohorte arrivée à 28 jours. « Pas assez de
 * données » ne vaut pas « conforme » : le plafond ne monte pas.
 */
export function evaluerRelevementPlafond(entree: {
  readonly indicateurs: IndicateursPilotage;
  readonly plafondActuel: number;
  readonly coupeCircuitActif: boolean;
  /** Pas du relèvement (réglage `pasRelevement`). Absent ou invalide = 1. */
  readonly pas?: number | undefined;
}): ResultatRelevement {
  const i = entree.indicateurs;
  const regles: RegleRelevement[] = [
    {
      code: "coupe_circuit",
      libelle: "Coupe-circuit",
      attendu: "non déclenché",
      observe: entree.coupeCircuitActif ? "déclenché" : "non déclenché",
      statut: entree.coupeCircuitActif ? "sous_le_seuil" : "ok",
    },
    regleSeuil(
      "indexation_28j",
      "Pages de la cohorte indexées à 28 jours",
      `≥ ${SEUILS_RELEVEMENT.indexation28jMinPct} %`,
      i.indexation28jPct,
      SEUILS_RELEVEMENT.indexation28jMinPct,
      "min",
    ),
    regleSeuil(
      "exploree_non_indexee",
      "Part « Explorée, actuellement non indexée »",
      `≤ ${SEUILS_RELEVEMENT.partExploreeNonIndexeeMaxPct} %`,
      i.partExploreeNonIndexeePct,
      SEUILS_RELEVEMENT.partExploreeNonIndexeeMaxPct,
      "max",
    ),
    regleSeuil(
      "pages_avec_impression_28j",
      "Pages de la cohorte avec au moins une impression à 28 jours",
      `≥ ${SEUILS_RELEVEMENT.partPagesAvecImpressionMinPct} %`,
      i.partPagesAvecImpression28jPct,
      SEUILS_RELEVEMENT.partPagesAvecImpressionMinPct,
      "min",
    ),
    regleSeuil(
      "impressions_par_page",
      "Impressions par page indexée, versus cohorte précédente",
      `pas en baisse de plus de ${Math.abs(SEUILS_RELEVEMENT.evolutionImpressionsParPageMinPct)} %`,
      i.evolutionImpressionsParPagePct,
      SEUILS_RELEVEMENT.evolutionImpressionsParPageMinPct,
      "min",
      evolution,
    ),
    regleTendance("clics_position", "Clics et position", i.clicsEtPosition),
    regleTendance("citations_ia", "Citations et affichages dans les aperçus IA", i.citationsIa),
    regleSeuil(
      "pages_anciennes",
      "Impressions des pages anciennes sur 28 jours",
      `pas en baisse de plus de ${Math.abs(SEUILS_RELEVEMENT.evolutionImpressionsPagesAnciennesMinPct)} %`,
      i.evolutionImpressionsPagesAnciennesPct,
      SEUILS_RELEVEMENT.evolutionImpressionsPagesAnciennesMinPct,
      "min",
      evolution,
    ),
    regleAucunSignal(
      "action_manuelle",
      "Action manuelle ou message de qualité dans la Search Console",
      "aucun",
      i.actionManuelleOuMessageQualite,
    ),
    regleSeuil(
      "derogations",
      "Taux de dérogation humaine",
      `≤ ${SEUILS_RELEVEMENT.tauxDerogationMaxPct} %`,
      i.tauxDerogationPct,
      SEUILS_RELEVEMENT.tauxDerogationMaxPct,
      "max",
    ),
  ];

  const refus: RegleRelevement =
    i.tauxRefusPct === null || i.tauxRefusEnBaisse === null
      ? {
          code: "refus",
          libelle: "Taux de refus de la porte",
          attendu: "bas et en baisse",
          observe: "indisponible",
          statut: "indisponible",
        }
      : {
          code: "refus",
          libelle: "Taux de refus de la porte",
          attendu: "bas et en baisse",
          observe: `${pct(i.tauxRefusPct)} ${i.tauxRefusEnBaisse ? "en baisse" : "pas en baisse"}`,
          statut:
            i.tauxRefusPct <= SEUILS_RELEVEMENT.tauxRefusMaxPct && i.tauxRefusEnBaisse
              ? "ok"
              : "sous_le_seuil",
        };
  regles.push(refus);

  return {
    propose: regles.every((r) => r.statut === "ok"),
    plafondActuel: entree.plafondActuel,
    plafondPropose: entree.plafondActuel + pasValide(entree.pas),
    regles,
  };
}

/** Applique le verdict de l'évaluation à l'état stocké. Ne réarme jamais tout seul. */
export function fusionnerEvaluation(
  etat: EtatCoupeCircuit,
  resultat: ResultatCoupeCircuit,
  maintenant: Date,
): EtatCoupeCircuit {
  if (!resultat.declenche) return etat;
  return {
    ...etat,
    actif: true,
    motifs: resultat.motifs,
    depuis: etat.depuis ?? maintenant.toISOString(),
  };
}

/**
 * Motifs à alerter : au plus une fois tous les 30 jours, par motif. Un horodatage
 * illisible est traité comme « jamais alerté » (mieux vaut une alerte de plus
 * qu'une alerte perdue).
 */
export function motifsAAlerter(
  motifs: ReadonlyArray<CodeMotifCoupe>,
  alertes: Readonly<Partial<Record<CodeMotifCoupe, string>>>,
  maintenant: Date,
): CodeMotifCoupe[] {
  return motifs.filter((code) => {
    const derniere = alertes[code];
    if (!derniere) return true;
    const t = Date.parse(derniere);
    if (Number.isNaN(t)) return true;
    return maintenant.getTime() - t >= ANTI_REPETITION_ALERTE_SEC * 1000;
  });
}

/**
 * Idempotence du relèvement : le formulaire renvoie le plafond qu'il affichait.
 * S'il ne correspond plus à la base (un autre envoi est passé avant), on refuse
 * plutôt que de relever deux fois la même proposition.
 */
export function verifierPlafondAttendu(
  attendu: number | null,
  actuel: number | null,
): string | null {
  if (attendu === null || !Number.isInteger(attendu) || attendu < 0) {
    return "Plafond attendu manquant ou invalide : rechargez la page avant de relever.";
  }
  if (actuel === null) return "Plafond de sécurité indisponible.";
  if (attendu !== actuel) {
    return "Le plafond a changé depuis l’affichage : rechargez la page avant de relever.";
  }
  return null;
}

/** Relevé validé par Will : mémorise l'ancien plafond pour le retour arrière. */
export function configPlafondReleve(
  configActuelle: unknown,
  resultat: ResultatRelevement,
): Record<string, unknown> | null {
  if (!resultat.propose) return null;
  const base = estObjet(configActuelle) ? configActuelle : {};
  return {
    ...base,
    plafondJour: resultat.plafondPropose,
    plafondPrecedent: resultat.plafondActuel,
  };
}

/**
 * Réarmement humain : le coupe-circuit ne se lève jamais seul. Les alertes déjà
 * envoyées et la date du déclenchement repartent à zéro : un nouveau
 * déclenchement après réarmement doit pouvoir alerter de nouveau, sans attendre
 * l'anti-rafale de 30 jours héritée de l'épisode précédent.
 */
export function configRearmement(
  etat: EtatCoupeCircuit,
  maintenant: Date,
  par: string,
): EtatCoupeCircuit {
  return {
    ...etat,
    actif: false,
    motifs: [],
    depuis: null,
    alertes: {},
    rearmeLe: maintenant.toISOString(),
    rearmePar: par,
  };
}

export interface ActionManuelle {
  readonly signalee: boolean | null;
  readonly verifieLe: string | null;
  readonly note: string | null;
}

export function lireActionManuelle(brut: unknown): Source<ActionManuelle> {
  if (brut === null || brut === undefined) {
    return { etat: "ok", valeur: { signalee: null, verifieLe: null, note: null } };
  }
  if (!estObjet(brut)) {
    return { etat: "indisponible", raison: "état de l’action manuelle illisible" };
  }
  if (brut.actionSignalee !== undefined && typeof brut.actionSignalee !== "boolean") {
    return { etat: "indisponible", raison: "état de l’action manuelle illisible" };
  }
  return {
    etat: "ok",
    valeur: {
      signalee: typeof brut.actionSignalee === "boolean" ? brut.actionSignalee : null,
      verifieLe: typeof brut.verifieLe === "string" && brut.verifieLe ? brut.verifieLe : null,
      note: typeof brut.note === "string" && brut.note ? brut.note : null,
    },
  };
}

/**
 * Un réarmement ne doit pas masquer une action manuelle encore signalée : il est
 * refusé tant que Will n'a pas explicitement coché « aucune action manuelle ».
 * Un état illisible est traité comme un signalement à lever (échec fermé).
 */
export function rearmementRefuse(
  action: Source<ActionManuelle>,
  aucuneActionManuelle: boolean,
): string | null {
  if (aucuneActionManuelle) return null;
  if (action.etat === "indisponible") {
    return "État de l’action manuelle indisponible : cochez « aucune action manuelle » pour réarmer.";
  }
  if (action.valeur.signalee === true) {
    return "Une action manuelle est encore signalée : cochez « aucune action manuelle » pour réarmer.";
  }
  return null;
}

export function actionManuelleFraiche(verifieLe: string | null, maintenant: Date): boolean {
  if (verifieLe === null) return false;
  const t = Date.parse(verifieLe);
  if (Number.isNaN(t)) return false;
  const age = maintenant.getTime() - t;
  return age >= 0 && age <= FRAICHEUR_ACTION_MANUELLE_JOURS * 24 * 60 * 60 * 1000;
}

export function lireFauteDoctrinePubliee(brut: unknown): boolean | null {
  if (!estObjet(brut)) return null;
  return typeof brut.publiee === "boolean" ? brut.publiee : null;
}

export interface CohortePorte {
  readonly semaine: Date;
  readonly publies: number | null;
  readonly indexes28j: number | null;
  readonly impressions: number | null;
  readonly derogations: number | null;
}

const ratioPct = (numerateur: number | null, denominateur: number | null): number | null =>
  numerateur !== null && denominateur !== null && denominateur > 0
    ? (numerateur / denominateur) * 100
    : null;

const impressionsParPage = (c: CohortePorte): number | null =>
  c.impressions !== null && c.indexes28j !== null && c.indexes28j > 0
    ? c.impressions / c.indexes28j
    : null;

/**
 * Ce que `PorteCohorte` (Q12) sait déjà alimenter. Les indicateurs absents du
 * modèle restent `null` : Q13 ne les invente pas. Sans Q12, l'écran affiche
 * « indisponible » et le plafond ne monte pas — le comportement prévu.
 */
export function indicateursDepuisCohortes(
  cohortes: ReadonlyArray<CohortePorte>,
  maintenant: Date,
): IndicateursPilotage {
  const triees = [...cohortes].sort((a, b) => b.semaine.getTime() - a.semaine.getTime());
  // § 10.2 : on juge la DERNIÈRE COHORTE ARRIVÉE À 28 JOURS. Une cohorte récente
  // dont `indexes28j` est encore nul n'a pas fini sa fenêtre : elle ne remplace pas
  // la précédente, sinon on refuserait le relèvement pendant quatre semaines.
  // Une valeur `indexes28j` renseignée ne suffit pas : tant que la publication a
  // moins de 28 jours, la fenêtre n'est pas écoulée et la cohorte est ignorée.
  const arrivees28j = triees.filter(
    (c) =>
      c.indexes28j !== null &&
      maintenant.getTime() - c.semaine.getTime() >= FENETRE_COHORTE_28J_JOURS * JOUR_MS,
  );
  const derniere = arrivees28j[0] ?? null;
  const precedente = arrivees28j[1] ?? null;
  const parPage = derniere ? impressionsParPage(derniere) : null;
  const parPagePrecedente = precedente ? impressionsParPage(precedente) : null;
  const evolutionImpressionsParPagePct =
    parPage !== null && parPagePrecedente !== null && parPagePrecedente > 0
      ? ((parPage - parPagePrecedente) / parPagePrecedente) * 100
      : null;

  return {
    ...INDICATEURS_VIDES,
    indexation28jPct: derniere ? ratioPct(derniere.indexes28j, derniere.publies) : null,
    tauxDerogationPct: derniere ? ratioPct(derniere.derogations, derniere.publies) : null,
    evolutionImpressionsParPagePct,
  };
}

export interface VueCoupeCircuit {
  readonly interrupteurActif: boolean;
  readonly etat: Source<EtatCoupeCircuit>;
  readonly actionManuelle: Source<ActionManuelle>;
  readonly indicateurs: IndicateursPilotage;
  /** `null` = config du plafond illisible. */
  readonly plafondActuel: number | null;
  /** `null` = état du coupe-circuit ou plafond illisible : aucune proposition. */
  readonly relevement: ResultatRelevement | null;
}

export function construireVueCoupeCircuit(entree: {
  readonly interrupteurActif: boolean;
  readonly etat: Source<EtatCoupeCircuit>;
  readonly actionManuelle: Source<ActionManuelle>;
  readonly indicateurs: IndicateursPilotage;
  readonly plafondActuel: number | null;
  readonly maintenant: Date;
  readonly pasRelevement?: number | undefined;
}): VueCoupeCircuit {
  const action = entree.actionManuelle;
  const signalee = action.etat === "ok" ? action.valeur.signalee : null;
  const fraiche =
    action.etat === "ok" && actionManuelleFraiche(action.valeur.verifieLe, entree.maintenant);
  const actionPourRelevement = signalee !== null && fraiche ? signalee : null;
  const indicateurs: IndicateursPilotage = {
    ...entree.indicateurs,
    actionManuelleSignalee: signalee,
    actionManuelleOuMessageQualite: actionPourRelevement,
  };
  const relevement =
    entree.etat.etat === "ok" && entree.plafondActuel !== null
      ? evaluerRelevementPlafond({
          indicateurs,
          plafondActuel: entree.plafondActuel,
          coupeCircuitActif: entree.etat.valeur.actif,
          pas: entree.pasRelevement,
        })
      : null;
  return {
    interrupteurActif: entree.interrupteurActif,
    etat: entree.etat,
    actionManuelle: entree.actionManuelle,
    indicateurs,
    plafondActuel: entree.plafondActuel,
    relevement,
  };
}

// ── Orchestration sans E/S (les accès sont injectés) ─────────────────────────

export interface DepsVerificationCoupeCircuit {
  /** `CONTENT_PORTE_QUALITE === "true"`. Éteint : aucune lecture, aucune écriture. */
  readonly actif: boolean;
  readonly lireConfig: (cle: string) => Promise<unknown>;
  readonly ecrireConfig: (cle: string, valeur: unknown, description: string) => Promise<unknown>;
  readonly lireCohortes: () => Promise<ReadonlyArray<CohortePorte>>;
  /**
   * Une SEULE alerte, tous motifs confondus. Les motifs déjà alertés sont filtrés
   * avant. `rearmeLe` fait partie de la clé anti-doublon durable de l'appelant :
   * après un réarmement, le même motif doit pouvoir alerter de nouveau.
   */
  readonly notifier: (
    motifs: ReadonlyArray<CodeMotifCoupe>,
    rearmeLe: string | null,
  ) => Promise<boolean>;
  readonly maintenant: () => Date;
  readonly journal: (message: string, detail?: Record<string, unknown>) => void;
  /**
   * Alerte « vérification impossible » (une source bloquante en erreur). Une seule
   * par passage ; l'appelant la dédoublonne par jour via `jour` (AAAA-MM-JJ UTC).
   */
  readonly notifierIndisponible?: (
    sources: ReadonlyArray<SourceBloquante>,
    jour: string,
  ) => Promise<boolean>;
}

/** Sources dont la lecture en erreur rend la vérification « indisponible ». */
export type SourceBloquante = "faute_doctrine" | "actions_manuelles" | "cohortes";

export type IssueVerificationCoupeCircuit =
  "eteint" | "sans_declenchement" | "declenche" | "indisponible" | "erreur";

export interface ResultatVerificationCoupeCircuit {
  readonly issue: IssueVerificationCoupeCircuit;
  readonly etat: EtatCoupeCircuit | null;
  readonly alertesEnvoyees: ReadonlyArray<CodeMotifCoupe>;
}

/** Évite d'écrire (et de journaliser) chaque semaine un état inchangé. */
function etatsEquivalents(a: EtatCoupeCircuit, b: EtatCoupeCircuit): boolean {
  return (
    a.actif === b.actif &&
    a.depuis === b.depuis &&
    a.derniereVerificationOk === b.derniereVerificationOk &&
    a.motifs.join("|") === b.motifs.join("|") &&
    ORDRE_MOTIFS.every((code) => a.alertes[code] === b.alertes[code])
  );
}

async function revenirAuPlafondPrecedent(deps: DepsVerificationCoupeCircuit): Promise<void> {
  const brut = await deps.lireConfig(CLE_PLAFOND_SECURITE);
  if (!estObjet(brut)) return;
  const precedent = brut.plafondPrecedent;
  if (typeof precedent !== "number" || !Number.isFinite(precedent) || precedent < 0) return;
  const actuel = typeof brut.plafondJour === "number" ? brut.plafondJour : null;
  if (actuel === precedent) return;
  await deps.ecrireConfig(
    CLE_PLAFOND_SECURITE,
    { ...brut, plafondJour: precedent },
    "Porte qualité — retour au plafond précédent (coupe-circuit)",
  );
}

export async function executerVerificationCoupeCircuit(
  deps: DepsVerificationCoupeCircuit,
): Promise<ResultatVerificationCoupeCircuit> {
  if (!deps.actif) return { issue: "eteint", etat: null, alertesEnvoyees: [] };

  let etatLu: Source<EtatCoupeCircuit>;
  try {
    etatLu = lireEtatCoupeCircuit(await deps.lireConfig(CLE_COUPE_CIRCUIT));
  } catch {
    return { issue: "indisponible", etat: null, alertesEnvoyees: [] };
  }
  if (etatLu.etat !== "ok") {
    return { issue: "indisponible", etat: null, alertesEnvoyees: [] };
  }

  try {
    // Une lecture EN ERREUR n'est pas une valeur ABSENTE : absente = null (comportement
    // inchangé), en erreur = indicateur inconnu, signalé plus bas.
    const [actionsLue, fauteLue] = await Promise.allSettled([
      deps.lireConfig(CLE_ACTIONS_MANUELLES),
      deps.lireConfig(CLE_FAUTE_DOCTRINE_PUBLIEE),
    ]);
    const sourcesEnErreur: SourceBloquante[] = [];
    if (actionsLue.status === "rejected") sourcesEnErreur.push("actions_manuelles");
    if (fauteLue.status === "rejected") sourcesEnErreur.push("faute_doctrine");
    const action = lireActionManuelle(actionsLue.status === "fulfilled" ? actionsLue.value : null);
    const fauteBrut = fauteLue.status === "fulfilled" ? fauteLue.value : null;
    let cohortes: ReadonlyArray<CohortePorte> = [];
    try {
      cohortes = await deps.lireCohortes();
    } catch {
      sourcesEnErreur.push("cohortes");
      deps.journal("porte_coupe_circuit_cohortes_indisponibles");
    }

    const maintenant = deps.maintenant();
    const indicateurs: IndicateursPilotage = {
      ...indicateursDepuisCohortes(cohortes, maintenant),
      actionManuelleSignalee: action.etat === "ok" ? action.valeur.signalee : null,
      fauteDoctrinePubliee:
        fauteLue.status === "fulfilled" ? lireFauteDoctrinePubliee(fauteBrut) : null,
    };
    const resultat = evaluerCoupeCircuit(indicateurs);
    const fusionne = fusionnerEvaluation(etatLu.valeur, resultat, maintenant);

    // Un déclenchement constaté sur les sources lisibles garde la priorité. Sinon,
    // une source bloquante en erreur : on ne peut PAS dire « tout va bien ».
    if (!resultat.declenche && sourcesEnErreur.length > 0) {
      deps.journal("porte_coupe_circuit_verification_indisponible", { sources: sourcesEnErreur });
      try {
        await deps.notifierIndisponible?.(sourcesEnErreur, maintenant.toISOString().slice(0, 10));
      } catch {
        deps.journal("porte_coupe_circuit_alerte_indisponible_echec");
      }
      return { issue: "indisponible", etat: null, alertesEnvoyees: [] };
    }
    const verifieOk: Partial<EtatCoupeCircuit> =
      sourcesEnErreur.length === 0 ? { derniereVerificationOk: maintenant.toISOString() } : {};

    if (!resultat.declenche) {
      const etatOk: EtatCoupeCircuit = { ...fusionne, ...verifieOk };
      if (!etatsEquivalents(etatLu.valeur, etatOk)) {
        await deps.ecrireConfig(
          CLE_COUPE_CIRCUIT,
          etatOk,
          "Porte qualité — dernière vérification du coupe-circuit réussie",
        );
      }
      return { issue: "sans_declenchement", etat: etatOk, alertesEnvoyees: [] };
    }

    const aAlerter = motifsAAlerter(fusionne.motifs, fusionne.alertes, maintenant);
    let alerteEnvoyee = false;
    if (aAlerter.length > 0) {
      try {
        alerteEnvoyee = await deps.notifier(aAlerter, fusionne.rearmeLe);
      } catch {
        alerteEnvoyee = false;
      }
    }
    const alertes: Partial<Record<CodeMotifCoupe, string>> = { ...fusionne.alertes };
    if (alerteEnvoyee) {
      const maintenantIso = maintenant.toISOString();
      for (const code of aAlerter) alertes[code] = maintenantIso;
    }
    const nouvelEtat: EtatCoupeCircuit = { ...fusionne, ...verifieOk, alertes };

    if (!etatsEquivalents(etatLu.valeur, nouvelEtat)) {
      await deps.ecrireConfig(
        CLE_COUPE_CIRCUIT,
        nouvelEtat,
        "Porte qualité — coupe-circuit déclenché",
      );
    }
    try {
      await revenirAuPlafondPrecedent(deps);
    } catch {
      deps.journal("porte_coupe_circuit_plafond_precedent_echec");
    }
    deps.journal("porte_coupe_circuit_declenche", {
      motifs: nouvelEtat.motifs,
      alerte: alerteEnvoyee ? aAlerter : [],
    });
    return {
      issue: "declenche",
      etat: nouvelEtat,
      alertesEnvoyees: alerteEnvoyee ? aAlerter : [],
    };
  } catch (e) {
    deps.journal("porte_coupe_circuit_erreur", {
      message: e instanceof Error ? e.message : "erreur inconnue",
    });
    return { issue: "erreur", etat: null, alertesEnvoyees: [] };
  }
}
