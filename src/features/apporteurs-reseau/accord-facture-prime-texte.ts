/**
 * Réseau d'apporteurs — le texte que l'apporteur accepte, et que l'on garde comme preuve (avec les cinq
 * points qui le suivent). Module pur. TOUTE modification d'un mot crée une version 2 : on ne réécrit
 * jamais la version 1.
 */
import { createHash } from "node:crypto";

export const VERSION_TEXTE_ACCORD = 1;

export const TITRE_POINTS_ACCORD = "Ce que cela veut dire :";

export const phraseAccord = (titre: string): string =>
  `J'autorise Axion-IA.com à établir, en mon nom et pour mon compte, la facture de ma prime du challenge « ${titre} ». Cet accord vaut aussi pour les compléments de cette prime et pour les corrections de ces factures. Il ne vaut pour rien d'autre et ne change pas mon contrat.`;

export const POINTS_ACCORD: readonly string[] = [
  "Vous recevez chaque facture par e-mail. Vous la retrouvez dans votre espace.",
  "Vous avez 30 jours pour nous signaler une erreur. Sans message de votre part, la facture est acceptée. Une erreur de calcul se corrige aussi après.",
  "La facture reste la vôtre : vous la déclarez comme vos autres factures. Si elle porte de la TVA, c'est vous qui la reversez.",
  "Si une erreur de TVA vient de nous, nous la corrigeons et nous en prenons les conséquences en charge, comme pour vos commissions.",
  "Vous pouvez retirer cet accord à tout moment, en nous écrivant à contact@axion-ia.com. Les factures déjà faites restent valables.",
];

export const texteAccord = (titre: string): string =>
  [phraseAccord(titre), TITRE_POINTS_ACCORD, ...POINTS_ACCORD.map((p) => `- ${p}`)].join("\n");

export const empreinteAccord = (texte: string): string =>
  createHash("sha256").update(texte, "utf8").digest("hex");

/** Le courriel que l'équipe envoie quand l'espace est fermé : la personne répond « Oui, j'accepte ». */
export const courrielAccord = (e: { prenom: string; titre: string; montant: string }): string =>
  [
    `Bonjour ${e.prenom}, votre prime du challenge « ${e.titre} » est de ${e.montant} hors taxes. Pour vous éviter d'écrire une facture, nous pouvons l'établir en votre nom. Si vous êtes d'accord, répondez « Oui, j'accepte » à ce message.`,
    "",
    texteAccord(e.titre),
  ].join("\n");
