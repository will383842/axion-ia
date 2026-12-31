import { RESERVATION_PROVISOIRE_JOURS } from "../../regle-attribution";
import { DUREE_DU_CONTRAT, type DepartSixMois } from "../../depart-six-mois";
import { PROTECTION_MOIS } from "../../regles";
import type { AideMemoireTextes } from "../types";

/**
 * S11 : l'aide-mémoire de l'apporteur (vocabulaire apporteur permis : jamais remis à un client). Le parcours
 * décrit ce que fait le CODE (déclaration d'entreprise, règle d'attribution par rendez-vous) ; la durée de la
 * réservation et celle de la protection viennent de `RESERVATION_PROVISOIRE_JOURS` et `PROTECTION_MOIS`.
 * Les intitulés « Déclarer une entreprise » et « Mes entreprises » sont ceux de l'espace (bouton et menu). `flyersAPrix` : les flyers qui impriment un prix
 * sont allumés ; le client lit alors le prix, la consigne le dit.
 */
export function ficheAideMemoire(
  dateFiche: string,
  depart: DepartSixMois = "contrat",
  flyersAPrix = false,
): AideMemoireTextes {
  const jours = RESERVATION_PROVISOIRE_JOURS;
  // Le 3e pas du parcours suit le contrat signé par la personne.
  const rendezVous =
    depart === "reservation"
      ? `Il doit être **réservé dans ces ${jours} jours** (il peut avoir lieu après). Dès sa réservation, l’entreprise est validée à votre nom, pour ${PROTECTION_MOIS} mois à compter de ce jour.`
      : depart === "rendez_vous"
        ? `Il doit être **pris dans ces ${jours} jours** (il peut avoir lieu après). Dès qu’il a eu lieu, l’entreprise est validée à votre nom, pour ${PROTECTION_MOIS} mois.`
        : `La validation de l’entreprise à votre nom suit les règles de votre contrat, pour ${DUREE_DU_CONTRAT}.`;
  return {
    cle: "aide-memoire",
    titreDocument: "Mon aide-mémoire · Axion-IA.com",
    alerte: "Pour vous seul · à ne jamais remettre à un client",
    titre: { avant: "Mon ", accent: "aide-mémoire" },
    chapo:
      "De la première phrase au rendez-vous avec nous : ce que vous faites, ce que nous faisons.",
    disques: ["Vous en parlez", "Vous déclarez l’entreprise", "Rendez-vous avec nous"],
    phrase: {
      titre: "La phrase qui ",
      accent: "suffit",
      texte:
        "« Je connais une équipe qui, en une journée dans votre entreprise, repère ce que l’IA peut vous faire gagner et forme vos équipes. Je vous mets en contact ? »",
    },
    nePasDire: {
      titre: "Ce que vous ne dites pas",
      ...(flyersAPrix
        ? {
            liste: [
              "Un autre prix que celui du flyer",
              "Une promesse de remboursement",
              "Les détails de la mission",
            ],
            note: "Le prix est celui du flyer : n’en annoncez aucun autre. Pour le remboursement, renvoyez aux conditions écrites, sans le promettre.",
          }
        : {
            liste: ["Le prix", "Le remboursement", "Les détails de la mission"],
            note: "Axion-IA.com les présente au dirigeant. Vous n’avez rien à chiffrer ni à négocier.",
          }),
    },
    motJuste: {
      titre: "Le mot juste",
      intro: "Vous vous présentez ainsi :",
      mot: "apporteur d’affaires indépendant",
      note: "Pour Axion-IA.com. Au féminin : apporteuse d’affaires indépendante.",
    },
    parcours: {
      titre: "Le parcours, ",
      accent: "pas à pas",
      pas: [
        {
          titre: "Dans votre espace, « Déclarer une entreprise ».",
          texte:
            "Saisissez le **numéro SIRET** de l’établissement visité (14 chiffres) : le nom de l’entreprise se remplit tout seul. Ajoutez la personne rencontrée (nom, fonction, e-mail, téléphone) et la date du contact.",
        },
        {
          titre: `L’entreprise vous est gardée ${jours} jours.`,
          texte: "Nous la contactons de votre part et lui disons que vous nous l’avez signalée.",
        },
        {
          titre: "Un rendez-vous avec nous.",
          texte: rendezVous,
        },
      ],
      astuces: [
        "Vous voyez l’avancement de chaque déclaration dans votre espace, rubrique « Mes entreprises ».",
      ],
    },
    pied: { gauche: "Axion-IA.com · AXION IA SAS", droite: `Aide-mémoire du ${dateFiche}` },
  };
}
