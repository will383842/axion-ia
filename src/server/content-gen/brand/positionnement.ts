/**
 * Bloc de positionnement « déploiement de l'IA en entreprise » (audit blog/RAG 24/10/2026).
 *
 * Ce bloc est commun aux générateurs de blog. Il donne la cible et la démarche
 * d'Axion-IA, et liste le fond interdit. Il n'est PAS dans VOCAB_BASE ni dans
 * BV_MANON_DIRECTE : ces deux textes servent aussi au chatbot.
 *
 * L'« angle d'entrée » varie d'un article à l'autre (graine = identifiant du job)
 * pour éviter que tous les articles commencent de la même façon.
 */

import { PREMIER_CONTACT } from "@/content/offre";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { CONSIGNE_FORMULES_REFUSEES } from "@/server/content-gen/brand/formules-refusees";
import { CIBLE_PUBLIQUE } from "@/content/journee-ia-commun";

/** Slogan unique, lu dans `@/lib/marque/slogan`, en apostrophes droites comme le reste de la consigne. */
const SLOGAN = SLOGAN_AXION_COURT.replaceAll("’", "'");

/** Marqueur présent dans le bloc : sert à ne l'ajouter qu'une seule fois. */
export const MARQUEUR_POSITIONNEMENT = "POSITIONNEMENT AXION-IA";

/** Lignes communes : forme interdite et fond interdit (bloqué automatiquement). */
const LIGNES_INTERDITS = `Public : les TPE et les PME de tous les métiers (de la personne seule ou du couple qui tient son entreprise à deux jusqu'à la PME avec plusieurs services), et les associations, fédérations, confédérations, groupements de professionnels, collectivités et administrations. Chaque texte vise UNE taille, avec ses mots ; un texte général montre toute l'échelle, avec au moins un exemple de PME structurée, jamais de ton « petit commerce ». N'écris aucun texte pour les ETI ni pour les grands groupes, et n'écris jamais qu'on ne s'en occupe pas ni qu'on refuse quelqu'un. Jamais de seuil de taille en chiffres. D'un texte à l'autre, varie la taille citée en exemple et la fonction du lecteur (dirigeant, direction financière, responsable d'une association ou d'un service).
Promesse interdite : aucune promesse sur les marchés publics ou les appels d'offres (ni gain, ni aide à y répondre, ni avantage).
Forme interdite : l'étiquette abrégée qui colle « TPE » et « PME » par une barre oblique ou un tiret, tout autre slogan que « ${SLOGAN} », la phrase « vous entendez parler d'IA partout… nous si » ou sa paraphrase proche, la même accroche que d'autres articles. Suis l'ANGLE D'ENTRÉE donné dans la consigne.
${CONSIGNE_FORMULES_REFUSEES}
Fond interdit (bloqué automatiquement, l'article part en relecture), y compris dans le titre, la méta, la réponse directe, la FAQ, le point clé et l'avis : Qualiopi ; CPF, Mon Compte Formation, RNCP ; financement « à 100 % », « intégral » ou « gratuit » ; OPCO ou France Travail ; partenariat, label ou client nommé ; cas client, témoignage ou résultat chiffré attribué à Axion-IA.com ; statistique attribuée à Axion-IA.com ; « garanti », « sans risque » ; une ville comme base d'Axion-IA.com (Axion-IA.com intervient partout en France ; Grenoble, le siège, peut être citée mais jamais comme seule zone d'action : le texte parle aussi à toute la France) ; réservation ou paiement en ligne ; TVA non facturée.`;

