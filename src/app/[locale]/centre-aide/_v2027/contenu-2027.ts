/**
 * Surcouche de contenu du centre d'aide v2027 (PC-D14) : lue SEULEMENT par le nouveau corps, jamais par l'ancienne page.
 * Source : `38-legal-aide/CORRECTIONS-REGISTRE.md` (dépôt des plans, 16/12/2026). Chaque ligne retire un chiffre, un délai
 * ou un détail que le registre des faits interdit ou ne couvre pas. À VALIDER par Williams avant que ces textes
 * remplacent ceux de `transversal.ts` (tant que non validés, ils ne sont visibles qu'en aperçu admin).
 * Les titres, les slugs et les catégories ne changent pas : toutes les URL restent.
 */
import { DATE_MAJ_ARTICLES_AIDE } from "@/content/dates-editoriales-pages";
export interface CorrectionAide {
  readonly excerpt?: string;
  readonly body: string;
}

export const CORRECTIONS_AIDE: Readonly<Record<string, CorrectionAide>> = {
  "preparer-une-intervention": {
    body: "Une intervention Axion-IA.com réussie repose sur 4 préparatifs : (1) noter, pour toute votre entreprise et tous vos services, ce qui freine, ce qui coûte et ce qui peut rapporter plus, (2) inviter 1 décideur + 2-3 opérationnels concernés, (3) préparer un échantillon de données anonymisées (factures, e-mails, documents de travail) pour démos, (4) bloquer 1 journée complète sans réunions parallèles. Aucune installation logicielle n'est requise : l'intervenant arrive avec son équipement et ses modèles IA.",
  },
  "perimetre-audit-ia": {
    excerpt:
      "Le périmètre d'un audit IA Axion-IA.com : cartographie des process, opportunités IA scorées et chiffrées, plan d'implémentation priorisé.",
    body: "L'audit IA Axion-IA.com couvre : (1) cartographie de vos process actuels via interviews ; (2) identification des opportunités IA scorées ROI/complexité ; (3) chiffrage individuel de chaque opportunité (effort + coût + délai) ; (4) plan d'implémentation priorisé ; (5) recommandations gouvernance données + sourcing modèles. Livrable : un document PDF et un atelier de restitution.",
  },
  "phases-implementation": {
    body: "Un projet d'implémentation IA Axion-IA.com suit 4 phases : (1) cadrage technique : choix du modèle, architecture, données ; (2) prototype : version fonctionnelle sur jeu de données réel ; (3) tests utilisateurs : validation par 3-5 opérationnels ; (4) déploiement production : mise en service progressive. La durée va de quelques jours pour un projet simple à plusieurs mois pour une intégration complexe ; elle est précisée au devis.",
  },
  "facturation-tva": {
    excerpt: "Virement bancaire, TVA française 20 %, devis écrit.",
    body: "Axion-IA.com est une SAS française et applique la TVA française. Pour les clients professionnels de l'UE disposant d'un n° de TVA intracommunautaire valide : autoliquidation, facture sans TVA (art. 196 directive 2006/112/CE). Pour les clients français et les clients UE sans n° de TVA : TVA française à 20 %. Pour les clients hors UE : facture sans TVA (hors-champ). Un devis écrit, adapté à votre entreprise et à votre projet. Les conditions de paiement y figurent ; le règlement se fait par virement. La facture est livrée en PDF signé après la prestation.",
  },
  "securite-donnees": {
    excerpt: "Hébergement UE chez Hetzner, à Francfort, RGPD strict, pas de partage tiers.",
    body: "Toutes les données client sont hébergées chez Hetzner, à Francfort (UE). Aucun partage avec des tiers sans consentement explicite. Les modèles IA peuvent être hébergés chez vous (on-prem) ou sur infrastructure dédiée si requis. Politique RGPD complète : vos droits s'exercent comme le prévoit notre politique de confidentialité, DPO joignable à contact@axion-ia.com. Anonymisation systématique des échantillons utilisés pour démos.",
  },
  "support-post-livraison": {
    body: "Aucun support n'est inclus après la livraison : la mission s'arrête à la mise en production, avec le code et la documentation. Un contrat de maintenance optionnel est disponible sur devis.",
  },
};

/**
 * Date de dernière mise à jour affichée sur les articles (maquette du 19/12/2026). `iso` vient de la source unique
 * (`dates-editoriales-pages.ts`) ; `lisible` en est l'écriture (verrouillé par le test S5).
 */
export const MAJ_AIDE = { iso: DATE_MAJ_ARTICLES_AIDE, lisible: "19 déc. 2026" } as const;

export const FINALE_AIDE = {
  titre: { avant: "Une autre ", accent: "question", apres: " ?" },
  appui: "Un spécialiste de l’équipe Axion-IA.com vous répond.",
} as const;

export const HUB_AIDE = {
  titreMeta: "Centre d’aide : audit, formation, projet · Axion-IA.com",
  descriptionMeta:
    "Réponses pratiques : préparer une intervention, comprendre un audit IA. Facturation et TVA, sécurité des données, livraison : une page par question.",
  h1: { avant: "Centre d’aide : trouver une réponse ", accent: "rapide" },
  intro:
    "Des réponses courtes pour avancer vite vers plus de temps, de productivité et de rentabilité. Les thèmes : préparer la journée, comprendre l’audit, la mise en place, la facturation, la sécurité des données et la suite après la mise en service.",
  pourAllerPlusLoin: [
    { href: "/faq", libelle: "Toutes les questions fréquentes" },
    { href: "/journee-ia", libelle: "La Journée IA" },
    { href: "/mentions-legales", libelle: "Mentions légales" },
    { href: "/conditions-generales", libelle: "Conditions générales" },
  ],
} as const;
