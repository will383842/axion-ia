/**
 * Les prestations du hub de l'équipe, d'après la maquette validée (gabarit/final/maquette-hub.html, décision de
 * Will du 08/12/2026) : la Journée IA est la grande carte (« La porte d'entrée »), puis formations, intégration et
 * coaching. « Audit IA » n'y figure plus : l'audit est la moitié de la Journée IA. Aucun prix. Les adresses viennent
 * du SSOT des services (`src/content/services.ts`), sauf la Journée IA (page propre).
 */
import { SERVICE_BY_ID } from "@/content/services";

export type PrestationHubId = "journee" | "formations" | "integration" | "coaching";

export interface PrestationHub {
  id: PrestationHubId;
  href: string;
  /** Texte de la pilule du héros. */
  pilule: string;
  titre: string;
  texte: string;
  lien: string;
  /** Pastille de la grande carte seulement. */
  pastille?: string;
}

export const PRESTATIONS_HUB: readonly PrestationHub[] = [
  {
    id: "journee",
    href: "/journee-ia",
    pilule: "Journée IA",
    titre: "Journée IA",
    texte:
      "Une journée dans vos locaux pour savoir où l’IA vous fait gagner du temps, chiffres à l’appui.",
    lien: "Découvrir la Journée IA",
    pastille: "La porte d’entrée",
  },
  {
    id: "formations",
    href: SERVICE_BY_ID.formations.href,
    pilule: "Formations IA",
    titre: "Formations IA",
    texte: "Vos équipes apprennent l’IA sur vos propres cas, pas sur des exemples de manuel.",
    lien: "Voir les formations",
  },
  {
    id: "integration",
    href: SERVICE_BY_ID.implementation.href,
    pilule: "Intégration IA",
    titre: "Intégration IA",
    texte: "Nous branchons l’IA dans les logiciels que vous utilisez déjà.",
    lien: "Voir l’intégration",
  },
  {
    id: "coaching",
    href: SERVICE_BY_ID.unAUn.href,
    pilule: "Coaching IA",
    titre: "Coaching IA",
    texte: "Un accompagnement en tête à tête, à votre rythme, sur vos propres sujets.",
    lien: "Voir le coaching",
  },
];

export const PICTOS_PRESTATIONS_HUB: Readonly<Record<PrestationHubId, string>> = {
  journee: "ico-jour",
  formations: "ico-form",
  integration: "ico-integ",
  coaching: "ico-coach",
};
