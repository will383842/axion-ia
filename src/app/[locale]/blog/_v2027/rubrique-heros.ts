import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/**
 * Premier écran et bandes propres aux rubriques du blog (brief qualité du 22/12/2026).
 *
 * Ordre de tout titre : le gain du dirigeant, puis la tâche, puis le moyen. Le mot-clé de la rubrique reste dans
 * le H1. Les titres de page, les descriptions, les « En bref » et les FAQ restent dans `contenu-2027/blog.ts`,
 * inchangés. Aucun chiffre, aucun prix ; la mise en place se dit « sur devis, après un échange ».
 */
export interface HerosRubrique {
  readonly h1: { readonly avant: string; readonly accent: string; readonly apres?: string };
  /** Une seule ligne d'appui. */
  readonly appui: string;
  /** Trois repères, toujours dans cet ordre : ce qu'on y gagne, la tâche visée, le moyen. */
  readonly reperes: readonly [Repere, Repere, Repere];
  /** L'offre liée, vendue seule : la question du client d'abord, la transformation en une phrase à la fin. */
  readonly offre: {
    readonly question: string;
    readonly reponse: string;
    readonly transformation: string;
    readonly lien: string;
  };
}

interface Repere {
  readonly titre: string;
  readonly texte: string;
}

export const ETIQUETTES_REPERES = ["Ce que vous y gagnez", "La tâche visée", "Le moyen"] as const;

const HEROS: Record<string, HerosRubrique> = {
  "blog-audits-ia": {
    h1: { avant: "Savoir où votre ", accent: "marge", apres: " se joue : les articles Audit IA" },
    appui: "Ce qu’il faut regarder avant d’investir un euro.",
    reperes: [
      { titre: "Marge, charges, chiffre d’affaires", texte: "On regarde d’abord ce qui pèse." },
      { titre: "Le travail derrière chaque ligne", texte: "Les dossiers repris à la main." },
      { titre: "L’IA, là où elle sert", texte: "Et seulement là." },
    ],
    offre: {
      question: "Par où commencer, et qu’est-ce que cela peut rapporter ?",
      reponse: "L’audit IA y répond avec vos équipes, avant tout investissement.",
      transformation: "C’est la première étape pour transformer l’entreprise.",
      lien: "Voir l’audit IA",
    },
  },
  "blog-formations-ia": {
    h1: {
      avant: "Des équipes plus ",
      accent: "productives",
      apres: " : les articles Formations IA",
    },
    appui: "Former sur vos propres dossiers, pas seulement des diapositives.",
    reperes: [
      { titre: "Plus d’activité, à effectif égal", texte: "Du temps rendu à chaque poste." },
      { titre: "Les dossiers de chacun", texte: "Ceux de tous les jours." },
      { titre: "L’IA, avec les bons réflexes", texte: "Demander, vérifier, s’en passer." },
    ],
    offre: {
      question: "Comment mettre mon équipe à l’aise avec l’IA ?",
      reponse: "La formation IA en entreprise part des tâches de chacun, sur vos propres dossiers.",
      transformation: "Une équipe formée, c’est une entreprise qui change pour de bon.",
      lien: "Voir les formations IA",
    },
  },
  "blog-implementations-ia": {
    h1: { avant: "Gagner du temps et de la ", accent: "marge", apres: " avec l’IA" },
    appui: "Les articles pratiques : quelle tâche confier, comment vérifier.",
    reperes: [
      { titre: "Des charges mieux tenues", texte: "Moins de ressaisie, moins d’urgence." },
      { titre: "Tri, dossiers, synthèses", texte: "Une tâche à la fois, vérifiable." },
      { titre: "L’IA reliée à vos outils", texte: "Une personne valide ce qui compte." },
    ],
    offre: {
      question: "Qui installe cela chez moi, et à quel prix ?",
      reponse:
        "La mise en place se fait sur devis, après un échange : l’IA est reliée à vos outils, une personne vérifie.",
      transformation: "C’est là que la transformation de l’entreprise devient concrète.",
      lien: "Voir la mise en place",
    },
  },
  "blog-coaching-1-to-1": {
    h1: {
      avant: "Diriger avec ses ",
      accent: "chiffres",
      apres: " en main : les articles Coaching IA",
    },
    appui: "S’approprier l’IA sur ses propres sujets, à son rythme.",
    reperes: [
      { titre: "Des décisions prises plus vite", texte: "Sur des éléments à jour." },
      { titre: "Vos sujets de dirigeant", texte: "Ceux que vous choisissez." },
      { titre: "L’IA, en tête-à-tête", texte: "Avec un expert, sans programme imposé." },
    ],
    offre: {
      question: "Je veux m’y mettre moi-même, sans programme collectif.",
      reponse: "Le coaching IA avance en tête-à-tête, sur vos sujets et à votre rythme.",
      transformation: "Un dirigeant à l’aise entraîne toute l’entreprise.",
      lien: "Voir le coaching IA",
    },
  },
  "blog-sites-web-augmentes": {
    h1: {
      avant: "Gagner des ",
      accent: "clients",
      apres: " par votre site : les articles Sites web IA",
    },
    appui: "Un site qui répond aux visiteurs et reste à jour.",
    reperes: [
      { titre: "Objectif : plus de demandes", texte: "Un visiteur qui trouve sa réponse." },
      { titre: "Répondre, mettre à jour", texte: "Sans y passer vos soirées." },
      { titre: "L’IA, contrôlée avant publication", texte: "Le ton de l’entreprise est gardé." },
    ],
    offre: {
      question: "Mon site ne m’amène rien : que faire ?",
      reponse:
        "Un site web qui s’appuie sur l’IA répond aux visiteurs et garde vos contenus à jour.",
      transformation: "Le site devient une vraie porte d’entrée de l’entreprise.",
      lien: "Voir les sites web IA",
    },
  },
};

export function herosRubrique(slug: string): HerosRubrique | undefined {
  return HEROS[slug];
}

/** Titre du dernier écran des rubriques et des facettes : les gains du dirigeant, puis l'invitation. */
export const TITRE_FINAL_BLOG: TexteAccent = {
  avant: "Marge, charges, chiffre d’affaires : ",
  accent: "parlons-en",
  apres: ".",
};
