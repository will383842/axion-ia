/**
 * Affichage de l'espace stagiaire (REFONTE-514) : noms des pièces et dates.
 * Module PUR (aucun code serveur) : lu par les écrans actuels et v2027.
 */
import { memeJourLocal } from "@/lib/relances/campagne";
import { LIBELLES_TYPE_DOCUMENT } from "@/server/qualiopi/documents/libelles-type-document";

/** Le repli : jamais un nom technique à l'écran. */
const SANS_NOM = "Document";

/** Libellés du portail volontairement différents de ceux du registre : le stagiaire suit une « formation ». */
const PROPRES_AU_PORTAIL: Readonly<Record<string, string>> = {
  programme: "Programme de la formation",
  livret_accueil: "Livret d’accueil",
  attestation: "Attestation de formation",
  attestation_partielle: "Attestation de suivi partiel",
};

const lire = (table: Readonly<Record<string, string>>, cle: string): string | undefined =>
  Object.hasOwn(table, cle) ? table[cle] : undefined;

/** Nom d'une pièce remise au stagiaire (attestation, certificat, document de la formation). */
export function libellePiece(type: string): string {
  return lire(PROPRES_AU_PORTAIL, type) ?? lire(LIBELLES_TYPE_DOCUMENT, type) ?? SANS_NOM;
}

const SUPPORTS: Readonly<Record<string, string>> = {
  livret_stagiaire: "Livret du stagiaire",
  memo: "Mémo",
  exercices: "Exercices",
  slides_stagiaire: "Support de présentation",
};

export function libelleSupport(type: string): string {
  return lire(SUPPORTS, type) ?? SANS_NOM;
}

const JOUR = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

/** « Le 28 janvier 2027 » ou « Du 28 janvier 2027 au 29 janvier 2027 » ; les jours sont ceux de Paris. */
export function plageFormation(debut: Date, fin: Date | null): string {
  if (!fin || memeJourLocal(debut, fin, "Europe/Paris")) return `Le ${JOUR.format(debut)}`;
  return `Du ${JOUR.format(debut)} au ${JOUR.format(fin)}`;
}
