/**
 * Ce que la fiche et la page « Écrire à » promettent de la réponse de la personne (module PUR).
 *
 * 🔑 La phrase doit rester VRAIE. La règle (`decision.ts`) ne transmet les coordonnées à la personne
 * qu'avec un SIRET d'entreprise libre : sans SIRET, elle est seulement prévenue et Axion-IA.com
 * répond. La promesse des 4 heures ouvrées précise donc « avec votre numéro SIRET », et n'est faite
 * que si `promesse` est vrai : interrupteurs `equipe.informer_collaborateur` et `equipe.fenetre_rappel`
 * allumés ET personne non en pause (lu par `promesseQuatreHeures`, côté serveur). Sinon : rien promis.
 */
import { FENETRE_RAPPEL_MINUTES_OUVREES } from "./fenetre-rappel";
import type { AccordPersonne } from "./phrase-message-arrive";

const HEURES = FENETRE_RAPPEL_MINUTES_OUVREES / 60;

export function motPrevenu(accord: AccordPersonne = "n"): string {
  return accord === "f" ? "prévenue" : accord === "m" ? "prévenu" : "prévenu(e)";
}

/** « Prénom est prévenu(e) et dispose de 4 heures ouvrées pour vous répondre » (sans condition de SIRET). */
export function phraseDelai(prenom: string, accord: AccordPersonne = "n"): string {
  return `${prenom} est ${motPrevenu(accord)} et dispose de ${HEURES} heures ouvrées pour vous répondre`;
}

export interface EtapeTexte {
  titre: string;
  texte: string;
}

/** Les trois étapes, communes à la fiche et à la page « Écrire à ». */
export function etapesMiseEnRelation(
  prenom: string,
  accord: AccordPersonne,
  promesse: boolean,
): [EtapeTexte, EtapeTexte, EtapeTexte] {
  return [
    {
      titre: `Vous écrivez à ${prenom}`,
      texte: "Depuis cette page, en quelques lignes. Vous pouvez aussi réserver une visio.",
    },
    promesse
      ? {
          titre: `${phraseDelai(prenom, accord)}, avec votre numéro SIRET`,
          texte: "Passé ce délai, Axion-IA.com prend le relais.",
        }
      : {
          titre: "Axion-IA.com reçoit votre message et vous répond",
          texte: "Axion-IA.com prend contact avec vous.",
        },
    {
      titre: "Axion-IA.com étudie le besoin, fait la proposition et réalise le travail",
      texte: "L'offre et le travail sont ceux d'Axion-IA.com.",
    },
  ];
}

/** Phrase courte de la fiche (bande sous le bouton) et sous-titre de la page « Écrire à ». */
export function phraseAccroche(prenom: string, accord: AccordPersonne, promesse: boolean): string {
  return promesse
    ? `Votre message arrive chez Axion-IA.com. ${phraseDelai(prenom, accord)} (avec votre numéro SIRET) ; passé ce délai, Axion-IA.com prend le relais.`
    : "Votre message arrive chez Axion-IA.com, qui vous répond.";
}

/** Sous le champ SIRET du formulaire ; vide quand la promesse n'est pas faite. */
export function aideSiretPromesse(prenom: string, promesse: boolean): string | null {
  return promesse ? `Avec votre SIRET, ${prenom} peut vous répondre directement.` : null;
}

/** Réponse de la FAQ « Que se passe-t-il après mon message ? ». */
export function reponseFaqSuite(prenom: string, accord: AccordPersonne, promesse: boolean): string {
  return promesse
    ? `${phraseDelai(prenom, accord)} si vous indiquez votre numéro SIRET. Passé ce délai, Axion-IA.com prend le relais et vous répond.`
    : "Axion-IA.com reçoit votre message et vous répond.";
}
