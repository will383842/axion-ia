// Aperçus d'un challenge dans la console : ce que verra l'apporteur, AVANT toute validation.
// Pur : aucune base, aucune horloge, aucun envoi. Les phrases viennent de `phrasesDeLEncart`, la
// même fonction que l'encart de l'espace et l'e-mail d'annonce : les trois ne peuvent pas diverger.

import type { VueEncartChallenge } from "./challenge-donnees";
import { phrasesDeLEncart, type EtatListe } from "./challenge-regles";

/** L'apporteur FICTIF des aperçus : aucune donnée réelle, aucun lien personnel. */
export const APPORTEUR_FICTIF = { prenom: "Camille" } as const;

/** Lien posé dans l'e-mail d'aperçu : inerte, il ne mène vers aucun espace. */
export const LIEN_ESPACE_APERCU = "https://exemple.invalid/lien-de-demonstration";

export type EtatCarte = EtatListe | "en_attente";

export const LIBELLE_ETAT_CARTE: Record<EtatCarte, string> = {
  brouillon: "Brouillon",
  en_attente: "En attente de validation",
  a_venir: "Publié · à venir",
  en_cours: "Publié · en cours",
  passe: "Terminé",
  archive: "Archivé",
};

/** Un brouillon dont la date limite de paiement est posée est prêt à être validé. */
export function etatCarte(
  etat: EtatListe,
  c: { paiementJusquAu: string | null | undefined },
): EtatCarte {
  return etat === "brouillon" && c.paiementJusquAu ? "en_attente" : etat;
}

/** Charge de l'e-mail d'annonce de l'aperçu : même règle que celle qui partirait au worker. */
export function chargeEmailApercu(vue: VueEncartChallenge): Record<string, unknown> {
  const p = phrasesDeLEncart(vue);
  return {
    prenom: APPORTEUR_FICTIF.prenom,
    titre: vue.titre,
    regle: p.principale,
    rassurance: p.rassurance,
    lienEspace: LIEN_ESPACE_APERCU,
  };
}

/**
 * Le récapitulatif en une ligne, sous les aperçus : ce que fera le geste, sans rien faire.
 * `nb` null = nombre illisible.
 */
export function recapitulatif(p: {
  statut: "brouillon" | "publie" | "archive";
  nb: number | null;
  annonceActive: boolean;
  annonceDecision: string | null;
}): string {
  const pour =
    p.nb === null ? "les apporteurs sous contrat" : `${p.nb} apporteur${p.nb > 1 ? "s" : ""}`;
  if (p.statut === "archive") return "Archivé : plus visible des apporteurs.";
  if (p.statut === "publie") {
    return p.annonceDecision === "envoyee"
      ? `Publié pour ${pour}, e-mail d'annonce décidé.`
      : `Publié pour ${pour}, e-mail d'annonce non envoyé.`;
  }
  return p.annonceActive
    ? `Publier : visible de ${pour}, e-mail d'annonce envoyé une seule fois.`
    : `Publier : visible de ${pour}, aucun e-mail d'annonce.`;
}
