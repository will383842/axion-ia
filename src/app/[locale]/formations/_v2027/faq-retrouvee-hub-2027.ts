/**
 * Formations IA v2027 (hub) : questions de l'ancienne page `/fr/formations`, remises en bas de page.
 * « Paris et Île-de-France » : question de l'ancienne FAQ ; « Comment réserver » : les trois temps de l'ancien bloc
 * « Comment ça se passe ». Aucune durée, aucun prix. La question de l'ancienne page sur un engagement de résultat n'est
 * pas remise (forme écartée).
 */
import { EFFECTIF_MAX, EFFECTIF_MIN } from "@/content/formations/effectif";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const SUJET_FAQ_RETROUVEE_FORMATIONS = "les formations IA";

export const FAQ_RETROUVEE_FORMATIONS: ReadonlyArray<QuestionFaq> = [
  {
    q: "Vos formations IA sont-elles disponibles à Paris et en Île-de-France ?",
    r: `Oui, les formations IA d’Axion-IA.com sont disponibles à Paris et en Île-de-France, comme partout en France : sur site, dans vos locaux, ou à distance. Le groupe ne réunit que vos équipes, de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes par session. Le lieu et les dates sont écrits au devis.`,
  },
  {
    q: "Comment réserver une formation IA ?",
    r: "Pour réserver une formation IA, vous réservez un appel ou vous nous écrivez. Nous préparons ensuite le programme à partir de votre secteur, de vos outils et de vos dossiers, puis vous recevez un devis écrit. Le formateur intervient sur votre site ou à distance.",
  },
];
