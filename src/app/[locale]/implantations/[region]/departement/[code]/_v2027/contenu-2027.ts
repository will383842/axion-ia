/**
 * Textes de mise en scène de la page département v2027. Aucun chiffre, aucune promesse : seulement ce que
 * l'ancienne page et sa phrase-réponse disent déjà (une personne de la zone voisine répond ; la Journée IA
 * se tient dans les locaux du client, partout en France ; l'appel est un échange en visio ou par téléphone).
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/** Début du h1 rendu par `titreDepartement()` ; la suite (« dans l'Isère ») passe en italique d'accent. */
export const PREFIXE_H1 = "Collaborateurs Axion-IA.com ";

export const TEXTES = {
  voirEquipe: "Voir les collaborateurs",
  voirProches: "Voir qui vous répond",
  cachetHaut: "Partout",
  cachetBas: "en France",
  vide: "Personne n'est encore publié ici. Toute l'équipe est à une page.",
  titreCarte: { avant: "Ici, et partout en ", accent: "France" } satisfies TexteAccent,
  appuiCarte: "La Journée IA se tient dans vos locaux, avec la même équipe partout.",
  autour: "Autour",
  laRegion: "Toute la région",
  voisins: "Départements voisins",
  villes: "Villes du département",
  titreAppel: { avant: "Parlons de votre ", accent: "entreprise" } satisfies TexteAccent,
  appuiAppel: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
} as const;

export const PARCOURS = {
  titre: { avant: "Trois temps, ", accent: "dans vos locaux" } satisfies TexteAccent,
  noeuds: [
    { titre: "Vous réservez un appel", texte: "En visio ou par téléphone." },
    { titre: "Une personne vous répond", texte: "Du département, ou de la zone voisine." },
    { titre: "La Journée IA sur place", texte: "Dans vos locaux, partout en France." },
  ],
} as const;

/** Phrase de statut de la charte (§ 2) : une fois par page, en petit, en bas. */
export const STATUT =
  "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.";
