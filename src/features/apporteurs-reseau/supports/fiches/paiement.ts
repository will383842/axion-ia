import { DELAI_CONTESTATION_APPORTEUR_JOURS, ECHEANCE_JOURS } from "../../autofacture-donnees";
import type { FicheTextes } from "../types";

/**
 * S17 « Comment je suis payé » : document POUR L'APPORTEUR SEUL, sortie bureau uniquement, jamais remis à un
 * client (aucun contact, aucun QR, aucun appel à l'action). Chaque fait vient du contrat (`contrat-v2.ts`) :
 * 4.2 (commission acquise à l'encaissement intégral), 4.3 (paiement partiel), 4.2 bis (contestation du client),
 * 4.5 (reprise), 4.7 (TVA, article 293 B), 5.1 (autofacture le jour de l'encaissement, par e-mail),
 * 5.2 (mention « Autofacturation », contestation sous trente jours), 5.3 (virement, échéance à trente jours).
 * Aucun montant, aucun pourcentage : le barème est dans « Mes commissions ».
 */
export function fichePaiement(): FicheTextes {
  return {
    cle: "paiement",
    titreDocument: "Comment je suis payé · Axion-IA.com",
    audience: "apporteur",
    bandeau: "Pour vous seul · à ne jamais remettre à un client",
    carteStyle: "etapes",
    hauteurHero: 72,
    hero: {
      avant: "Comment je suis ",
      accent: "payé",
      apres: "",
      chapo: "De l’encaissement du client au virement sur votre compte.",
      pastilles: [],
      arche: `${ECHEANCE_JOURS} j`,
    },
    cartes: [
      {
        numero: "1",
        titre: "Le client paie",
        texte: "La totalité du prix facturé, pas un acompte.",
      },
      {
        numero: "2",
        titre: "Nous facturons pour vous",
        texte: "Votre autofacture est établie et envoyée par e-mail le jour de l’encaissement.",
      },
      {
        numero: "3",
        titre: `Virement sous ${ECHEANCE_JOURS} jours`,
        texte: `Au plus tard ${ECHEANCE_JOURS} jours après l’encaissement.`,
      },
    ],
    avant: [],
    apres: [
      {
        type: "pas",
        items: [
          {
            titre: "La commission est acquise quand le client a payé la totalité.",
            texte:
              "Un paiement partiel ne donne rien tant que le solde n’est pas encaissé. Peu importe que la prestation soit déjà terminée ou non.",
          },
          {
            titre: "Le jour de l’encaissement, nous établissons votre facture à votre place.",
            texte:
              "C’est l’autofacturation : la facture porte la mention « Autofacturation » et vous est envoyée par e-mail, avec son décompte. Si le crédit arrive un jour non ouvré, c’est le premier jour ouvré où nous le constatons.",
          },
          {
            titre: `Le virement arrive au plus tard ${ECHEANCE_JOURS} jours après cet encaissement.`,
            texte: `L’échéance est écrite sur la facture. Vous avez ${DELAI_CONTESTATION_APPORTEUR_JOURS} jours à compter de l’envoi de l’e-mail pour la contester si une mention vous semble inexacte.`,
          },
          {
            titre: "Si le client est remboursé, la commission est recalculée.",
            texte:
              "Un avoir ou un remboursement diminue la commission : la différence est reprise sur un prochain versement.",
          },
        ],
      },
      {
        type: "duo",
        clair: {
          titre: "La TVA",
          texte:
            "Les commissions sont exprimées hors taxes. Selon le régime que vous avez déclaré, la TVA s’ajoute, ou la facture porte « TVA non applicable, article 293 B du CGI ».",
        },
        sombre: {
          titre: "Ce qui suspend une commission",
          texte:
            "Une contestation écrite du client sur la prestation ou sur sa facture. Tant qu’elle est en cours, la commission n’est ni facturée ni versée ; à son issue, elle est versée ou reprise selon le prix finalement conservé.",
        },
      },
    ],
    mise: {
      gauche:
        "Le montant exact de chaque prestation figure dans « Mes commissions », dans votre espace.",
      droite: "",
    },
  };
}
