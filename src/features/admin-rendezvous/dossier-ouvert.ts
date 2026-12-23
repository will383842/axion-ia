// « Non retenu » / « Sans suite » refusé tant qu'un dossier d'apporteur est ouvert (2026-12-07).
//
// Un contrat ouvert se ferme depuis la fiche apporteur, par une personne : jamais en effet de bord
// d'un classement. « Ouvert » = un dossier existe et n'est NI refusé NI résilié (dossier_en_cours,
// a_completer, a_verifier, signe). Lecture seule (`creer: false`) : rien n'est ouvert ni écrit.
// Aucune dépendance Next : utilisable depuis plusieurs fichiers « use server ».

import { ouvrirDossierDepuisCandidature } from "@/features/apporteurs-reseau/donnees";

export const REFUS_DOSSIER_OUVERT =
  "Un contrat est déjà ouvert pour cette personne : fermez d'abord le dossier depuis sa fiche apporteur.";

/** Le message de refus si un dossier est ouvert pour cette fiche, sinon `null`. */
export async function refusSiDossierOuvert(ficheId: string): Promise<string | null> {
  const dossier = await ouvrirDossierDepuisCandidature(ficheId, { creer: false });
  if (!dossier.ok) return null;
  return dossier.statut === "refuse" || dossier.statut === "resilie" ? null : REFUS_DOSSIER_OUVERT;
}
