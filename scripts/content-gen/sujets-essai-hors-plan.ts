/**
 * Sujets régionaux réservés à l'essai de la chaîne (essai-chaine-souple.ts, `--ids=R1,R2`).
 * HORS PLAN : jamais dans PLAN_COMPLET, ni dans le CSV des titres, ni dans le tirage sans `--ids`.
 */
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";

export const SUJETS_ESSAI_HORS_PLAN: ReadonlyArray<SujetPlan365> = [
  {
    n: 1,
    jourCible: "2026-12-01",
    id: "R1",
    question:
      "Décolletage dans la vallée de l'Arve : répondre plus vite aux demandes de devis avec l'IA",
    motCle: "IA décolletage devis",
    intention: "information",
    modele: "guide",
    cta: "journee-ia",
    cible: "PME",
    secteurSlug: "industrie_logistique",
    activiteSlug: "implementation",
    titreDate: false,
    angle:
      "Décidez quelles étapes d'une demande de devis en décolletage préparer avec l'IA, du plan reçu à la réponse relue par votre chiffreur.",
    liensInternes: [
      "/fr/implementation/par-fonction/ventes-prospection",
      "/fr/implementation/documents",
      "/fr/secteurs/industrie_logistique",
    ],
    metaTitre: "Décolletage : devis plus rapides avec l'IA",
    realisationIds: ["CV-07", "CV-08", "CV-09"],
  },
  {
    n: 2,
    jourCible: "2026-12-01",
    id: "R2",
    question: "Plasturgie à Oyonnax : mieux traiter les non-conformités avec l'IA",
    motCle: "IA plasturgie non-conformité",
    intention: "information",
    modele: "guide",
    cta: "journee-ia",
    cible: "PME",
    secteurSlug: "industrie_logistique",
    activiteSlug: "implementation",
    titreDate: false,
    angle:
      "Décidez comment noter chaque non-conformité en plasturgie, en suivre la cause et vérifier la correction, la décision restant à votre atelier.",
    liensInternes: [
      "/fr/implementation/par-fonction/metier-production",
      "/fr/implementation/processus",
      "/fr/secteurs/industrie_logistique",
    ],
    metaTitre: "Plasturgie : suivre les non-conformités",
    realisationIds: ["SP-07", "AO-26", "ME-34"],
  },
];
