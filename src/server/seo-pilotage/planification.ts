/** Cadences du robot « pilotage SEO » (P4). Fichier léger : lisible par un test sans charger BullMQ. */

/** 06 h 37 à Paris : ni sur la minute 0 de `site-route-gsc` / `content-keyword-sync` (04:00 UTC). */
export const PATTERN_SEO_INGESTION = "37 6 * * *";
/** Rattrapage : jusqu'à 30 jours d'historique à :07, :27 et :47 (≈ 6 h pour 16 mois, voir `JOURS_PAR_PASSAGE`). */
export const PATTERN_SEO_RATTRAPAGE = "7,27,47 * * * *";
/** Purge : le dimanche, 03 h 17 à Paris. */
export const PATTERN_SEO_PURGE = "17 3 * * 0";
/** Inspection d'URL en rotation : tous les jours, 07 h 00 à Paris. */
export const PATTERN_SEO_INSPECTION = "0 7 * * *";
export const FUSEAU_SEO_PILOTAGE = "Europe/Paris";
/** Recalcul (P6a) : 07 h 07 à Paris, après l'ingestion de 06 h 37 ; jamais sur la minute 0. */
export const PATTERN_SEO_RECALCUL = "7 7 * * *";
/** Robots d'IA (P10) : tous les jours à 07 h 07 à Paris, après la collecte Search Console de 06 h 37. */
export const PATTERN_SEO_ROBOTS_IA = "7 7 * * *";
/** Suivi des résultats de la chaîne éditoriale (C12) : 08 h 17 à Paris, après la collecte de 06 h 37 et le recalcul de 07 h 07. */
export const PATTERN_CHAINE_SUIVI = "17 8 * * *";
/** Analyse hebdomadaire de la chaîne éditoriale (C15) : lundi 09 h 17 à Paris, après le suivi de 08 h 17. */
export const PATTERN_CHAINE_ANALYSE = "17 9 * * 1";
/** Panel GEO (P11) : jours ouvrés, 08 h 17 à Paris (3 questions par passage) ; jamais sur la minute 0. */
export const PATTERN_SEO_PANEL_GEO = "17 8 * * 1-5";
/** Relevé Bing (P17) : le lundi, 08 h 37 à Paris, hebdomadaire ; jamais sur la minute 0. Éteint par `BING_RELEVE_ENABLED`. */
export const PATTERN_SEO_BING_RELEVE = "37 8 * * 1";
/** Relevé Bing quotidien (P-bing-5) : 08 h 41 à Paris, jamais sur la minute 0. Éteint par `BING_RELEVE_ENABLED`. */
export const PATTERN_SEO_BING_RELEVE_JOUR = "41 8 * * *";
/** Cohortes de la porte qualité (Q12) : le lundi, 08 h 47 à Paris, après le suivi de 08 h 17. */
export const PATTERN_PORTE_COHORTES = "47 8 * * 1";
/** Opportunités (lot 1 SEO-GSC, P7) : le lundi, 10 h 07 à Paris, après la collecte, le recalcul et les relevés du lundi matin. */
export const PATTERN_SEO_OPPORTUNITES = "7 10 * * 1";
/** Propositions de titres et descriptions (lot 2) : le lundi, 10 h 27 à Paris, après les opportunités. Non branchée au lot 1. */
export const PATTERN_SEO_PROPOSITIONS = "27 10 * * 1";
/** Propositions de mise à jour d'articles (lot 22) : le lundi, 10 h 47 à Paris, après les opportunités (10 h 07). Éteinte par `MAJ_ARTICLES_OPPORTUNITES`. */
export const PATTERN_SEO_PROPOSITIONS_MAJ = "47 10 * * 1";
/** Mesure d'effet (lot 4) : tous les jours, 11 h 07 à Paris (relevés J+21 et J+28). Non branchée au lot 1. */
export const PATTERN_SEO_MESURE_EFFETS = "7 11 * * *";
/** Citabilité (lot 9, P12) : le lundi, 11 h 37 à Paris, après les opportunités ; jamais sur la minute 0. Éteinte par `CITABILITE_ENABLED`. */
export const PATTERN_SEO_CITABILITE = "37 11 * * 1";
/** Méta des pages statiques (lot 23) : tous les jours, 10 h 47 à Paris, AVANT la mesure d'effets de 11 h 07 qui la lit ; jamais sur la minute 0. */
export const PATTERN_SEO_META_STATIQUES = "47 10 * * *";
/** Exploration maison (lot 16) : tous les jours, 07 h 37 à Paris, après les robots d'IA de 07 h 07 ; jamais sur la minute 0. */
export const PATTERN_SEO_EXPLORATION = "37 7 * * *";
/** Exploration par dossier (lot 26) : le lundi, 07 h 57 à Paris, hebdomadaire ; jamais sur la minute 0. Éteinte par `EXPLORATION_DOSSIERS_ENABLED`. */
export const PATTERN_SEO_EXPLORATION_DOSSIERS = "57 7 * * 1";
/** Statistiques d'exploration Search Console (H12) : le lundi, 08 h 07 à Paris, hebdomadaire ; jamais sur la minute 0. Éteinte par `EXPLORATION_STATS_GSC_ENABLED`. */
export const PATTERN_SEO_STATS_EXPLORATION_GSC = "7 8 * * 1";
/** Sondeur des robots (H8) : tous les jours, 07 h 47 à Paris, après la collecte ; jamais sur la minute 0. Éteint par `EXPLORATION_SONDEUR_ROBOTS_ENABLED`. */
export const PATTERN_SEO_SONDEUR_ROBOTS = "47 7 * * *";
/** Sources du site (lot 31) : tous les jours, 09 h 57 à Paris, après la collecte et le recalcul ; jamais sur la minute 0. Éteinte par `SOURCES_SITE_ENABLED`. */
export const PATTERN_SEO_SOURCES_SITE = "57 9 * * *";

