/**
 * Garde de contresignature, volet Kbis (lot 39, PR 3) — fonctions PURES, sans import serveur.
 *
 * Règle de fer (ordre de Will, 07/10) : AUCUN contrat d'apporteur sans SIREN actif. Deux voies
 * seulement remplacent la réponse du registre, et dans les deux la case Kbis est cochée :
 *  1. registre INDISPONIBLE (panne, 429) : Kbis jugé conforme + case Kbis ;
 *  2. registre pas à jour (introuvable, indisponible ou entreprise cessée ; décision de Will,
 *     04/12) : un justificatif d'immatriculation jugé « Conforme » il y a 90 jours au plus
 *     (`preuve-immatriculation.ts`) + la case Kbis ci-dessous + la case du nom. La pièce n'est
 *     pas liée au SIREN : un changement de SIREN la repasse « déposée » (donnees.ts).
 * Jamais levés : un SIREN absent ou invalide, le SIREN d'Axion, une admission refusée (étranger,
 * NAF exclu) ; un établissement fermé ne passe que par la voie 2. Table de vérité : plan §4.3.
 */

import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

import type { ResultatRegistre } from "@/server/registre-entreprises/annuaire";

import { jugerAdmission, LIBELLE_REFUS_ADMISSION, sirenValide } from "./regles";

/** État de la pièce « immatriculation » COURANTE du dossier. */
export type EtatPieceKbis = "aucune" | "deposee" | "conforme" | "a_retransmettre";

/** Ce qui retient la contresignature, côté Kbis (sert au motif et à l'encart de la fiche). */
export type MotifKbis = "non_recu" | "a_juger" | "a_retransmettre" | "case_a_cocher";

/** Libellé de la case, tel qu'affiché : la trace reprend exactement ce que Williams a coché. */
export const LIBELLE_CASE_KBIS =
  "J'ai vérifié sur le justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) : même SIREN que le dossier, dénomination, entreprise en activité, document de moins de 3 mois, et la personne qui signe y figure (pour une société : Kbis ou extrait RNE, qui listent les dirigeants)";

export const BLOCAGE_SIREN_ABSENT =
  "SIREN à vérifier : absent ou invalide. Cliquez d'abord « À compléter » (avec une note qui demande le bon numéro) : l'apporteur le corrige à l'étape 2 de son dossier, puis signe à nouveau.";
export const BLOCAGE_SIREN_AXION =
  "SIREN à vérifier : c'est celui d'Axion-IA.com. Un contrat d'apporteur ne se contresigne pas avec la Société elle-même : cliquez « À compléter » pour demander le numéro de l'apporteur.";

const frDate = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

/** État de la pièce courante `immatriculation` parmi les pièces du dossier. */
export function etatPieceKbis(
  pieces: ReadonlyArray<{ type: string; statut: string }> | null | undefined,
): EtatPieceKbis {
  const p = (pieces ?? []).find((x) => x.type === "immatriculation");
  if (!p) return "aucune";
  if (p.statut === "conforme") return "conforme";
  if (p.statut === "a_retransmettre") return "a_retransmettre";
  return "deposee";
}

/** Motifs affichés à Williams quand le registre est muet et que le Kbis ne suffit pas encore. */
export function libelleMotifKbis(motif: MotifKbis, demandeLe?: Date | null): string {
  switch (motif) {
    case "non_recu":
      return demandeLe === undefined
        ? "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu : le registre public ne confirme pas ce SIREN, l'apporteur doit déposer ce justificatif."
        : demandeLe === null
          ? "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu : la demande n'est pas encore partie."
          : `Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu : la demande est partie le ${frDate(demandeLe)}.`;
    case "a_juger":
      return "Justificatif d'immatriculation reçu : jugez-le dans « Pièces » avant de contresigner.";
    case "a_retransmettre":
      return "Justificatif d'immatriculation à retransmettre : l'apporteur doit en déposer un nouveau.";
    case "case_a_cocher":
      return `Cochez « ${LIBELLE_CASE_KBIS} » avant de contresigner.`;
  }
}

