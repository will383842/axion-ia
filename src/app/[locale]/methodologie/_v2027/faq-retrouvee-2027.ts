/**
 * Méthodologie v2027 : question de l'ancienne page `/fr/methodologie`, remise en bas de page.
 * Réponse tirée des quatre temps de la page (`EN_BREF`, `TEMPS`). Non remises (à trancher par Will) : la durée d'un
 * audit, le retour sur investissement attendu et « si le ROI n'est pas au rendez-vous » (durée et engagement de
 * résultat hors Journée IA).
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const SUJET_FAQ_RETROUVEE_METHODE = "la méthode";

export const FAQ_RETROUVEE_METHODE: ReadonlyArray<QuestionFaq> = [
  {
    q: "Quelles sont les étapes de la méthodologie Axion-IA.com ?",
    r: "La méthodologie d’Axion-IA.com suit quatre étapes : la Journée IA dans vos locaux, un rapport chiffré de vos gains, la mise en place sur devis écrit, puis des indicateurs convenus à l’avance, que vous pouvez recompter vous-même. Vous pouvez vous arrêter après le rapport : la suite, c’est vous qui la décidez.",
  },
];
