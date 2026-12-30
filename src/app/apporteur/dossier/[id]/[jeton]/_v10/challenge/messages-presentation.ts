/**
 * « Présenter un contact » : les trois messages prêts à envoyer (LinkedIn, SMS, e-mail). L'apporteur les envoie
 * lui-même. Aucune somme, aucune promesse de résultat ; chacun dit d'où parle l'expéditeur et laisse libre.
 */

import { SOUS_MON_STATUT } from "@/features/apporteurs-reseau/textes-communs/statut";

export interface MessagePresentation {
  readonly cle: "linkedin" | "sms" | "email";
  readonly titre: string;
  /** Libellé du bouton. */
  readonly copier: string;
  readonly texte: string;
}

export function messagesPresentation(lien: string): readonly MessagePresentation[] {
  return [
    {
      cle: "linkedin",
      titre: "Message LinkedIn",
      copier: "Copier le message LinkedIn",
      texte:
        `Bonjour, je suis apporteur d’affaires pour Axion-IA.com, ${SOUS_MON_STATUT}. Axion-IA.com aide les TPE et PME, les associations et les collectivités à se transformer avec l’IA et les automatisations. ` +
        `Si cette activité vous intéresse, voici mon lien pour la découvrir et candidater : ${lien}`,
    },
    {
      cle: "sms",
      titre: "SMS",
      copier: "Copier le SMS",
      texte: `Bonjour, je suis apporteur d’affaires pour Axion-IA.com, ${SOUS_MON_STATUT}. Si cela vous intéresse aussi, voici mon lien, sans engagement : ${lien}`,
    },
    {
      cle: "email",
      titre: "E-mail",
      copier: "Copier l’e-mail",
      texte: [
        "Objet : apporteur d’affaires pour Axion-IA.com",
        "",
        "Bonjour,",
        "",
        `Je suis apporteur d’affaires pour Axion-IA.com, ${SOUS_MON_STATUT} : je mets en relation des entreprises, des associations ou des collectivités avec l’équipe, qui les aide à se transformer avec l’IA et les automatisations.`,
        "",
        "J’ai pensé que cette activité pouvait vous intéresser. Voici mon lien pour la découvrir et candidater :",
        lien,
        "",
        "Vous êtes libre de donner suite ou non.",
        "",
        "Bien à vous",
      ].join("\n"),
    },
  ];
}