export interface VerdictKbis {
  /** Message pour Williams, ou `null` : la contresignature est autorisée. */
  blocage: string | null;
  /** Registre répondu et admis : marqueur « registre muet » et raison à retirer, plus de Kbis exigé. */
  leverMarqueur: boolean;
  /** Registre muet : le Kbis est exigé. */
  registreMuet: boolean;
  /** Pourquoi le Kbis retient encore (registre muet seulement). */
  motifKbis: MotifKbis | null;
  /** Autorisé SUR Kbis (registre muet, conforme, case cochée) : à tracer au journal. */
  surKbis: boolean;
}

const SANS_KBIS = {
  leverMarqueur: false,
  registreMuet: false,
  motifKbis: null,
  surKbis: false,
} as const;

/**
 * Le verdict. `registre` est `null` quand il n'a pas été interrogé (SIREN absent, invalide ou
 * d'Axion : refus sans appel réseau). Ni `kbis` ni `kbisVerifie` ne sont lus avant que le
 * registre ne soit déclaré muet : le Kbis n'est jamais une dérogation aux refus.
 */
export function verdictRegistreKbis(e: {
  siren: string | null;
  siret?: string | null;
  registre: ResultatRegistre | null;
  kbis: EtatPieceKbis;
  kbisVerifie: boolean;
  demandeLe?: Date | null | undefined;
  /** Le marqueur « registre indisponible » est posé : seul cas où un Kbis peut remplacer le registre. */
  kbisExige?: boolean;
}): VerdictKbis {
  const refus = (blocage: string): VerdictKbis => ({ blocage, ...SANS_KBIS });
  if (!e.siren || !sirenValide(e.siren)) return refus(BLOCAGE_SIREN_ABSENT);
  if (e.siren === IDENTITE_LEGALE.siren) return refus(BLOCAGE_SIREN_AXION);
  const r = e.registre;
  // Non interrogé alors que le SIREN est valide : on ne devine jamais, refus (le serveur appelle toujours).
  if (!r) return refus("SIREN à vérifier : le registre public n'a pas été consulté. Réessayez.");
  if (!r.ok) {
    // Le registre juge le numéro invalide : un refus, pas un registre muet (aucun Kbis n'y change rien).
    if (r.raison === "siren_invalide") return refus(BLOCAGE_SIREN_ABSENT);
    // Règle de fer : le Kbis ne lève QUE « indisponible », et seulement s'il est exigé (marqueur).
    // « Introuvable », ou une panne sans marqueur : refus simple, Kbis ou pas.
    if (e.kbisExige !== true || r.raison !== "indisponible") {
      return refus(
        r.raison === "indisponible"
          ? "SIREN à vérifier : le registre public ne répond pas pour l'instant. Réessayez dans quelques minutes."
          : "SIREN à vérifier : introuvable au registre public, le contrat ne peut pas être contresigné. Une micro-entreprise toute neuve peut ne pas encore y être publiée : réessayez dans quelques jours.",
      );
    }
    if (e.kbis === "conforme" && e.kbisVerifie) {
      return {
        blocage: null,
        leverMarqueur: false,
        registreMuet: true,
        motifKbis: null,
        surKbis: true,
      };
    }
    const motif: MotifKbis =
      e.kbis === "aucune"
        ? "non_recu"
        : e.kbis === "deposee"
          ? "a_juger"
          : e.kbis === "a_retransmettre"
            ? "a_retransmettre"
            : "case_a_cocher";
    return {
      blocage: libelleMotifKbis(motif, e.demandeLe),
      leverMarqueur: false,
      registreMuet: true,
      motifKbis: motif,
      surKbis: false,
    };
  }
  // Le registre répond : c'est LUI qui juge, le Kbis ne change rien (dans un sens comme dans l'autre).
  if (!r.entreprise.active)
    return refus(
      e.siret
        ? "SIRET à vérifier : l'entreprise ou cet établissement est fermé au registre public. Le contrat ne peut pas être contresigné."
        : "SIREN à vérifier : l'entreprise est cessée au registre public. Le contrat ne peut pas être contresigné.",
    );
  const admission = jugerAdmission({ ...r.entreprise });
  if (!admission.ok) return refus(LIBELLE_REFUS_ADMISSION[admission.motif]);
  return {
    blocage: null,
    leverMarqueur: true,
    registreMuet: false,
    motifKbis: null,
    surKbis: false,
  };
}