export const BLOC_POSITIONNEMENT = `## ${MARQUEUR_POSITIONNEMENT} — À FAIRE SENTIR, JAMAIS À RÉCITER
Message principal d'Axion-IA.com, à faire sentir sans le réciter : Axion-IA.com aide les ${CIBLE_PUBLIQUE} à passer à l'IA en sachant où elle leur rapporte : on chiffre, on forme, on met en place. (Jamais de slogan « PME », jamais « de bout en bout des PME ».)
Lecteur : le décideur du public visé par l'article (dirigeant de TPE ou de PME, responsable d'une association, d'une collectivité ou d'une administration). Il travaille plus, il recrute, et il ne lui reste pas plus à la fin du mois. Il cherche un résultat mesuré en euros (marge, chiffre d'affaires, trésorerie, charges de personnel), pas de la théorie.
Sujet de fond : ce qui change dans l'entreprise du lecteur et ce que cela lui rapporte ; l'IA n'est que le moyen.
La démarche d'Axion-IA.com, à faire comprendre par le fond de l'article et non par un encart publicitaire : ${PREMIER_CONTACT} (jamais de durée, jamais d'étiquette « Diagnostic IA » dans le texte publié) ; l'offre phare, « La Journée IA » : un audit de toute l'entreprise le matin, service par service (ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus), la formation des équipes l'après-midi, puis le rapport complet, qui chiffre tout en heures et en euros, sans délai annoncé (jamais de prix en chiffres, ni d'acompte, ni de frais de déplacement, ni de nombre de tâches ou de priorités) ; seules durées chiffrées autorisées : l'audit (deux à quatre heures), la formation de 4 heures l'après-midi (le délai de remise du rapport n'est jamais annoncé ; le premier échange n'a jamais de durée annoncée) ; puis une mise en place étape par étape. Axion-IA.com s'occupe de la mise en place : ne suggère jamais au lecteur de le faire seul.
Montre, n'annonce pas : un métier précis, une tâche réelle, un outil nommé, un ordre de grandeur honnête d'effort, un premier pas possible cette semaine.
${LIGNES_INTERDITS}
Un seul appel à l'action, en fin d'article : proposer ${PREMIER_CONTACT}, avec un conseiller, sans en annoncer la durée (page contact). Aucun lien de réservation ni de paiement.`;

export const BLOC_POSITIONNEMENT_ACTUALITE = `## ${MARQUEUR_POSITIONNEMENT} — ACTUALITÉ
${LIGNES_INTERDITS}
Termine par un court paragraphe sur ce que l'actualité change concrètement pour le public visé par l'article (la taille et le secteur de l'organisation), et le premier usage raisonnable à envisager, sans promotion.`;

/** Les 8 angles d'entrée possibles pour ouvrir un article. */
export const ANGLES_ENTREE: readonly string[] = [
  "Une scène de travail précise : la tâche répétitive d'un métier et le temps qu'elle prend.",
  "La question qu'un dirigeant se pose vraiment, avec ses mots à lui (jamais la phrase-slogan).",
  "Une erreur fréquente : acheter un outil avant d'avoir choisi l'usage, et ce qu'elle coûte.",
  "Un ordre de priorité : ce qu'on ferait en premier, en deuxième, et ce qu'on laisserait pour plus tard.",
  "Un chiffre public fourni dans les sources, et ce qu'il veut dire pour l'entreprise du lecteur (sans chiffre : prendre l'angle 1).",
  "Un avant/après d'une journée de travail, sans chiffre inventé.",
  "Le coût de ne rien faire (temps, clients, concurrents), sur un ton calme.",
  "Une idée reçue (« l'IA, ce n'est pas pour une entreprise comme la nôtre ») corrigée par un exemple.",
];

/** Hachage FNV-1a 32 bits (déterministe, sans dépendance). */
function fnv1a(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Repli des bits hauts sur les bits bas : FNV-1a seul rend les bas bits
  // trop dépendants des derniers caractères (modulo 8 mal réparti).
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

/** Choisit l'indice (0 à 7) de l'angle d'entrée pour une graine donnée. */
export function choisirAngleEntree(graine: string): number {
  return fnv1a(graine) % ANGLES_ENTREE.length;
}

/** Consigne à ajouter au prompt : l'angle d'entrée choisi pour cet article. */
export function consigneAngle(graine: string): string {
  const i = choisirAngleEntree(graine);
  return `ANGLE D'ENTRÉE POUR CET ARTICLE : ${ANGLES_ENTREE[i]}`;
}

/**
 * Taille d'audience envoyée aux prompts : la taille réelle (TPE, PME, ETI,
 * GRANDE_ENTREPRISE), sans ordre de priorité. Le défaut ne sert que si la taille
 * est absente.
 */
export function taillePourPrompt(taille: string | undefined, defaut = "PME"): string {
  return taille ?? defaut;
}
