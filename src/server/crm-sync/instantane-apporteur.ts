/**
 * La PHOTO d'un apporteur CONTRESIGNÉ, telle que la console l'enverra au CRM
 * (lot V2-23). Module PUR : aucune lecture, aucune écriture, aucun réseau, aucun
 * client Prisma. Seul appelant : `reseau-apporteur.ts` (V2-24).
 *
 * Six clés FERMÉES, construites champ par champ, jamais par recopie d'un objet :
 * aucun nom, e-mail, téléphone, IBAN, SIREN ni montant ne peut partir.
 *
 * Trois règles sont recopiées d'ailleurs ; les tests vérifient l'égalité avec
 * l'original :
 *   - `jourParis` (`./instantane-dossier`, par `./exclusions`) : l'importer tirerait
 *     le client Prisma ;
 *   - la veille de l'article 11.1 (`dernierJourDuContrat`, `apporteurs-reseau/resiliation`) :
 *     idem ;
 *   - `estSociete` (`apporteurs-reseau/signature-regles`) : l'importer mène, par un import
 *     de type, à `contrat-pdf`, qui importe `server-only` (le worker ne le résout pas).
 */

import { createHash } from "node:crypto";

import { estStatutJuridique } from "@/lib/statut-juridique";

export const CLES_RESEAU = [
  "reference_externe",
  "type",
  "statut",
  "contrat_signe_le",
  "contrat_fin_le",
  "emis_le",
] as const;

/** Les seules colonnes lues de `ApporteurReseau`. */
export const SELECT_APPORTEUR = {
  id: true,
  statut: true,
  signeParSocieteAt: true,
  resilieAt: true,
  statutJuridique: true,
} as const;

/** Les seules colonnes lues de `ApporteurResiliation`. */
export const SELECT_RESILIATION = {
  apporteurId: true,
  fondement: true,
  effetLe: true,
  executeeAt: true,
} as const;

export interface LigneApporteur {
  id: string;
  statut: string;
  signeParSocieteAt: Date | null;
  resilieAt: Date | null;
  statutJuridique: string | null;
}

export interface LigneResiliation {
  apporteurId: string;
  fondement: string;
  effetLe: Date;
  executeeAt: Date | null;
}

/** La photo sans `emis_le`, ajouté à l'émission par `corpsReseau`. */
export interface PhotoApporteur {
  reference_externe: string;
  type: "particulier" | "societe";
  statut: "actif" | "suspendu" | "termine";
  contrat_signe_le: string;
  contrat_fin_le: string | null;
}

export type MotifRefus =
  | "pas_contresigne"
  | "statut_incoherent"
  | "reference_invalide"
  | "forme_juridique_absente"
  | "forme_juridique_inconnue"
  | "resiliation_d_un_autre"
  | "resilie_sans_date"
  | "date_illisible"
  | "fin_avant_signature";

export type ResultatPhoto = { ok: true; photo: PhotoApporteur } | { ok: false; motif: MotifRefus };

const REFERENCE = /^[A-Za-z0-9_:-]{8,128}$/;

/** `Y-m-d` à Paris, ou `null` si la date est illisible. Exportée pour le test d'égalité. */
export function jourParis(d: Date): string | null {
  return Number.isNaN(d.getTime())
    ? null
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

/** Copie d'`estSociete` : société (SAS, SARL…) et non entrepreneur individuel. */
function estSociete(statut: string): boolean {
  return statut !== "micro_entrepreneur" && statut !== "entrepreneur_individuel";
}

function veille(jour: string): string {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 1, j! - 1)).toISOString().slice(0, 10);
}

const refus = (motif: MotifRefus): ResultatPhoto => ({ ok: false, motif });

/**
 * `ecarte` : la personne a demandé l'effacement. Un contrat encore en cours part alors
 * « suspendu » ; un contrat résilié reste « termine ».
 */
