/**
 * Pièces jointes de l'historique des e-mails d'un apporteur : d'un NOM de fichier (le seul
 * souvenir gardé par le journal) à un lien « Ouvrir », quand la console sait encore l'ouvrir.
 *
 * Module PUR : aucun accès base ni stockage. Il ne contrôle pas l'accès, il le REFLÈTE : un lien
 * n'est rendu que si le rôle passerait la garde de la route visée (contrat : lecture du dossier ;
 * documents envoyés : droit « contresigner »). Un bouton qui mènerait à un refus n'est pas montré.
 */

import { PIECE_AVENANT_PAR_NOM } from "./avenant/noms-pieces";
import {
  DOCUMENTS_ANNEXES,
  NOM_CONTRAT_APPORTEUR,
  NOM_CONTRAT_SIGNE,
  memeFichierJoint,
} from "./documents-joints";

export type PieceJointeLien =
  | { etat: "lien"; href: string }
  /** La console ne garde pas ce fichier (ou plus). */
  | { etat: "non-conservee" }
  /** Le fichier existe, mais ce rôle n'a pas le droit de l'ouvrir. */
  | { etat: "reserve" };

export interface ContexteLienPiece {
  /** `/fr/<adminPrefix>` */
  base: string;
  apporteurId: string;
  /** Même droit que la route du contrat (`peutLireContratEtPiecesApporteur`). */
  peutOuvrirContrat: boolean;
  /** Même droit que la route des documents envoyés (`peutEngager(..., "contresigner")`). */
  peutOuvrirDocuments: boolean;
}

export function lienPieceJointe(nomFichier: string, c: ContexteLienPiece): PieceJointeLien {
  const contrat = memeFichierJoint(nomFichier, NOM_CONTRAT_SIGNE)
    ? "signe"
    : memeFichierJoint(nomFichier, NOM_CONTRAT_APPORTEUR)
      ? "apporteur"
      : null;
  if (contrat) {
    return c.peutOuvrirContrat
      ? { etat: "lien", href: `${c.base}/apporteurs/${c.apporteurId}/contrat?quel=${contrat}` }
      : { etat: "reserve" };
  }
  const pieceAvenant = PIECE_AVENANT_PAR_NOM[nomFichier];
  if (pieceAvenant) {
    // Même garde que la route `avenant/pdf` : droit « contresigner ». La route ne lit que
    // l'avenant de l'apporteur de l'URL : jamais la pièce d'un autre.
    return c.peutOuvrirDocuments
      ? {
          etat: "lien",
          href: `${c.base}/apporteurs/${c.apporteurId}/avenant/pdf?quel=${pieceAvenant}`,
        }
      : { etat: "reserve" };
  }
  const annexe = DOCUMENTS_ANNEXES.find((d) => memeFichierJoint(nomFichier, d.nomFichier));
  if (annexe) {
    return c.peutOuvrirDocuments
      ? { etat: "lien", href: `${c.base}/apporteurs/documents/${annexe.id}` }
      : { etat: "reserve" };
  }
  return { etat: "non-conservee" };
}
