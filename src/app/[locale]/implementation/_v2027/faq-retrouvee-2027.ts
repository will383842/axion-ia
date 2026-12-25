/**
 * Mise en place de l'IA v2027 : questions de l'ancienne page `/fr/implementation`, remises en bas de page.
 * Textes repris de `src/components/services/implementation/ImplementationFaq.tsx` et de `questions-reference.ts`
 * (`ref-automatiser-premier`), corrigés : aucun exemple en série, aucune taille d'entreprise exclue ou visée à part.
 * Non remises (à trancher par Will) : « maintenance mensuelle obligatoire » (prix par mois) et « pas satisfait à la
 * livraison » (engagement de résultat hors Journée IA).
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const SUJET_FAQ_RETROUVEE_HUB = "l’automatisation";

export const FAQ_RETROUVEE_HUB: ReadonlyArray<QuestionFaq> = [
  {
    q: "Quelles tâches automatiser en premier dans une PME ?",
    r: "Dans une PME, les premières tâches à automatiser avec l’IA sont celles qui reviennent souvent, suivent des règles claires et prennent un temps mesurable, comme le tri des e-mails ou la saisie de documents. Commencez par une ou deux tâches, relisez les résultats, puis étendez. La Journée IA les repère et les classe par rentabilité.",
  },
  {
    q: "C’est adapté à une entreprise comme la mienne ?",
    r: "Oui, une mise en place d’IA convient à une entreprise comme la vôtre dès qu’une tâche répétitive revient chaque semaine. Axion-IA.com travaille avec des artisans, des TPE, des PME, des associations et des collectivités. Si vous hésitez, la Journée IA classe vos tâches et montre ce qui rapporte le plus vite, avant tout devis de mise en place.",
  },
];
