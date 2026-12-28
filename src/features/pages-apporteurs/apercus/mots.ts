/**
 * Les mots des aperçus et des blocs communs de la nouvelle trame (plan envie-2027, § 2 et § 3). Aucun composant ne
 * les retape. Personne et données fictives. Module pur.
 */
import type { ChiffresPages } from "../chiffres";

/** À `false`, la carte de visite disparaît des aperçus, du montage et des textes contrôlés (décision D4). */
export const APERCU_CARTE_AFFICHE: boolean = false;

/** Le nom déjà imprimé sur les miniatures des fiches : ne pas en changer. */
export const PERSONNE_FICTIVE = {
  prenom: "Camille",
  nom: "Exemple",
  initiales: "CE",
  ville: "Nantes",
  adresse: "axion-ia.com/fr/equipe/camille-nantes",
} as const;

export const MARQUE = "Axion-IA.com";
export const MENTION_EXEMPLE = "Exemple. Personne et données fictives.";

export function PASTILLES(c: ChiffresPages): readonly string[] {
  return [
    ...(c.affiches
      ? [
          `${c.commission}\u00a0HT par Journée IA payée`,
          `${c.taux} des frais de mise en service payés`,
        ]
      : ["Une commission sur chaque Journée IA payée"]),
    "Sans frais d'entrée ni exclusivité",
  ];
}

export const SOUS_BOUTON = "Un échange pour tout comprendre. Rien à signer ce jour-là.";
export const LIGNE_LIEU = "Partout en France · premier rendez-vous en ligne";
export const REASSURANCES = [
  "Sans frais d'entrée",
  "Sans exclusivité",
  "Rien à signer ce jour-là",
] as const;

/** Espace personnel : le menu (le premier est la rubrique ouverte). */
export const MENU_ESPACE = [
  "Accueil",
  "Ma page web",
  "Mes entreprises",
  "Mes supports",
  "Mes commissions",
  "Mon compte",
] as const;
export const SALUT = "Bonjour";
export const QUESTION_ESPACE = "Que voulez-vous faire ?";
export const TUILES = {
  declarer: "Déclarer une entreprise",
  fiche: "Remettre une fiche à un client",
  commander: "Commander mes cartes et fiches",
  commissions: "Voir mes commissions",
} as const;

/** Page web : les libellés des écrans en ligne. */
export const TITRE_PAGE_WEB = `${PERSONNE_FICTIVE.prenom}, collaboratrice ${MARQUE} à ${PERSONNE_FICTIVE.ville}`;
export const ECRIRE = `Écrire à ${PERSONNE_FICTIVE.prenom}`;

/** Carte de visite. */
export const NOM_CARTE = `${PERSONNE_FICTIVE.prenom} ${PERSONNE_FICTIVE.nom}`;
export const ROLE_CARTE = `Collaboratrice ${MARQUE}`;
export const SIGNATURE_CARTE = {
  debut: "Transformez votre entreprise",
  accent: "par l'IA",
} as const;
export const PASTILLE_CARTE = "Ma page web";

/** Tous les mots dessinés dans les aperçus, pour `textes.ts`. */
export function motsDesApercus(carte: boolean = APERCU_CARTE_AFFICHE): string[] {
  const tuiles = [TUILES.declarer, TUILES.fiche, ...(carte ? [TUILES.commander] : [])];
  return [
    MARQUE,
    ...MENU_ESPACE,
    `${SALUT} ${PERSONNE_FICTIVE.prenom}`,
    QUESTION_ESPACE,
    ...tuiles,
    TUILES.commissions,
    PERSONNE_FICTIVE.adresse,
    PERSONNE_FICTIVE.initiales,
    TITRE_PAGE_WEB,
    ECRIRE,
    ...(carte
      ? [
          NOM_CARTE,
          ROLE_CARTE,
          `${SIGNATURE_CARTE.debut} ${SIGNATURE_CARTE.accent}`,
          PASTILLE_CARTE,
        ]
      : []),
  ];
}

export const MOTS_DES_APERCUS: readonly string[] = motsDesApercus();
