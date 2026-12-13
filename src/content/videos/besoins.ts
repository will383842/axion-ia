/**
 * LISTE FERMÉE DES BESOINS D'ENTREPRISE DES VIDÉOS (SEO-06, `usine/seo/FICHE-DE-PAGE.md` §5).
 *
 * Seconde entrée de classement du hub, à côté des thèmes. Une vidéo
 * n'a pas de champ « besoin » : elle y est rattachée par son thème, via `themes`. Une page de
 * besoin n'existe qu'à partir de `SEUIL_PAGE_GROUPE` vidéos (même seuil que les thèmes) ; en
 * dessous, rien n'est indexable. Chaque thème est dans 1 ou 2 besoins et aucun besoin ne reprend
 * la liste d'un thème (pas de pages jumelles) : verrouillé par `galerie.spec.tsx`. Aucun prix, aucun résultat promis, aucun client cité.
 */

export interface BesoinEntreprise {
  readonly slug: string;
  readonly libelle: string;
  /** Titre de la page (H1 et <title>), sans la marque. */
  readonly titreSeo: string;
  /** Meta description de la page de besoin. */
  readonly description: string;
  /** Intro visible en tête de la page de besoin. */
  readonly intro: string;
  /** Thèmes dont les vidéos répondent à ce besoin. */
  readonly themes: ReadonlyArray<string>;
}

export const BESOINS: ReadonlyArray<BesoinEntreprise> = [
  {
    slug: "gagner-du-temps",
    libelle: "Gagner du temps",
    titreSeo: "Vidéos IA : gagner du temps dans votre entreprise",
    description:
      "Repérez les tâches répétitives de votre entreprise et voyez comment l’IA peut vous en décharger. Des vidéos courtes, étape par étape, résumées par écrit.",
    intro:
      "Dans beaucoup d'entreprises, une part importante de la semaine part dans des tâches qui se répètent : recopier des informations, préparer les mêmes documents, relire les mêmes messages. Les vidéos réunies ici partent de ce constat et répondent à une question simple : par où commencer pour récupérer du temps utile ? Elles expliquent comment repérer les tâches qui s'y prêtent, comment les décrire clairement, comment tester sur quelques cas avant de généraliser et comment garder la main sur le résultat. Certaines abordent l'automatisation, d'autres l'accompagnement individuel, mais toutes gardent le même fil : un gain concret, expliqué sans jargon, avec ses limites écrites noir sur blanc. Chaque vidéo est accompagnée d'un résumé écrit, de points à retenir et de réponses aux questions fréquentes, pour que vous puissiez décider vite si le sujet vous concerne.",
    themes: ["automatisation", "coaching-ia"],
  },
  {
    slug: "ne-rien-oublier",
    libelle: "Ne rien oublier",
    titreSeo: "Vidéos IA : ne rien oublier dans votre entreprise",
    description:
      "Une relance qui part trop tard, un suivi qui se perd ? Des vidéos courtes pour confier rappels et suivis à des automatisations que vous gardez sous contrôle.",
    intro:
      "Une relance qui part trop tard, un suivi qui se perd entre deux réunions, une demande restée sans réponse : ces oublis ne tiennent pas à un manque de sérieux, mais à une charge de travail qui déborde la mémoire de chacun. Les vidéos de cette page montrent comment confier ces rappels à un enchaînement d'outils, tout en décidant ce qui est envoyé et à quel moment. Elles détaillent comment choisir ce qu'il faut surveiller, comment écrire un message de rappel qui reste naturel, comment vérifier que rien n'est parti par erreur et comment prévoir la marche à suivre quand l'outil se trompe. Un audit permet aussi de repérer, en amont, les points où les oublis se produisent le plus souvent. Les exemples sont tirés du travail quotidien d'une petite entreprise et les notions techniques sont expliquées simplement. Chaque vidéo propose un résumé écrit, trois points à retenir et des réponses aux questions courantes, afin que vous repériez rapidement celle qui correspond à votre situation.",
    themes: ["automatisation", "audit-ia"],
  },
  {
    slug: "repondre-plus-vite",
    libelle: "Répondre plus vite",
    titreSeo: "Vidéos IA : répondre plus vite à vos clients",
    description:
      "Un client qui attend finit souvent par aller voir ailleurs. Des vidéos courtes pour trier les demandes et répondre vite, sans perdre votre ton.",
    intro:
      "Un client qui attend une réponse plusieurs jours finit souvent par aller voir ailleurs. Répondre vite ne veut pourtant pas dire répondre à la hâte : il s'agit surtout de bien trier les demandes, de traiter tout de suite celles qui reviennent souvent et de réserver le temps de l'équipe à celles qui demandent un vrai échange. Les vidéos de cette page expliquent comment l'IA peut aider à classer les messages entrants, préparer une première réponse que vous relisez, ou renseigner les visiteurs d'un site sur les questions courantes. Former l'équipe à bien s'en servir fait partie du sujet. Elles insistent sur ce qui reste du ressort des personnes, sur la confidentialité des informations échangées et sur la manière de vérifier ce qu'un assistant affirme. Chaque vidéo est accompagnée d'un résumé écrit, de points à retenir et de réponses aux questions fréquentes, pour juger en quelques lignes si elle répond à votre besoin.",
    themes: ["sites-web-ia", "formations-ia"],
  },
  {
    slug: "mieux-se-faire-connaitre",
    libelle: "Mieux se faire connaître",
    titreSeo: "Vidéos IA : être trouvé grâce à votre site web",
    description:
      "Votre entreprise travaille bien, mais qui le sait ? Des vidéos courtes sur le site web et les outils d’IA qui aident à être trouvé et compris.",
    intro:
      "Une entreprise peut faire un excellent travail et rester invisible si personne ne comprend rapidement ce qu'elle propose. Les vidéos de cette page abordent ce besoin sous l'angle du site web : comment présenter une activité en des termes simples, comment structurer les pages pour qu'elles se lisent aussi bien par un visiteur que par un moteur de recherche ou un assistant, et comment faire vivre le contenu dans la durée sans y passer ses soirées. Elles expliquent aussi ce que l'IA peut préparer pour vous, et ce qu'il vous revient toujours de relire et de valider avant publication. Un accompagnement individuel peut vous aider à prendre ces habitudes à votre rythme. Les exemples sont concrets, sans promesse de résultat, et les termes techniques sont expliqués en une phrase. Chaque vidéo s'accompagne d'un résumé écrit, de points à retenir et de réponses aux questions les plus fréquentes pour vous aider à choisir par laquelle commencer.",
    themes: ["sites-web-ia", "coaching-ia"],
  },
];

export const BESOIN_SLUGS = BESOINS.map((b) => b.slug) as ReadonlyArray<string>;

export function besoinParSlug(slug: string): BesoinEntreprise | null {
  return BESOINS.find((b) => b.slug === slug) ?? null;
}
