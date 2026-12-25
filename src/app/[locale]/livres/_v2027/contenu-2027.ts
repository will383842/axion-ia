/**
 * Textes du hub `/fr/livres` v2027. Le H1 est celui de l'ancienne page, mot pour mot ; la réponse directe
 * garde ses faits et ses publics (entreprises, associations, collectivités). Aucun fait nouveau.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { FOUNDER } from "@/lib/brand";

export const H1: TexteAccent = { avant: "Livres sur l’IA pour ", accent: "dirigeants" };
export const H1_TEXTE = "Livres sur l’IA pour dirigeants";

export const REPONSE_HUB = `Les livres d’Axion-IA.com parlent de l’IA au travail, pour les dirigeants d’entreprises, d’associations et de collectivités. Chaque fiche présente le contenu, des extraits et l’auteur, ${FOUNDER.fullName}, fondateur d’Axion-IA.com. Un livre n’est présenté comme disponible qu’une fois en vente ; les autres sont annoncés « à paraître ».`;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Livres", href: "/livres" },
] as const;

export const STATUT = { aParaitre: "À paraître", publie: "En vente" } as const;

export const ETAGERE = {
  bouton: "Découvrir le livre",
  titre: { avant: "Sur l’", accent: "étagère" } satisfies TexteAccent,
  lien: "Ouvrir la fiche du livre",
  note: "Une place reste libre : chaque nouveau livre s’ajoute ici, une fois écrit.",
} as const;

export const AUTEUR = {
  titre: { avant: "Écrits depuis le ", accent: "terrain" } satisfies TexteAccent,
  texte: "Fondateur d’Axion-IA.com, il écrit ce qu’il met en place chez les dirigeants.",
  lien: "Voir la fiche de l’auteur",
  initiales: (nom: string): string =>
    nom
      .split(/\s+/)
      .map((m) => m[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase(),
} as const;

export const APPEL = {
  titre: { avant: "Et dans ", accent: "votre", apres: " entreprise ?" } satisfies TexteAccent,
  texte: "Un échange pour voir ce que l’IA peut vous faire gagner, partout en France.",
} as const;
