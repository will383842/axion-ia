// Les mots de l'écran « origine des ventes ». Une valeur inconnue s'affiche « À vérifier ».
import type { MotifEcart } from "@/features/apporteurs-reseau/actions-origine-console";

import type { Raison } from "./lecture";

const ORIGINES: Readonly<Record<string, string>> = {
  trouvee_par_apporteur: "Trouvée par l'apporteur",
  trouvee_par_axion: "Trouvée par Axion-IA.com",
};

export const libelleOrigine = (o: string): string =>
  Object.hasOwn(ORIGINES, o) ? ORIGINES[o]! : "À vérifier";

export const RAISONS: Readonly<Record<Raison, string>> = {
  formation_declaree: "Formation déclarée par l'apporteur : aucune origine n'est posée d'office",
  activite_a_classer:
    "Vente déclarée par l'apporteur, activité à classer : aucune origine n'est posée d'office",
  valeur_inconnue: "Valeur enregistrée non reconnue",
  deuxieme_commande: "Nouvelle commande d'une entreprise déjà cliente",
  sans_entreprise: "Journée sans entreprise déclarée",
  sans_devis: "Facture sans devis",
  case_non_cochee: "Une ligne parle d'une Journée IA, mais la case du devis n'est pas cochée",
  lignes_illisibles: "Lignes de la vente illisibles",
  reprise: "Posée par la reprise, personne ne l'a vérifiée",
  jamais_confirmee: "Jamais confirmée",
};

export const EVENEMENTS: Readonly<Record<string, string>> = {
  pose: "Posée",
  correction: "Corrigée",
  reprise: "Reprise de l'existant",
};

/** Une correction qui garde la même valeur est une confirmation. */
export const libelleEvenement = (e: string, avant: string | null, apres: string | null): string =>
  e === "correction" && avant === apres ? "Confirmée" : (EVENEMENTS[e] ?? "Modifiée");

export const PRIME_A_VERIFIER =
  "La période de création des primes est terminée : vérifiez si une prime est due.";

export const MOTIFS_ECART: Readonly<Record<MotifEcart, string>> = {
  origine_axion: "Vente trouvée par Axion-IA.com",
  meme_siren: "Achat de l'apporteur pour sa propre entreprise (même SIREN)",
  case_non_cochee: "Case « Journée IA » non cochée sur le devis",
  sans_devis: "Facture sans devis",
  hors_delai_ou_impayee: "Hors des dates ou pas entièrement payée",
  prix_ou_remboursement: "Prix sous le minimum, ou remboursement",
};

export const dateFr = (iso: string): string => iso.split("-").reverse().join("/");
