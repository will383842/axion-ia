/**
 * Récapitulatif de la famille « alertes » (lot E7) : extrait de la charge DÉJÀ envoyée, valeurs telles que
 * l'émetteur les a posées (rognées, jamais recalculées, jamais reformatées). Une valeur absente ou vide n'écrit
 * pas de ligne : rien n'est inventé.
 *
 * Seuls quatre gabarits portent des faits assez structurés pour une carte ; les trois autres (alerte Qualiopi,
 * devis à contresigner, récap du matin) gardent leur corps seul, sans doublon.
 *
 * ⛔ AUCUNE donnée personnelle de plus que le corps du gabarit : le questionnaire ne porte ni réponse ni nom de
 * la personne qui répond ; la déclaration d'apporteur ne porte rien sur la personne rencontrée.
 *
 * Module PUR.
 */
import type { LigneRecap } from "../blocs";

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Intitulé commun de la carte (maquette 07). */
export const TITRE_RECAP_ALERTE = "La demande";

const ligne = (cle: string, valeur: string): readonly LigneRecap[] =>
  valeur === "" ? [] : [{ cle, valeur }];

/** Lignes de la carte pour un gabarit d'alerte ; vide si le gabarit n'en porte pas. */
export function lignesRecapAlerte(
  nom: string,
  payload: Readonly<Record<string, unknown>>,
): readonly LigneRecap[] {
  switch (nom) {
    case "alerte-demande-client":
      return [
        ...ligne("Nom", texte(payload["nom"])),
        ...ligne("Reçu le", texte(payload["recuLe"])),
      ];
    case "candidature-commercial-recap":
      return [
        ...ligne("Candidat", `${texte(payload["prenom"])} ${texte(payload["nom"])}`.trim()),
        ...ligne("Ville", texte(payload["ville"])),
      ];
    case "questionnaire-reponses-recues":
      return [
        ...ligne("Client", texte(payload["client"])),
        ...ligne("Projet", texte(payload["projet"])),
      ];
    case "apporteur-declaration-recue":
      return [
        ...ligne("Entreprise", texte(payload["entreprise"])),
        ...ligne("Apporteur", texte(payload["apporteur"])),
      ];
    default:
      return [];
  }
}
