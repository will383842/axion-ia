/**
 * Journée IA v2027 : questions de l'ancienne page `/fr/journee-ia`, remises en bas de page (« Autres questions »).
 * Textes repris de `journee-ia/contenu.ts` (anciens `faq-garantie-calcul`, `faq-temps`, `faq-donnees`, `faq-chatgpt`,
 * `faq-secteur`, `faq-connaitre`), corrigés : aucune durée du déroulé, aucun délai, question reformulée pour nommer la
 * Journée IA. Non remises : « Quand recevons-nous le rapport ? » (à trancher par Will) et « Combien coûte un audit IA
 * pour une PME ? » (posée sur `/fr/audit` ; ici elle doublait « Combien coûte la Journée IA ? »).
 */
import { repartirFaq } from "@/components/pages-2027/socle/FaqRetrouvee";

import { FAQ_VISIBLES, type QuestionJournee } from "./contenu-2027";

const Q = "\u00a0?";

export const SUJET_FAQ_RETROUVEE_JOURNEE = "la Journée IA";

export const FAQ_RETROUVEE_JOURNEE: ReadonlyArray<QuestionJournee> = [
  {
    q: `Comment calculez-vous les gains identifiés${Q}`,
    r: "Les gains identifiés par la Journée IA sont une estimation sur une année pleine, pas un engagement de résultat. Pour chaque tâche retenue, le rapport compte les heures gagnées, valorisées au coût horaire que vous nous indiquez, les dépenses évitées et les erreurs évitées. Le coût des outils nécessaires est retiré. Conditions : CGV art. 47.10.",
  },
  {
    q: `Combien de temps la Journée IA prend-elle à nos équipes${Q}`,
    r: "La Journée IA occupe vos équipes une seule journée. Le matin, chaque service nous reçoit à son tour, puis les 3 à 5 tâches prioritaires sont validées avec vous. L’après-midi, les personnes formées travaillent sur leurs propres tâches. La date et les horaires sont fixés avec vous.",
  },
  {
    q: `Que deviennent nos données pendant la Journée IA${Q}`,
    r: "Pendant la Journée IA, rien ne part sans votre accord. Nous écrivons avec vous vos règles d’usage pendant la formation : ce que l’on confie à l’IA, et ce que l’on ne lui confie jamais, comme les données de vos clients ou les informations confidentielles. Ces règles restent chez vous, communes à toute l’équipe.",
  },
  {
    q: `Nous utilisons déjà ChatGPT : que change la Journée IA${Q}`,
    r: "ChatGPT est utile, mais chacun s’en sert à sa façon, sans règles communes ni chiffre sur vos tâches. La Journée IA donne à vos équipes des règles communes et une méthode sur leurs propres tâches, et vous dit lesquelles valent la peine d’être automatisées dans vos outils.",
  },
  {
    q: `La Journée IA convient-elle à notre secteur${Q}`,
    r: "Oui, la Journée IA se tient dans tous les secteurs. Nous partons de vos tâches, pas d’un métier : un atelier ne vit pas la même journée qu’un cabinet, et l’audit le montre dès le matin. L’audit repère les heures à récupérer, puis le rapport les chiffre en heures et en euros.",
  },
  {
    q: `Faut-il connaître l’IA pour suivre la Journée IA${Q}`,
    r: "Non, la Journée IA ne demande aucune connaissance de l’IA. La formation part des tâches de vos équipes, pas de la technique. Ceux qui n’ont jamais utilisé l’IA démarrent à leur rythme ; ceux qui l’utilisent déjà repartent avec une méthode et des règles communes. Aucun logiciel à apprendre avant la journée.",
  },
];

/** FAQ de la page : `haut` dans la section, `bas` dans le bloc du bas. Même liste pour l'affichage et le FAQPage. */
export const FAQ_JOURNEE = repartirFaq(FAQ_VISIBLES, FAQ_RETROUVEE_JOURNEE);
