/** Les trois textes de la rémunération (plan 12, B.1), construits avec les chiffres lus. Mot pour mot. */
import { COMMISSION_QUALITATIVE } from "@/content/recrutement/commission-publique";

import type { ChiffresPages } from "./chiffres";

export const PHRASE_SANS_MONTANT = `Une commission sur chaque Journée IA payée, détaillée dans votre contrat.`;

export function formuleLongue(c: ChiffresPages): string {
  if (!c.affiches) return PHRASE_SANS_MONTANT;
  return `À titre indicatif, selon le contrat\u00a0: ${c.commission}\u00a0HT par Journée IA payée par le client, et ${c.taux} du montant HT des frais de mise en service payés par le client.`;
}

export function formuleCourte(c: ChiffresPages): string {
  if (!c.affiches) return PHRASE_SANS_MONTANT;
  return `${c.commission}\u00a0HT par Journée IA payée et ${c.taux} des frais de mise en service payés, à titre indicatif, selon le contrat.`;
}

/** Deux paragraphes (40 mots au plus chacun). Le détail (avoir, remise) est dans le contrat, pas ici (Will, 27/12/2026). */
export function conditions(c: ChiffresPages): readonly string[] {
  if (!c.affiches) return [COMMISSION_QUALITATIVE.prudence];
  return [
    "La commission est due quand le client a payé toute sa facture. Toutes les conditions sont écrites dans votre contrat, à lire avant de signer.",
    "Montants hors taxes, avant vos cotisations, pour une Journée IA vendue au prix public. Avec un SIREN actif, vous signez sans frais d'entrée ni exclusivité.",
  ];
}

export interface Repere {
  fort: string;
  texte: string;
}

/** La bande de repères sous le haut de page : les deux montants, les challenges, l'entrée libre. */
export function reperes(c: ChiffresPages): readonly Repere[] {
  return [
    ...(c.affiches
      ? [
          { fort: `${c.commission}\u00a0HT`, texte: "par Journée IA payée" },
          { fort: c.taux, texte: "des frais de mise en service payés" },
        ]
      : [{ fort: "Une commission", texte: "sur chaque Journée IA payée" }]),
    { fort: "Challenges", texte: "chaque mois, avec des primes en plus" },
    { fort: "Entrée libre", texte: "sans frais d'entrée ni exclusivité" },
  ];
}

export function mentionReperes(c: ChiffresPages): string {
  return c.affiches ? "À titre indicatif, selon le contrat." : "Selon le contrat.";
}

/** Les trois temps d'un challenge, écrits sur le dessin. Seule partie commune du bloc « challenges ». */
export const TEMPS_DU_CHALLENGE = [
  "Le règlement s'ouvre",
  "Vos Journées IA sont payées",
  "Une prime peut s'ajouter",
] as const;

/** Les flyers montrés dans la section « premier client » (miniatures de l'espace apporteur). */
export const FLYERS = [
  { fichier: "journee-ia", titre: "La Journée IA" },
  { fichier: "formation", titre: "Les formations IA" },
  { fichier: "audit", titre: "L'audit IA" },
  { fichier: "mise-en-place", titre: "La mise en place" },
] as const;

/** Les deux façons de remettre un flyer : l'intitulé est commun, le texte est propre à chaque page. */
export const PISTES = ["Autour de vous", "Entreprise par entreprise"] as const;

export const ETAPES_DU_FLYER = [
  "Imprimez vos flyers",
  "Remettez-les en main propre",
  "Déclarez l'entreprise qui dit oui",
] as const;

export const NOTE_DES_FLYERS =
  "Modèles présentés au nom d'une personne fictive. Contrat signé, vos flyers portent votre nom et se font imprimer en ligne, chez Vistaprint par exemple.";

/** Sous le montant d'un palier : la condition fait partie de la phrase. */
export function textePalier(nombre: number): string {
  return nombre === 1
    ? "pour 1 Journée IA payée par le client"
    : `pour ${nombre} Journées IA payées par les clients`;
}

export function mentionPaliers(): string {
  return "des frais de mise en service payés par le client, comptés à part. À titre indicatif, selon le contrat.";
}
