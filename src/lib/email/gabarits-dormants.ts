/**
 * Gabarits d'e-mail EN SOMMEIL : inscrits (`types.ts`, `templates/index.tsx`,
 * aperçu, politique de l'outbox) mais qu'AUCUN code n'émet aujourd'hui.
 *
 * Pourquoi cette liste existe : un gabarit sans émetteur se « rebranche » vite, par
 * un simple appel à `enqueueEmail` portant son nom. Or chacun a une raison de dormir
 * (page inexistante, affirmation fausse, circuit non décidé). `gabarits-dormants.spec.ts`
 * rougit si un fichier de code, hors gabarits, aperçu, `types.ts`, `outbox-policy.ts`,
 * cite l'un de ces noms : on doit alors lever le sommeil ICI, avec une décision,
 * pas par accident.
 *
 * Un nom qui n'est plus dormant (un émetteur légitime est ajouté après décision)
 * se retire de cette liste dans la même PR.
 */

import {
  NOMS_APPEL_APPORTEUR,
  NOM_APPEL_DECISION_DECLARATION,
  NOM_APPEL_QUESTION_DECLARATION,
} from "./templates/demande-appel-noms";

/** Règle « appel réel » : les trois gabarits encore SANS émetteur (A2, A10a, A10b). Les huit autres sont émis par `emetteurs-appel.ts`. */
export const NOMS_APPEL_DORMANTS: readonly string[] = [
  NOMS_APPEL_APPORTEUR.rappelOffre,
  NOM_APPEL_QUESTION_DECLARATION,
  NOM_APPEL_DECISION_DECLARATION,
];

// Les noms sont écrits entre accents graves, non entre guillemets : la garde
// `aucun-gabarit-orphelin.spec.ts` cherche les noms dormants entre guillemets dans le
// code de production, et cette liste n'est pas un émetteur.
export interface GabaritDormant {
  /** Nom du gabarit tel qu'inscrit dans `EmailJobName`. */
  readonly nom: string;
  /** Pourquoi il ne doit pas être branché tel quel. */
  readonly motif: string;
}

export const GABARITS_DORMANTS: readonly GabaritDormant[] = [
  {
    nom: `payment-link`,
    motif: "Aucun circuit ne génère de lien de paiement à envoyer par e-mail.",
  },
  {
    nom: `payment-receipt`,
    motif:
      "Le reçu de paiement renvoie vers une page qui n'existe pas (audit des e-mails, §7) : à corriger avant tout branchement.",
  },
  {
    nom: `payment-failed`,
    motif: "Aucun circuit de relance d'un paiement échoué n'est décidé.",
  },
  {
    nom: `cancellation-confirmed-by-user`,
    motif: "Aucun parcours d'annulation par l'utilisateur n'existe qui l'émettrait.",
  },
  {
    nom: `force-majeure-notice`,
    motif: "Texte juridique non validé : il ne part qu'après décision du fondateur.",
  },
  {
    nom: `rgpd-effacement-confirme`,
    motif:
      "Il affirmerait un effacement qui n'a pas eu lieu : un effacement se confirme seulement après coup, par un circuit validé.",
  },
  // Règle « appel réel » (lot S3) : trois gabarits livrés au worker AVANT leur émetteur. Les noms sont lus dans
  // `templates/demande-appel-noms.ts` (module pur), pas recopiés : la liste ne peut pas dériver.
  ...NOMS_APPEL_DORMANTS.map((nom): GabaritDormant => ({
    nom,
    motif:
      "Règle « appel réel » : aucun émetteur n'est écrit ; le worker doit être en ligne sur un commit qui contient ces gabarits avant le premier envoi.",
  })),
];

export const NOMS_GABARITS_DORMANTS: readonly string[] = GABARITS_DORMANTS.map((g) => g.nom);
