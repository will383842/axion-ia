import { renvoiJourneeIa } from "../../renvoi-journee-ia";
import { DELAI_CONTESTATION_APPORTEUR_JOURS, ECHEANCE_JOURS } from "../../autofacture-donnees";
import type { FicheTextes } from "../types";

/**
 * S17 « Comment je suis payé » : document POUR L'APPORTEUR SEUL, sortie bureau uniquement, jamais remis à un
 * client (aucun contact, aucun QR, aucun appel à l'action). Chaque fait vient du contrat (`contrat-v2.ts`) :
 * 4.2 (commission acquise à l'encaissement intégral), 4.3 (paiement partiel), 4.2 bis (contestation du client),
 * 4.5 (reprise), 4.7 (TVA, article 293 B), 5.1 (autofacture le jour de l'encaissement, par e-mail),
 * 5.2 (mention « Autofacturation », contestation sous trente jours), 5.3 (virement, échéance à trente jours).
 * Aucun montant, aucun pourcentage : le barème est dans « Mes commissions ».
 *
 * `auDix` : SON contrat promet « au plus tard le 10 du mois qui suit » (2.13, ou avenant en vigueur) ;
 * sinon trente jours, comme ce qu'il a signé.
 *
 * `sansDelai` : pour la SEULE vignette de « Mes supports », une image servie à tous les contrats. Elle ne
 * montre aucun délai de versement.
 */
export function fichePaiement(
  auDix = false,
  sansDelai = false,
  /** La phrase « La Journée IA n’est pas dans cette grille » du contrat de la personne (audit n° 7). */
  journeeIa = renvoiJourneeIa({}),
): FicheTextes {
  return {
    cle: "paiement",
    titreDocument: "Comment je suis payé · Axion-IA.com",
    audience: "apporteur",
    bandeau: "Pour vous seul · à ne jamais remettre à un client",
    carteStyle: "etapes",
    hero: {
      avant: "Comment je suis ",
      accent: "payé",
      apres: "",
      chapo: "De l’encaissement du client au virement sur votre compte.",
      pastilles: [],
      arche: sansDelai ? "€" : auDix ? "le 10" : `${ECHEANCE_JOURS} j`,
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
        titre: sansDelai
          ? "Vous êtes payé"
          : auDix
            ? "Virement le mois suivant"
            : `Virement sous ${ECHEANCE_JOURS} jours`,
        texte: sansDelai
          ? "Par virement, à la date écrite sur la facture."
          : auDix
            ? "Au plus tard le 10 du mois qui suit l’encaissement."
            : `Au plus tard ${ECHEANCE_JOURS} jours après l’encaissement.`,
      },
    ],
    avant: [],
    apres: [
      {
        type: "pas",
        items: [
          {
            titre: "La commission naît quand le client a payé la totalité.",
            texte:
              "Un paiement partiel ne donne rien tant que le solde n’est pas encaissé. Peu importe que la prestation soit déjà livrée ou non.",
          },
          {
            titre: "Le jour de l’encaissement, nous établissons votre facture à votre place",
            texte:
              "(autofacturation) et vous l’envoyons par e-mail avec son décompte. Vous la retrouvez aussi dans votre espace.",
          },
          {
            titre: sansDelai
              ? "Le virement arrive à la date écrite sur la facture."
              : auDix
                ? "Le virement arrive au plus tard le 10 du mois qui suit cet encaissement."
                : `Le virement arrive au plus tard ${ECHEANCE_JOURS} jours après cet encaissement.`,
            texte: `${auDix ? "Un seul virement par mois. Payé en janvier, versé au plus tard le 10 février. " : ""}L’échéance est écrite sur la facture. Vous avez ${DELAI_CONTESTATION_APPORTEUR_JOURS} jours pour la contester si une mention vous semble inexacte.`,
          },
        ],
      },
      {
        type: "duo",
        clair: {
          titre: "La TVA",
          texte:
            "Les commissions sont exprimées hors taxes. Selon votre régime, la TVA s’ajoute, ou la facture porte « TVA non applicable, article 293 B du CGI ».",
        },
        sombre: {
          titre: "Ce qui suspend une commission",
          texte:
            "Une contestation écrite du client sur la prestation ou sa facture. Elle reprend dès que le différend est réglé.",
        },
      },
    ],
    mise: {
      gauche: `Le montant exact de chaque prestation figure dans « Mes commissions », dans votre espace. ${journeeIa}`,
      droite: "",
    },
  };
}