/** Sondes hors API (lot 15) : tous les jours, 09 h 07 à Paris ; les sondes lentes ne sont refaites que le mardi. Éteintes par `SEO_SONDES_ENABLED`. */
export const PATTERN_SEO_SONDES = "7 9 * * *";
/** Sonde entité (P-ia-13) : le 1er du mois, 10 h 17 à Paris ; jamais sur la minute 0. Éteinte par `ENTITE_SONDE_ENABLED`. */
export const PATTERN_SEO_ENTITE = "17 10 1 * *";
/** Rapport mensuel (P-mesure-10) : passage quotidien à 09 h 27 à Paris ; l'envoi part au 1er lundi du mois. Éteint par `SEO_RAPPORT_MENSUEL_ENABLED`. */
export const PATTERN_SEO_RAPPORT_MENSUEL = "27 9 * * *";
/**
 * Maillage par lots tournants (R9) : à 0 h, 4 h, 8 h, 12 h, 16 h et 20 h, minute 37 (Paris), soit 6 passages par jour ;
 * jamais sur la minute 0. Éteint par `LIENS_PILOTAGE_ENABLED`. Chaque passage lit 300 pages : en 14 jours,
 * 84 passages couvrent 25 200 pages, donc tout plan de moins de 25 200 pages (ceil(plan / 300) passages).
 */
