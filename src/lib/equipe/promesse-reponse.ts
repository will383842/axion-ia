/**
 * Ce que la fiche et la page « Écrire à » promettent de la réponse de la personne (module PUR).
 *
 * 🔑 La phrase doit rester VRAIE. La règle (`decision.ts`) ne transmet les coordonnées à la personne
 * qu'avec un SIRET d'entreprise libre : sans SIRET, elle est seulement prévenue et Axion-IA.com
 * répond. La promesse des 4 heures ouvrées écrit donc la condition entière (`CONDITION_SIRET`), et n'est
 * faite que si `promesse` est vrai : mêmes conditions serveur que `enregistrerDemandePage` (interrupteurs
 * `equipe.informer_collaborateur` et `equipe.fenetre_rappel`, personne non en pause, accord de publication
 * v2 ou v3, pas d'opposition ; lu par `promesseQuatreHeures`). Sinon : rien promis. Jamais plus que la
 * notice de confidentialité (« Le collaborateur peut être informé… »).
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

/** La condition ENTIÈRE de la fenêtre de 4 heures (`decision.ts` : `avec_coordonnees`). Jamais « avec votre SIRET » seul. */
export const CONDITION_SIRET =
  "si vous indiquez le numéro SIRET d'une entreprise qui ne travaille pas encore avec Axion-IA.com";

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
          titre: `${phraseDelai(prenom, accord)}, ${CONDITION_SIRET}`,
          texte:
            "Dans tous les cas, Axion-IA.com vous répond ; passé ce délai, il prend le relais.",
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
    ? `Votre message arrive chez Axion-IA.com. ${phraseDelai(prenom, accord)}, ${CONDITION_SIRET}. Dans tous les cas, Axion-IA.com vous répond ; passé ce délai, il prend le relais.`
    : "Votre message arrive chez Axion-IA.com, qui vous répond.";
}

/** Sous le champ SIRET du formulaire ; vide quand la promesse n'est pas faite. */
export function aideSiretPromesse(prenom: string, promesse: boolean): string | null {
  return promesse
    ? `Si ce numéro est celui d'une entreprise qui ne travaille pas encore avec Axion-IA.com, ${prenom} peut vous joindre directement.`
    : null;
}

/** Réponse de la FAQ « Que se passe-t-il après mon message ? ». */
export function reponseFaqSuite(prenom: string, accord: AccordPersonne, promesse: boolean): string {
  return promesse
    ? `${phraseDelai(prenom, accord)} ${CONDITION_SIRET}. Dans tous les cas, Axion-IA.com vous répond ; passé ce délai, il prend le relais.`
    : "Axion-IA.com reçoit votre message et vous répond.";
}