export function photoApporteur(
  ligne: LigneApporteur,
  resiliation: LigneResiliation | null,
  ecarte: boolean,
): ResultatPhoto {
  if (!ligne.signeParSocieteAt) return refus("pas_contresigne");
  if (ligne.statut !== "signe" && ligne.statut !== "resilie") return refus("statut_incoherent");

  const reference = `site:apporteur:${ligne.id}`;
  if (!REFERENCE.test(reference)) return refus("reference_invalide");

  const forme = ligne.statutJuridique;
  if (!forme) return refus("forme_juridique_absente");
  if (!estStatutJuridique(forme)) return refus("forme_juridique_inconnue");

  if (resiliation && resiliation.apporteurId !== ligne.id) return refus("resiliation_d_un_autre");

  const resilie = ligne.statut === "resilie";
  if (resilie && !ligne.resilieAt) return refus("resilie_sans_date");
  // Un contrat encore « signe » mais dont la résiliation est déjà exécutée, ou daté comme
  // résilié sans aucune résiliation : on ne devine pas qu'il est actif.
  if (!resilie && (resiliation ? resiliation.executeeAt : ligne.resilieAt))
    return refus("statut_incoherent");

  const signeLe = jourParis(ligne.signeParSocieteAt);
  if (!signeLe) return refus("date_illisible");

  // Date d'effet : `resilieAt` une fois résilié ; `effetLe` pendant une résiliation en cours.
  const effet = resilie
    ? ligne.resilieAt
    : resiliation && !resiliation.executeeAt
      ? resiliation.effetLe
      : null;
  let finLe: string | null = null;
  if (effet) {
    const jour = jourParis(effet);
    if (!jour) return refus("date_illisible");
    // 11.1 (préavis) : dernier jour = veille de l'effet. Sinon, le jour de l'effet.
    finLe = resiliation?.fondement === "11.1" ? veille(jour) : jour;
    if (finLe < signeLe) return refus("fin_avant_signature");
  }

  return {
    ok: true,
    photo: {
      reference_externe: reference,
      type: estSociete(forme) ? "societe" : "particulier",
      statut: resilie ? "termine" : ecarte ? "suspendu" : "actif",
      contrat_signe_le: signeLe,
      contrat_fin_le: finLe,
    },
  };
}

/**
 * La DERNIÈRE photo d'un apporteur déjà transmis qui n'est plus candidat (V2-24, par exemple
 * passé en « refuse » par un effacement) : statut « termine ». La fin n'est datée que par une
 * date sûre (`resilieAt`) ; sinon `null`. Sans contresignature ou forme juridique connue : refus.
 */
export function photoRetiree(
  ligne: LigneApporteur,
  resiliation: LigneResiliation | null,
): ResultatPhoto {
  if (!ligne.signeParSocieteAt) return refus("pas_contresigne");
  const reference = `site:apporteur:${ligne.id}`;
  if (!REFERENCE.test(reference)) return refus("reference_invalide");
  const forme = ligne.statutJuridique;
  if (!forme) return refus("forme_juridique_absente");
  if (!estStatutJuridique(forme)) return refus("forme_juridique_inconnue");
  const signeLe = jourParis(ligne.signeParSocieteAt);
  if (!signeLe) return refus("date_illisible");

  let finLe: string | null = null;
  const jour = ligne.resilieAt ? jourParis(ligne.resilieAt) : null;
  if (jour) {
    const propre = resiliation?.apporteurId === ligne.id ? resiliation : null;
    const fin = propre?.fondement === "11.1" ? veille(jour) : jour;
    if (fin >= signeLe) finLe = fin;
  }

  return {
    ok: true,
    photo: {
      reference_externe: reference,
      type: estSociete(forme) ? "societe" : "particulier",
      statut: "termine",
      contrat_signe_le: signeLe,
      contrat_fin_le: finLe,
    },
  };
}

/** Empreinte du contenu : les cinq clés dans un ordre fixe, SANS `emis_le`. */
export function empreintePhoto(photo: PhotoApporteur): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        photo.reference_externe,
        photo.type,
        photo.statut,
        photo.contrat_signe_le,
        photo.contrat_fin_le,
      ]),
      "utf8",
    )
    .digest("hex");
}

/** La chaîne EXACTE à signer puis à envoyer. */
export function corpsReseau(photo: PhotoApporteur, emisLe: Date): string {
  return JSON.stringify({
    reference_externe: photo.reference_externe,
    type: photo.type,
    statut: photo.statut,
    contrat_signe_le: photo.contrat_signe_le,
    contrat_fin_le: photo.contrat_fin_le,
    emis_le: emisLe.toISOString(),
  });
}
