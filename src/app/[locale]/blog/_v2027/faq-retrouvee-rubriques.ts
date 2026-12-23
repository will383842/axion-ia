/**
 * Rubriques du blog v2027 : questions utiles de l'ancienne page (`category-hub-content.ts`), remises en bas de page
 * et réécrites selon le positionnement du 22/12/2026. Non reprises : financement, durées, nombre de séances et
 * promesses de résultat. Même liste à l'écran et dans le FAQPage (voir `Faq`, propriété `enPlus`).
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

const FAQ_RETROUVEE_RUBRIQUES: Record<string, ReadonlyArray<QuestionFaq>> = {
  "blog-audits-ia": [
    {
      q: "À qui s’adresse un audit IA ?",
      r: "Aux dirigeants d’entreprise, d’association ou de collectivité qui veulent savoir où l’IA peut servir avant d’investir. L’audit aide à concentrer le budget sur les tâches qui comptent.",
    },
    {
      q: "Combien coûte un audit IA ?",
      r: "L’audit IA approfondi se fait sur devis, après un échange : le prix dépend du périmètre et de vos objectifs. La Journée IA, elle, a un prix public, affiché sur la page Tarifs.",
    },
  ],
  "blog-formations-ia": [
    {
      q: "Quels outils apprend-on pendant une formation IA ?",
      r: "Ceux qui servent à votre activité, par exemple ChatGPT, Claude ou une automatisation adaptée. Ils sont choisis selon vos besoins, et non dans un catalogue général.",
    },
    {
      q: "Sur quels exemples travaille-t-on ?",
      r: "Sur vos propres dossiers et les tâches de chaque poste, pour que chacun puisse reprendre la méthode dans son travail de tous les jours.",
    },
  ],
  "blog-implementations-ia": [
    {
      q: "Comment faire adopter l’IA par l’équipe ?",
      r: "En choisissant avec elle une tâche précise, puis en avançant par étapes. Chacun voit ce que l’outil change dans son travail, et une personne garde toujours la main sur le résultat.",
    },
  ],
  "blog-coaching-1-to-1": [
    {
      q: "Faut-il des connaissances techniques pour un coaching IA ?",
      r: "Non. Le coaching part de votre métier et des outils que vous utilisez déjà, puis avance à votre rythme.",
    },
    {
      q: "Le coaching IA peut-il se faire à distance ?",
      r: "Oui, en visio ou dans vos locaux, selon ce qui vous convient. Dans les deux cas, on travaille sur vos outils et vos dossiers.",
    },
  ],
  "blog-sites-web-augmentes": [
    {
      q: "Faut-il refaire tout mon site ?",
      r: "Pas forcément. Quand c’est possible, on améliore le site existant : sa structure, ses textes et sa rapidité, plutôt que de repartir d’une page blanche.",
    },
    {
      q: "Quelle différence entre Google et les réponses des IA ?",
      r: "Google classe des pages ; ChatGPT, Claude et les autres IA rédigent une réponse et citent leurs sources. Un site clair, à jour et bien structuré sert dans les deux cas.",
    },
  ],
};

export function faqRetrouveeRubrique(slug: string): ReadonlyArray<QuestionFaq> {
  return FAQ_RETROUVEE_RUBRIQUES[slug] ?? [];
}
