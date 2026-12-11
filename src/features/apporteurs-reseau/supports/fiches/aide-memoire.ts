import { RESERVATION_PROVISOIRE_JOURS } from "../../regle-attribution";
import { PROTECTION_MOIS } from "../../regles";
import type { AideMemoireTextes } from "../types";

/**
 * S11 : l'aide-mémoire de l'apporteur (vocabulaire apporteur permis : jamais remis à un client). Le parcours
 * décrit ce que fait le CODE (déclaration d'entreprise, règle d'attribution par rendez-vous) ; la durée de la
 * réservation et celle de la protection viennent de `RESERVATION_PROVISOIRE_JOURS` et `PROTECTION_MOIS`.
 * Les intitulés « Déclarer une entreprise » et « Vos déclarations » sont ceux de l'espace (`textes-declaration`).
 */
export function ficheAideMemoire(dateFiche: string): AideMemoireTextes {
  const jours = RESERVATION_PROVISOIRE_JOURS;
  return {
    cle: "aide-memoire",
    titreDocument: "Mon aide-mémoire · Axion-IA.com",
    alerte: "Pour vous seul · à ne jamais remettre à un client",
    titre: { avant: "Mon ", accent: "aide-mémoire" },
    chapo:
      "De la première phrase au rendez-vous avec Axion-IA.com : ce que vous faites, ce que nous faisons.",
    disques: ["Vous en parlez", "Vous déclarez l’entreprise", "Rendez-vous avec nous"],
    phrase: {
      titre: "La phrase qui ",
      accent: "suffit",
      texte:
        "« Je connais une équipe qui, en une journée dans votre entreprise, repère ce que l’IA peut vous faire gagner et forme vos équipes. Je vous mets en contact ? »",
    },
    nePasDire: {
      titre: "Ce que vous ne dites pas",
      liste: ["Le prix", "Le remboursement", "Les détails de la mission"],
      note: "Axion-IA.com les présente au dirigeant. Vous n’avez rien à chiffrer ni à négocier.",
    },
    motJuste: {
      titre: "Le mot juste",
      intro: "Vous vous présentez ainsi :",
      mot: "collaborateur Axion-IA.com",
      note: "Au féminin : collaboratrice. Ce mot, et aucun autre.",
    },
    parcours: {
      titre: "Le parcours, ",
      accent: "pas à pas",
      pas: [
        {
          titre: "Dans votre espace, « Déclarer une entreprise ».",
          texte:
            "Saisissez le SIRET de l’établissement visité (14 chiffres) : le nom de l’entreprise se remplit tout seul, sinon saisissez-le. Ajoutez la personne rencontrée et la date du contact.",
        },
        {
          titre: `L’entreprise vous est gardée ${jours} jours.`,
          texte:
            "Nous la contactons de votre part et lui disons que vous nous l’avez signalée. Les jours comptent à partir de votre déclaration.",
        },
        {
          titre: "Un rendez-vous avec nous, pris après votre déclaration.",
          texte: `En visio, par téléphone ou en personne, pris dans ces ${jours} jours ; il peut avoir lieu après. Un rendez-vous pris avant votre déclaration ne compte pas.`,
        },
        {
          titre: "Le rendez-vous a eu lieu : l’entreprise est validée.",
          texte: `Elle est validée à votre nom, pour ${PROTECTION_MOIS} mois à compter du jour de ce rendez-vous.`,
        },
      ],
      astuces: [
        "L’entreprise peut prendre ce rendez-vous elle-même. Vous pouvez aussi nous en signaler un, sans y être tenu.",
        "Vous voyez l’avancement de chaque déclaration dans votre espace, rubrique « Vos déclarations ».",
      ],
    },
    pied: { gauche: "Axion-IA.com · AXION IA SAS", droite: `Aide-mémoire du ${dateFiche}` },
  };
}