export const PATTERN_SEO_LIENS = "37 0,4,8,12,16,20 * * *";
export const PASSAGES_LIENS_PAR_JOUR = 6;
/** Types de recherche image/vidéo/Discover/Actualités (lot 24) : tous les jours, 07 h 17 à Paris, après l'ingestion web de 06 h 37. Éteinte par `GSC_TYPES_ENABLED`. */
export const PATTERN_SEO_GSC_TYPES = "17 7 * * *";
/** Données horaires (P-gsc-4) : toutes les 3 h à la minute 13 (Paris). Éteinte par `GSC_HORAIRE_ENABLED`. */
export const PATTERN_SEO_GSC_HORAIRE = "13 */3 * * *";
/** Apparences dans les résultats (lot 24) : le mardi, 07 h 27 à Paris. Éteinte par `GSC_APPARENCES_ENABLED`. */
export const PATTERN_SEO_APPARENCES = "27 7 * * 2";
/** Avec l'archive jour × type (P-mesure-2) : tous les jours à 07 h 27. Allumée par `GSC_APPARENCES_ARCHIVE_ENABLED`. */
export const PATTERN_SEO_APPARENCES_QUOTIDIEN = "27 7 * * *";
/** Hôte (lot 25) : tous les jours, 07 h 27 à Paris ; jamais sur la minute 0. Éteinte par `HOTE_ENABLED`. */
export const PATTERN_SEO_HOTE = "27 7 * * *";
/** Contrôle des images (lot 30) : le lundi, 12 h 07 à Paris, après la citabilité de 11 h 37 ; jamais sur la minute 0. Éteint par `CONTROLE_IMAGES_ENABLED`. */
export const PATTERN_SEO_CONTROLE_IMAGES = "7 12 * * 1";

/** Tendances d'indexation (lot 29) : le lundi à 08 h 17 à Paris. Éteinte par `TENDANCES_INDEXATION_ENABLED`. */
export const PATTERN_SEO_TENDANCES = "17 8 * * 1";
/** Alertes e-mail immédiates (pilotage) : toutes les 6 h (01 h 47, 07 h 47, 13 h 47, 19 h 47 à Paris) ; jamais sur la minute 0. Éteintes par `CONTENT_PILOTAGE_ALERTES`. */
export const PATTERN_SEO_ALERTES = "47 1,7,13,19 * * *";
/**
 * Contrôle de cohérence du plan (V2-1) : 02 h 12, 03 h 12, 04 h 12, 05 h 12 et 06 h 12 à Paris. Chaque passage reprend au
 * curseur (budget de 20 min) ; une fois le jour terminé, les suivants sautent. Éteint par `SEO_COHERENCE_PLAN_ENABLED`.
 */
