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
export const MENTION_EXEMPLE = "Aperçu du nouvel espace. Personne et données fictives.";

/** Les deux grandes étiquettes du haut de page : le chiffre en très grand, la condition dessous. */
export function etiquettes(c: ChiffresPages): ReadonlyArray<{ fort?: string; suite: string }> {
  return c.affiches
    ? [
        { fort: `${c.commission}\xa0HT`, suite: "pour vous, par Journée IA payée" },
        { fort: c.taux, suite: "des frais de mise en service payés" },
      ]
    : [{ suite: "Une commission sur chaque Journée IA payée" }];
}

/** Les mêmes étiquettes, en phrases : pour le contrôle des textes. */
export function PASTILLES(c: ChiffresPages): readonly string[] {
  return etiquettes(c).map((e) => (e.fort ? `${e.fort} ${e.suite}` : e.suite));
}

/** Au-dessus du titre, sur toutes les pages : à qui la page parle, avant tout le reste (Will, 30/12/2026). */
export const POUR_QUI = {
  question: "Vous connaissez des dirigeants ?",
  invitation: "Devenez apporteur d'affaires",
} as const;

export const SOUS_BOUTON = "Rien à signer ce jour-là. Sans frais d'entrée ni exclusivité.";
export const LIGNE_LIEU = "Partout en France, d'abord en ligne";

/** Les écrans du nouvel espace : ce que l'image montre, et les notes fléchées (les mêmes sur toutes les pages). */
export type NomEcran = "espace" | "page-web";
export const ECRANS: Record<
  NomEcran,
  { alt: string; notes: ReadonlyArray<{ titre: string; texte: string }> }
> = {
  espace: {
    alt: "Espace personnel : les entreprises présentées et le bouton « Déclarer »",
    notes: [
      { titre: "Votre prénom", texte: "Ici, on vous connaît." },
      { titre: "Vos entreprises", texte: "Vous suivez chacune, pas à pas." },
      { titre: "Un seul bouton", texte: "Un dirigeant dit oui ? Vous le notez." },
    ],
  },
  "page-web": {
    alt: "Page web d'une collaboratrice, avec son QR code",
    notes: [
      { titre: "Votre page web", texte: "On vous écrit en un clic." },
      { titre: "Votre QR code", texte: "Un scan ouvre votre page." },
    ],
  },
};

/** Bloc « ambiance » : les trois titres communs. */
export const TITRES_AMBIANCE = {
  parler: "On se parle",
  avancer: "On avance ensemble",
  simples: "On reste simples",
} as const;

/** Carte de visite. */
export const NOM_CARTE = `${PERSONNE_FICTIVE.prenom} ${PERSONNE_FICTIVE.nom}`;
export const ROLE_CARTE = `Collaboratrice ${MARQUE}`;
export const SIGNATURE_CARTE = {
  debut: "Transformez votre entreprise",
  accent: "par l'IA",
} as const;
export const PASTILLE_CARTE = "Ma page web";

/** Tous les mots des aperçus, pour `textes.ts`. */
export function motsDesApercus(carte: boolean = APERCU_CARTE_AFFICHE): string[] {
  return [
    ...Object.values(ECRANS).flatMap((e) => [e.alt, ...e.notes.flatMap((n) => [n.titre, n.texte])]),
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
