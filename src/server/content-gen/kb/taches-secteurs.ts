/**
 * Tâches concrètes par secteur (champ `taches` de la matrice des douleurs).
 *
 * Chaque entrée : « tâche : avant → après ». Rien ne part sans l'accord de la personne. Aucun chiffre.
 * Au moins 8 par secteur : jamais seulement les devis. Les secteurs qui en regroupent deux
 * (BTP et immobilier ; industrie et logistique) donnent les deux moitiés.
 * Module PUR : de la donnée seulement. Utilisé par `prompt-augmentation.ts` (une seule fiche de
 * secteur à la fois, derrière `guideConvictionActif()`) ; aucune page ne le lit.
 */

import { CLIENT_SECTORS } from "@/content/sectors";
import type { Secteur } from "./sector-pain-matrix";

export const TACHES_PAR_SECTEUR: Readonly<Record<Secteur, readonly string[]>> = {
  comptabilite_finance: [
    "Relances de pièces manquantes : un e-mail par client → relances préparées par dossier.",
    "Saisie des factures et relevés : ressaisie → pré-saisie lue sur la pièce, à contrôler.",
    "Rapprochement bancaire : pointage ligne à ligne → propositions d'appariement à valider.",
    "Questions courantes des clients : chercher dans trois outils → réponse préparée avec ses sources.",
    "Comptes rendus de rendez-vous client : notes en vrac → compte rendu et liste de tâches.",
    "Lettres de mission et courriers : modèle adapté à la main → trame pré-remplie à relire.",
    "Commentaire des tableaux de bord : page blanche → premier commentaire, chiffres contrôlés.",
    "Veille fiscale et sociale : abonnements non lus → résumé par type de client.",
    "Planning de charge de l'équipe en période fiscale : tableur → proposition équilibrée.",
    "Relances d'honoraires impayés : oubliées → préparées chaque semaine.",
  ],
  btp_immobilier: [
    "Devis : montage ligne à ligne → première trame à partir de la description du chantier ; les prix restent ceux de l'artisan.",
    "Relances de devis non signés : oubliées → liste et messages préparés.",
    "Relances de situations et factures : de mémoire → selon l'échéancier.",
    "Comptes rendus de chantier : notes en vrac → compte rendu structuré à partir d'une dictée.",
    "Planning chantiers et équipes : refait à chaque aléa → proposition à arbitrer.",
    "Mémoire technique d'appel d'offres : les mêmes pièces recomposées → trame à partir des références de l'entreprise.",
    "Suivi des attestations (assurances, qualifications) : relevés manuels → alertes d'échéance.",
    "Photos et réserves de chantier : dispersées dans les téléphones → classées par chantier, rapport prêt.",
    "Bons de livraison et factures fournisseurs : ressaisis → pré-saisis, contrôlés.",
    "Tri des demandes reçues par le site : appels pour un « petit dépannage » hors cible → questions posées avant le rappel.",
    "Annonces : texte à partir de rien → brouillon à partir de la fiche du bien, vérifié (aucune information inventée).",
    "Demandes de visite : appels et e-mails → réponses préparées et créneaux proposés.",
    "Qualification des contacts : tri à la main → questions posées avant la visite.",
    "Dossiers locataires : pièces vérifiées une à une → liste des pièces manquantes (la décision reste humaine).",
    "Relances de loyers et de charges : manuelles → préparées.",
    "Procès-verbaux d'assemblée : rédaction longue → trame à valider.",
    "Courriers aux copropriétaires : modèle par modèle → pré-remplis.",
    "Échéances de mandats et de diagnostics : agenda → alertes.",
    "Réponses aux e-mails d'information : une par une → brouillons.",
  ],
  restauration_hotellerie: [
    "Planning du personnel : le tableur du dimanche soir → proposition à ajuster.",
    "Réponses aux avis : en retard → brouillons personnalisés à valider.",
    "Demandes d'informations et de groupes (allergènes, accès, privatisation) : appels et e-mails → réponses préparées.",
    "Commandes fournisseurs : au jugé → proposition selon les ventes passées, validée par le chef.",
    "Fiches techniques et allergènes : documents éparpillés → à jour et retrouvables.",
    "Relevés d'hygiène : papier → listes de contrôle et rappels.",
    "Annonces de recrutement saisonnier : page blanche → brouillon.",
    "Carte et menus en plusieurs langues : traduction à la main → brouillons relus (allergènes relus par un humain).",
    "Relances de devis de séminaires et de groupes : oubliées → préparées.",
    "Briefing d'équipe : oral → mémo écrit.",
  ],
  sante_medecine: [
    "Prise et confirmation de rendez-vous : standard saturé → créneaux proposés, validés par le secrétariat (sans saisie de symptômes).",
    "Rappels de rendez-vous : SMS à la main → préparés depuis l'agenda.",
    "Courriers administratifs (attestations, convocations) : rédigés un à un → modèles pré-remplis à relire.",
    "Comptes rendus de réunion d'équipe : notes → synthèse à valider.",
    "Réponses aux e-mails non médicaux (horaires, accès, tarifs) : répétitives → brouillons.",
    "Planning des équipes et des gardes : à la main → proposition à ajuster.",
    "Stocks et commandes en pharmacie : relevés → alertes et propositions, décision du pharmacien.",
    "Veille réglementaire : circulaires lues en diagonale → résumé de ce qui concerne le cabinet.",
    "Documents qualité et protocoles : classeurs → retrouvés et mis à jour plus vite.",
    "Informations pratiques pour le site ou l'affichage : page blanche → brouillon validé par le praticien.",
  ],
  juridique: [
    "Premiers jets de courriers types et mises en demeure : rédigés à chaque fois → trame relue intégralement.",
    "Comparaison de deux versions d'un contrat : relecture ligne à ligne → liste des différences à vérifier.",
    "Résumé de pièces volumineuses : lecture complète → synthèse contrôlée point par point.",
    "Collecte de pièces auprès du client : allers-retours d'e-mails → liste demandée en une fois.",
    "Suivi des délais : agendas dispersés → rappels centralisés.",
    "Comptes rendus de rendez-vous : notes → compte rendu à valider.",
    "Veille sur la matière du cabinet : abonnements non lus → résumé.",
    "Relevés de temps et facturation : reconstitués en fin de mois → pré-remplis depuis l'agenda.",
    "Réponses sur l'état d'un dossier : une par une → brouillons.",
    "Formalités récurrentes : formulaires ressaisis → pré-remplis, contrôlés.",
  ],
  commerce_retail: [
    "Fiches produits : écrites une à une → brouillons depuis les caractéristiques du fournisseur, relus.",
    "Réponses aux avis : oubliées → brouillons à valider.",
    "Questions clients (livraison, retours) : e-mails un par un → réponses préparées.",
    "Réassort : tableur et intuition → propositions de commande à valider.",
    "Newsletters et publications : page blanche → brouillons.",
    "Litiges et retours : au cas par cas → trame de réponse selon le cas.",
    "Planning des vendeurs et saisonniers : à la main → proposition.",
    "Factures fournisseurs : ressaisies → pré-saisies.",
    "Annonces de recrutement saisonnier : brouillon.",
  ],
  industrie_logistique: [
    "Chiffrage sur cahier des charges : lecture et recomposition → synthèse et trame de devis.",
    "Bons de commande clients en tous formats : ressaisis → lus et pré-saisis.",
    "Rapports de non-conformité : rédigés en fin de poste → trame à partir d'une dictée.",
    "Procédures et documentation technique : dossiers éparpillés → recherche en langage courant dans vos documents.",
    "Historique des pannes : introuvable → retrouvé par machine.",
    "Relances fournisseurs : e-mails → préparées.",
    "Comptes rendus de réunion de production : notes → actions listées.",
    "Accueil des nouveaux opérateurs : transmission orale → questions-réponses tirées des procédures.",
    "Veille sur les normes : documents → points qui concernent le site.",
    "Cotations : critères ressaisis → trame de réponse depuis la demande.",
    "Documents de transport : ressaisis → pré-saisis, contrôlés.",
    "« Où en est ma livraison ? » : appels répétés → réponse préparée depuis le statut.",
    "Réclamations : dossiers recomposés → trame et pièces listées.",
    "Planning des conducteurs : à la main → proposition, les règles de temps de conduite vérifiées par l'exploitant.",
    "Relances de facturation : préparées.",
    "Échéances (visites techniques, FIMO et FCO des conducteurs) : alertes.",
    "Demandes de devis logistiques mal renseignées : rappels → questions posées d'emblée.",
  ],
  artisanat_services: [
    "Devis : le soir → trame préparée depuis la demande, prix fixé par l'artisan.",
    "Relances de factures : au hasard → selon les échéances.",
    "Messages et appels manqués pendant une intervention : rappels le soir → réponse d'attente préparée, rappel planifié.",
    "Agenda des interventions : remanié à chaque urgence → proposition.",
    "Commandes de fournitures : de mémoire → liste préparée.",
    "Réponses aux avis : brouillons.",
    "Attestations et documents d'assurance : alertes d'échéance.",
    "Publications sur les réseaux (chantiers terminés) : brouillons à partir des photos.",
    "Annonce pour recruter un apprenti : brouillon.",
  ],
  rh_recrutement: [
    "Annonces : page blanche → brouillon inclusif à valider.",
    "Questions d'entretien : préparées à la main → proposées à partir de la fiche de poste, ajustées par le recruteur.",
    "Réponses aux candidats (accusés, refus) : modèles personnalisés.",
    "Planification des entretiens : allers-retours → créneaux proposés.",
    "Comptes rendus d'entretien : notes → trame.",
    "Livret d'accueil et questions des nouveaux : documents → questions-réponses.",
    "Contrats et documents d'entrée : pré-remplis, contrôlés.",
    "Veille en droit du travail : résumé.",
    "Contenus marque employeur : brouillons.",
  ],
  collectivites_public: [
    "Réponses aux courriers et e-mails d'usagers : une par une → brouillons validés par l'agent.",
    "Comptes rendus de commissions : notes → trame (la version officielle reste humaine).",
    "Rapports et notes internes : compilation → brouillons.",
    "Veille et appels à projets : recherches → liste filtrée.",
    "Préparation de pièces de marché : relecture → synthèse et liste de contrôle.",
    "Questions fréquentes du site (horaires, démarches) : répétées → à jour.",
    "Réservations de salles et d'équipements : tableur → proposition.",
    "Courriers types et attestations : modèles.",
    "Bulletin municipal et réseaux : brouillons.",
  ],
};

/**
 * Sérialise UNE fiche de secteur (ses tâches) pour le prompt. Jamais toutes les fiches.
 * Rend `""` si le secteur est inconnu.
 */
function libelleSecteur(secteur: Secteur): string {
  return CLIENT_SECTORS.find((c) => c.slug === secteur)?.labelFr ?? secteur.replace(/_/g, " ");
}

export function serialiserFicheSecteur(secteur: Secteur): string {
  const taches = TACHES_PAR_SECTEUR[secteur];
  if (!taches || taches.length === 0) return "";
  return [
    `=== SECTEUR VISÉ : ${libelleSecteur(secteur)} ===`,
    "Un seul secteur par contenu. Tâches concrètes de ce métier (avant → après) : choisissez-en UNE, nommez-la, et variez d'un contenu à l'autre. Rien ne part sans l'accord de la personne.",
    ...taches.map((t) => `- ${t}`),
  ].join("\n");
}
