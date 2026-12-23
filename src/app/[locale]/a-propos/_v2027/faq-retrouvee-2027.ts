/**
 * À propos v2027 : questions de l'ancienne page `/fr/a-propos`, remises en bas de page.
 * Non remises (à trancher par Will) : « Depuis quand Axion-IA.com existe-t-il ? » (date à confirmer à la source),
 * « Paris et Île-de-France » (réunie ici avec « Où intervient ») et « périmètre d'intervention » (même réponse).
 */
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export const SUJET_FAQ_RETROUVEE_A_PROPOS = "Axion-IA.com";

export const FAQ_RETROUVEE_A_PROPOS: ReadonlyArray<QuestionFaq> = [
  {
    q: "Où intervient Axion-IA.com ?",
    r: "Axion-IA.com intervient partout en France, dans vos locaux : la Journée IA, les formations et les audits se déroulent chez vous, à Paris, en Île-de-France et dans toutes les régions. Le premier échange, gratuit et sans engagement, se fait en visio ou par téléphone.",
  },
  {
    q: "Combien coûte une formation IA pour une PME ?",
    r: `Une formation IA pour une PME se chiffre sur devis écrit, hors taxes, par groupe et jamais par personne. Le prix dépend de la formation retenue et du format, sur site ou à distance. Le seul prix affiché est celui de la Journée IA, ${formatTierPrice(JOURNEE_IA_TIER, "fr")}, qui comprend la formation de vos équipes l’après-midi.`,
  },
  {
    q: "Comment contacter Axion-IA.com ?",
    r: "Pour contacter Axion-IA.com, réservez un appel en ligne ou écrivez-nous depuis la page Contact. Le premier échange est gratuit et sans engagement, en visio ou par téléphone. Une personne de l’équipe vous répond et fixe la suite avec vous.",
  },
];