export const PATTERN_SEO_COHERENCE_PLAN = "12 2,3,4,5,6 * * *";
/** Battement de cœur (V2-2) : toutes les heures à la minute 23 (Paris) ; jamais sur la minute 0. Éteint par `SEO_BATTEMENT_ENABLED`. */
export const PATTERN_SEO_BATTEMENT = "23 * * * *";
/** Inventaire des adresses connues de Google (V2-4) : tous les jours à 06 h 52 à Paris, après l'ingestion de 06 h 37 ; jamais sur la minute 0. Éteint par `SEO_INVENTAIRE_ENABLED`. */
export const PATTERN_SEO_INVENTAIRE = "52 6 * * *";
/** Validateur JSON-LD (P-dc-1) : tous les jours à 08 h 22 à Paris ; jamais sur la minute 0. Éteint par `JSONLD_VALIDATEUR_ENABLED`. */
export const PATTERN_SEO_JSONLD_VALIDATEUR = "22 8 * * *";
/** Inspection hors liste (V2-4 b) : tous les jours à 07 h 52 à Paris, derrière l'`inspection` de 07 h 00 dans la même voie ; jamais sur la minute 0. Éteinte par `SEO_INSPECTION_HORS_LISTE_ENABLED`. */
export const PATTERN_SEO_INSPECTION_HORS_LISTE = "52 7 * * *";
/** Échantillon par famille d'URL (P-dc-7) : tous les jours à 08 h 12 à Paris, derrière l'inspection hors liste ; jamais sur la minute 0. Éteint par `INSPECTION_FAMILLES_ENABLED`. */
export const PATTERN_SEO_ECHANTILLON_FAMILLES = "12 8 * * *";
/** Étalonnage marque officielle (P-gsc-5) : le mercredi, 07 h 37 à Paris ; jamais sur la minute 0. Éteint par `GSC_MARQUE_OFFICIELLE_ENABLED`. */
export const PATTERN_SEO_ETALONNAGE_MARQUE = "37 7 * * 3";
/** Motifs d'exclusion par jour (V2-3, K5) : tous les jours à 08 h 32 à Paris, après l'inspection hors liste de 07 h 52 ; jamais sur la minute 0. Éteints par `SEO_MOTIFS_JOUR_ENABLED`. */
export const PATTERN_SEO_MOTIFS_JOUR = "32 8 * * *";
/** Propositions de correction par motif (V2-8, K10) : le lundi à 11 h 17 à Paris, hebdomadaire, après les opportunités de 10 h 07 ; jamais sur la minute 0. Éteintes par `SEO_PROPOSITIONS_MOTIFS_ENABLED`. */
export const PATTERN_SEO_PROPOSITIONS_MOTIFS = "17 11 * * 1";
/** Relevé horaire Cloudflare (P-obs-6) : toutes les heures à la minute 19 (Paris), après la fin de l'heure ; jamais sur la minute 0. Éteint par `EXPLORATION_HORAIRE_ENABLED`. */
export const PATTERN_SEO_ANALYTIQUE_HORAIRE = "19 * * * *";
/** Série quotidienne des résultats enrichis (N13) : tous les jours à 08 h 52 à Paris, après les deux inspections de 07 h ; jamais sur la minute 0. Éteinte par `SEO_ENRICHIS_SERIE_ENABLED`. */
export const PATTERN_SEO_ENRICHIS_SERIE = "52 8 * * *";
/** Plans du site (P-sitemap-1) : tous les jours à 08 h 29 à Paris, après les plans régénérés ; jamais sur la minute 0. Éteinte par `SEO_PLANS_DU_SITE_ENABLED`. */
export const PATTERN_SEO_PLANS_DU_SITE = "29 8 * * *";
/** Autres moteurs et IA (R18) : le lundi, 10 h 57 à Paris ; jamais sur la minute 0. Éteint par `SOURCES_TRAFIC_ENABLED`. */
export const PATTERN_SEO_SOURCES_TRAFIC = "57 10 * * 1";
/** Microsoft Clarity (R19) : le lundi, 11 h 57 à Paris (11 h 17 est pris par `propositions-motifs`) ; jamais sur la minute 0. Éteint par `CLARITY_LECTURE_ENABLED`. */
export const PATTERN_SEO_CLARITY = "57 11 * * 1";
/** Retraits des offres expirées vers Google (URL_DELETED) : tous les jours à 08 h 12 à Paris ; jamais sur la minute 0. Éteinte par `GOOGLE_INDEXING_API_ENABLED`. */
export const PATTERN_SEO_OFFRES_GOOGLE = "12 8 * * *";

/** Veille documentaire de Google (G2-2) : le 1er de chaque mois à 08 h 22 à Paris. Éteinte par `SEO_VEILLE_GOOGLE_ENABLED`. */
export const PATTERN_SEO_VEILLE_DOCS_GOOGLE = "22 8 1 * *";

/** Veille des incidents Google (G2-1) : tous les jours à 07 h 12 à Paris, après l'ingestion de 06 h 37 ; jamais sur la minute 0. Éteinte par `SEO_VEILLE_GOOGLE_ENABLED`. */
export const PATTERN_SEO_VEILLE_GOOGLE = "12 7 * * *";
/** Pages témoins (G6) : toutes les 20 min, une seule requête tant que la version servie ne change pas. Éteinte par `SEO_PAGES_TEMOINS_ENABLED`. */
export const PATTERN_SEO_PAGES_TEMOINS = "9,29,49 * * * *";

/** Performances dans l'IA générative (P-gsc-2) : tous les jours à 07 h 42 à Paris, après l'ingestion de 06 h 37 ; jamais sur la minute 0. Éteinte par `SEO_GSC_IA_GENERATIVE_ENABLED`. */
export const PATTERN_SEO_GSC_IA_GENERATIVE = "42 7 * * *";

/** E-mails de la Search Console (O12) : toutes les heures à la minute 33 (Paris) ; jamais sur la minute 0. Éteints par `SEO_EMAILS_GSC_ENABLED`. */
export const PATTERN_SEO_EMAILS_GSC = "33 * * * *";
