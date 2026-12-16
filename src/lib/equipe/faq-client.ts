/**
 * FAQ « client » d'une fiche de collaborateur (module PUR) : les questions qu'un dirigeant, une DRH ou une
 * DSI pose vraiment (« Qui contacter à Nantes pour former mon équipe à l'IA ? »), jamais « apporteur ».
 * Réponses courtes, en deux phrases, tirées des textes déjà validés du gabarit : la personne présente
 * Axion-IA.com et met en relation, elle ne réalise pas la prestation ; Axion-IA.com prend en charge.
 * Aucun prix, aucun délai ni chiffre autre que la fenêtre de 4 heures de la personne (`fenetre-rappel.ts`).
 */
import type { QuestionFiche } from "./contenu";
import { localiserDansDepartement } from "./departements";
import { FENETRE_RAPPEL_MINUTES_OUVREES } from "./fenetre-rappel";

export interface LieuFaqClient {
  ville?: string | undefined;
  departement?: string | null | undefined;
  /** Pays hors de France. */
  pays?: string | undefined;
}

const HEURES_FENETRE = FENETRE_RAPPEL_MINUTES_OUVREES / 60;

/** « à Nantes », « au Havre », « dans le Rhône » (ville masquée), « (Belgique) » ; vide si aucun lieu. */
function lieuPhrase(l: LieuFaqClient): string {
  if (l.pays?.trim()) return `en ${l.pays.trim()}`;
  const v = (l.ville ?? "").trim();
  if (v) {
    if (v.startsWith("Le ")) return `au ${v.slice(3)}`;
    if (v.startsWith("Les ")) return `aux ${v.slice(4)}`;
    return `à ${v}`;
  }
  return localiserDansDepartement(l.departement) ?? "";
}

export function faqClient(
  prenom: string,
  accord: "f" | "m" | "n",
  lieu: LieuFaqClient,
): QuestionFiche[] {
  const ou = lieuPhrase(lieu);
  const role =
    accord === "f"
      ? "collaboratrice"
      : accord === "m"
        ? "collaborateur"
        : "collaboratrice ou collaborateur";
  const ici = ou ? ` ${ou}` : "";
  return [
    {
      id: "faq-client-contact",
      question: `Qui contacter${ici} pour former mon équipe à l'IA ?`,
      answer: `${prenom}, ${role} d'Axion-IA.com${ici}, vous met en relation avec Axion-IA.com. Axion-IA.com prend ensuite en charge la mission : la Journée IA analyse votre entreprise, puis la formation de votre équipe la prolonge.`,
      origine: "client",
    },
    {
      id: "faq-client-automatiser",
      question: `Comment automatiser des tâches dans mon entreprise${ici} ?`,
      answer: `Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre entreprise et débouche sur des solutions concrètes. ${prenom} vous met en relation avec Axion-IA.com pour la lancer.`,
      origine: "client",
    },
    {
      id: "faq-client-role",
      question: `Que fait ${prenom} pour moi ?`,
      answer: `${prenom} présente Axion-IA.com et vous met en relation avec l'équipe. ${prenom} ne réalise pas la mission : Axion-IA.com la prend en charge.`,
      origine: "client",
    },
    {
      id: "faq-client-suite",
      question: "Que se passe-t-il après mon message ?",
      answer: `${prenom} dispose de ${HEURES_FENETRE} heures ouvrées pour vous répondre. Passé ce délai, Axion-IA.com reprend la main et vous répond.`,
      origine: "client",
    },
  ];
}
