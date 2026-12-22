/**
 * Audit IA v2027 : questions de l'ancienne page `/fr/audit`, remises en bas de page (bloc « Autres questions »).
 * Textes repris de `src/components/services/audit/AuditFaq.tsx` et de `src/content/questions-reference.ts`, corrigés :
 * aucune durée, aucun montant hors Journée IA (lu de `pricing.ts`), audit IA approfondi « sur devis, après un échange ».
 */
import { PREMIER_CONTACT } from "@/content/offre";

import { PRIX_HT, type QR } from "./contenu-2027";

export const SUJET_FAQ_RETROUVEE_AUDIT = "l’audit IA";

export const FAQ_RETROUVEE_AUDIT: ReadonlyArray<QR> = [
  {
    q: "Que contient un audit IA pour une PME\u202f?",
    r: "Un audit IA pour une PME passe l’entreprise en revue, service par service : il repère les tâches répétitives que l’IA peut préparer, les classe par rentabilité et retient 3 à 5 priorités. Chacune est chiffrée en heures et en euros, dans un plan d’action écrit que vous gardez.",
  },
  {
    q: "Combien coûte un audit IA pour une PME\u202f?",
    r: `Pour une PME, l’audit IA se fait le plus souvent dans la Journée IA, à ${PRIX_HT} : l’audit le matin, la formation de vos équipes l’après-midi. L’audit IA approfondi se chiffre sur devis écrit, après un échange. Rien ne se paie en ligne : les modalités figurent dans votre devis.`,
  },
  {
    q: "Comment démarre un audit IA avec Axion-IA.com\u202f?",
    r: `Un audit IA avec Axion-IA.com démarre par ${PREMIER_CONTACT}. Vous décrivez votre organisation, vos outils et ce que vous voulez regarder en premier. Pour la plupart des entreprises, la Journée IA est ensuite planifiée dans vos locaux ; pour un audit IA approfondi, vous recevez d’abord un devis écrit.`,
  },
  {
    q: "Axion-IA.com peut-elle facturer en France\u202f?",
    r: "Oui, Axion-IA.com facture en France : c’est une société française. Les devis et les factures sont établis hors taxes, la TVA au taux en vigueur s’y ajoute. Les données sont hébergées dans l’Union européenne, dans le respect du RGPD. Vous recevez un devis écrit avant tout démarrage, et rien ne se paie en ligne.",
  },
  {
    q: "Que faire si je ne sais pas par où commencer avec l’IA\u202f?",
    r: "Si vous ne savez pas par où commencer avec l’IA, commencez par la Journée IA : l’audit du matin repère et classe vos priorités, la formation de l’après-midi met vos équipes au travail, et vous recevez ensuite votre rapport. La mise en place peut suivre, sur devis écrit, si vous le décidez.",
  },
];
