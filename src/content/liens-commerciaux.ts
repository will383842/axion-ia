// G4 — Les phrases du bloc discret « liens vers les pages commerciales » posé en fin
// d'article, de guide et de page ville.
//
// Règles : trois tournures par contexte (l'ancre change d'une page à l'autre, choisie par
// le slug, donc stable d'un build à l'autre), ancres descriptives (jamais « cliquez ici »),
// AUCUN montant (le prix de la Journée IA vit dans `pricing.ts` et sur sa page), aucune
// promesse chiffrée. Le lien de rendez-vous passe par `lienDiagnostic` (mesure `depuis`).

import { ROUTES } from "@/lib/routes";

export type ContexteLiens = "article" | "guide" | "ville";

export interface TournureLiens {
  /** Début de phrase, avant le premier lien. */
  readonly intro: string;
  readonly journee: { readonly ancre: string };
  readonly offre: { readonly ancre: string; readonly chemin: string };
  readonly rdv: { readonly ancre: string };
  /** Mots qui relient les trois liens (avant l'offre, avant le rendez-vous, fin de phrase). */
  readonly liaisons: readonly [string, string, string];
}

const ARTICLE: ReadonlyArray<TournureLiens> = [
  {
    intro: "Pour passer de la lecture à l'action : ",
    journee: { ancre: "La Journée IA dans votre entreprise" },
    offre: {
      ancre: "nos offres d'audit, de formation et de mise en place",
      chemin: ROUTES.pricing,
    },
    rdv: { ancre: "un rendez-vous avec nous" },
    liaisons: [", ", " ou ", "."],
  },
  {
    intro: "Envie d'appliquer cela dans votre entreprise ? Voyez ",
    journee: { ancre: "comment se déroule La Journée IA" },
    offre: { ancre: "le détail de l'audit IA", chemin: ROUTES.audit },
    rdv: { ancre: "réservez un rendez-vous" },
    liaisons: [", ", " ou ", "."],
  },
  {
    intro: "Pour aller plus loin avec vos équipes : ",
    journee: { ancre: "une journée d'audit et de formation à l'IA" },
    offre: { ancre: "les formations IA pour entreprises", chemin: "/formations" },
    rdv: { ancre: "un échange avec nous sur votre situation" },
    liaisons: [", ", " ou ", "."],
  },
];

const VILLE: ReadonlyArray<TournureLiens> = [
  {
    intro: "Nous intervenons partout en France, dans vos locaux : ",
    journee: { ancre: "La Journée IA" },
    offre: { ancre: "toutes nos offres", chemin: ROUTES.pricing },
    rdv: { ancre: "un rendez-vous avec nous" },
    liaisons: [", ", " ou ", "."],
  },
  {
    intro:
      "Pas besoin de vous déplacer : nous venons dans vos locaux, partout en France. Découvrez ",
    journee: { ancre: "La Journée IA, audit et formation en une journée" },
    offre: { ancre: "l'audit IA pour entreprises", chemin: ROUTES.audit },
    rdv: { ancre: "fixez un rendez-vous" },
    liaisons: [", ", " ou ", "."],
  },
  {
    intro: "Pour une équipe de votre secteur : ",
    journee: { ancre: "une Journée IA sur site" },
    offre: { ancre: "les formations IA", chemin: "/formations" },
    rdv: { ancre: "un rendez-vous pour en parler" },
    liaisons: [", ", " ou ", "."],
  },
];

const TOURNURES: Record<ContexteLiens, ReadonlyArray<TournureLiens>> = {
  article: ARTICLE,
  guide: ARTICLE,
  ville: VILLE,
};

/** Hachage simple et stable : même slug → même tournure. */
export function indexTournure(slug: string, nombre: number): number {
  let h = 0;
  for (let i = 0; i < slug.length; i += 1) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return h % nombre;
}

export function tournurePour(contexte: ContexteLiens, slug: string): TournureLiens {
  const liste = TOURNURES[contexte];
  return liste[indexTournure(slug, liste.length)] as TournureLiens;
}

/** Toutes les tournures, pour les tests. */
export function toutesLesTournures(): ReadonlyArray<TournureLiens> {
  return [...ARTICLE, ...VILLE];
}
