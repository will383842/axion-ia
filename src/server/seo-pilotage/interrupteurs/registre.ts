/**
 * Liste FERMÉE des interrupteurs du suivi SEO, codée une seule fois : le worker la relève à son
 * démarrage, la console l'affiche (Visibilité, onglet Santé). Module pur.
 *
 * Tenue égale à ce que `coolify-drapeau.yml` sait poser pour le SEO par
 * `tests/unit/ci/interrupteurs-seo-liste-fermee.spec.ts`, qui refuse aussi toute clé, tout jeton,
 * toute adresse et tout plafond.
 */

export type CibleInterrupteur = "site" | "worker" | "les-deux";

export interface InterrupteurSeo {
  readonly nom: string;
  /** Où on le POSE : garde de cible de `coolify-drapeau.yml` et tableau de R37. */
  readonly cible: CibleInterrupteur;
  /**
   * Qui le LIT, quand ce n'est pas l'endroit où on le pose. Vérifié contre le code, imports suivis
   * depuis le site et depuis le worker, par `tests/unit/ci/interrupteurs-seo-qui-les-lit.spec.ts`.
   */
  readonly lu?: CibleInterrupteur | "personne";
  readonly libelle: string;
}

/** Ce côté lit-il l'interrupteur ? Sinon, la console affiche « sans objet ». */
export function estLuPar(i: InterrupteurSeo, cote: "site" | "worker"): boolean {
  const lu = i.lu ?? i.cible;
  return lu === "les-deux" || lu === cote;
}

export const INTERRUPTEURS_SEO: ReadonlyArray<InterrupteurSeo> = [
  {
    nom: "CONTENT_PILOTAGE_SEO",
    cible: "les-deux",
    libelle: "Suivi Google et IA (interrupteur général)",
  },
  {
    nom: "CONTENT_PILOTAGE_ALERTES",
    cible: "worker",
    libelle: "E-mail groupé des problèmes sérieux",
  },
  {
    nom: "SEO_ALERTES_TELEGRAM_ENABLED",
    cible: "worker",
    libelle: "Alertes graves envoyées aussi sur Telegram",
  },
  {
    nom: "SEO_ALERTES_VALEUR_ENABLED",
    cible: "worker",
    libelle: "Alertes sur les fortes baisses de trafic",
  },
  {
    nom: "SEO_BATTEMENT_ENABLED",
    cible: "worker",
    libelle: "Alerte quand une tâche de suivi ne passe plus",
  },
  {
    nom: "SEO_EMAILS_GSC_ENABLED",
    cible: "worker",
    libelle: "Alerte sur les e-mails de la Search Console",
  },
  { nom: "SEO_RAPPORT_MENSUEL_ENABLED", cible: "worker", libelle: "Rapport mensuel par e-mail" },
  {
    nom: "GSC_TYPES_ENABLED",
    cible: "worker",
    libelle: "Résultats Google par type : images, vidéos, Discover, actualités",
  },
  { nom: "GSC_HORAIRE_ENABLED", cible: "worker", libelle: "Résultats Google heure par heure" },
  {
    nom: "GSC_MARQUE_OFFICIELLE_ENABLED",
    cible: "worker",
    libelle: "Part des recherches qui citent la marque",
  },
  {
    nom: "GSC_APPARENCES_ENABLED",
    cible: "worker",
    libelle: "Relevé des résultats enrichis dans Google",
  },
  {
    nom: "GSC_APPARENCES_ARCHIVE_ENABLED",
    cible: "les-deux",
    libelle: "Historique des résultats enrichis, jour par jour",
  },
  {
    nom: "GSC_APPARENCES_ALERTE_ENABLED",
    cible: "worker",
    libelle: "Alerte quand un type de résultat enrichi chute",
  },
  {
    nom: "GSC_APPARENCES_ALERTE_FRAICHE_ENABLED",
    cible: "worker",
    libelle: "Même alerte, avec les jours les plus récents",
  },
  {
    nom: "SEO_ENRICHIS_SERIE_ENABLED",
    cible: "worker",
    libelle: "Compte quotidien des résultats enrichis inspectés",
  },
  {
    nom: "SEO_ENRICHIS_ARCHIVE_ENABLED",
    cible: "les-deux",
    libelle: "Historique des résultats enrichis, page par page",
  },
  {
    nom: "SEO_GSC_IA_GENERATIVE_ENABLED",
    cible: "worker",
    libelle: "Résultats dans les réponses IA de Google",
  },
  {
    nom: "SEO_IMAGES_VIDEOS_ENABLED",
    cible: "les-deux",
    libelle: "Bloc et alertes sur les images et les vidéos",
  },
  {
    nom: "SEO_IMPORT_GSC_ENABLED",
    cible: "site",
    libelle: "Dépôt d'un export « Pages » de la Search Console",
  },
  {
    nom: "SEO_GSC_QUOTA_ENABLED",
    cible: "worker",
    libelle: "Compteur des appels à la Search Console",
  },
  {
    nom: "SEO_GSC_MULTIPROPRIETE_ENABLED",
    cible: "les-deux",
    libelle: "Lecture d'une autre propriété Search Console",
  },
  {
    nom: "SEO_GOOGLE_COMPTE_SERVICE_ENABLED",
    cible: "les-deux",
    libelle: "Connexion à Google par un compte de service",
  },
  {
    nom: "SEO_VEILLE_GOOGLE_ENABLED",
    cible: "worker",
    libelle: "Veille des incidents et de la documentation Google",
  },
  {
    nom: "GOOGLE_INDEXING_API_ENABLED",
    cible: "les-deux",
    libelle: "Envoi des offres d'emploi à Google",
  },
  {
    nom: "OFFRES_FIN_NOTIFIER_ENABLED",
    cible: "worker",
    libelle: "Fin des offres d'emploi signalée à Google",
  },
  {
    nom: "GSC_SITEMAPS_LECTURE_ENABLED",
    cible: "site",
    lu: "les-deux",
    libelle: "Lecture des plans du site déclarés à Google",
  },
  {
    nom: "GSC_SITEMAP_SUBMIT_ENABLED",
    cible: "les-deux",
    libelle: "Envoi des plans du site à Google",
  },
  {
    nom: "INSPECTION_FAMILLES_ENABLED",
    cible: "worker",
    libelle: "Pages lues mais non gardées par Google, par famille",
  },
  {
    nom: "INDEXATION_CANONIQUE_ALERT_ENABLED",
    cible: "worker",
    libelle: "Alerte quand Google retient une autre adresse",
  },
  {
    nom: "INDEXATION_STAGNANT_ALERT_ENABLED",
    cible: "worker",
    libelle: "Alerte quand la présence dans Google stagne",
  },
  {
    nom: "TENDANCES_INDEXATION_ENABLED",
    cible: "worker",
    libelle: "Historique des pages écartées par Google",
  },
  {
    nom: "SEO_INVENTAIRE_ENABLED",
    cible: "worker",
    libelle: "Inventaire des adresses connues de Google",
  },
  {
    nom: "SEO_INSPECTION_HORS_LISTE_ENABLED",
    cible: "worker",
    libelle: "Contrôle des adresses connues de Google hors du plan",
  },
  {
    nom: "SEO_MOTIFS_JOUR_ENABLED",
    cible: "worker",
    libelle: "Compte quotidien des pages écartées, par raison",
  },
  {
    nom: "SEO_MOTIFS_ALERTE_ENABLED",
    cible: "worker",
    libelle: "Alerte sur les pages nouvellement écartées",
  },
  {
    nom: "SEO_PROPOSITIONS_MOTIFS_ENABLED",
    cible: "worker",
    libelle: "Propositions de correction des pages écartées",
  },
  {
    nom: "SEO_AMELIORATIONS_ENABLED",
    cible: "site",
    libelle: "Améliorations conseillées par Google",
  },
  { nom: "SEO_404_FAMILLES_ENABLED", cible: "site", libelle: "Pages introuvables, par famille" },
  {
    nom: "SEO_EXPLOREES_ENABLED",
    cible: "site",
    libelle: "Essai sur les articles lus sans être gardés",
  },
  {
    nom: "SEO_PLANS_DU_SITE_ENABLED",
    cible: "worker",
    libelle: "Contrôle quotidien des plans du site",
  },
  {
    nom: "SEO_COHERENCE_PLAN_ENABLED",
    cible: "worker",
    libelle: "Contrôle quotidien de toutes les adresses du plan",
  },
  {
    nom: "SEO_ECART_PLAN_ENABLED",
    cible: "worker",
    libelle: "Écart entre les pages publiques et le plan du site",
  },
  {
    nom: "SEO_PLANS_CORRECTION_AUTO_ENABLED",
    cible: "les-deux",
    libelle: "Retrait automatique d'adresses des plans du site",
  },
  { nom: "SEO_PLANS_DECOUPAGE_ENABLED", cible: "site", libelle: "Découpage des plans d'images" },
  {
    nom: "SITEMAP_LASTMOD_REEL_ENABLED",
    cible: "site",
    libelle: "Vraies dates de modification dans les plans du site",
  },
  {
    nom: "SEO_EMPREINTES_ENABLED",
    cible: "worker",
    lu: "les-deux",
    libelle: "Relevé des vraies dates de modification",
  },
  {
    nom: "SEO_CORRECTIONS_AUTO_ENABLED",
    cible: "les-deux",
    libelle: "Corrections automatiques du jour",
  },
  { nom: "SEO_CORRECTEUR_ENABLED", cible: "site", libelle: "Corrections confiées à l'équipe SEO" },
  {
    nom: "SEO_VALIDER_CORRECTION_ENABLED",
    cible: "site",
    libelle: "Validation d'une correction à l'écran",
  },
  {
    nom: "SEO_VERIFICATEUR_ENABLED",
    cible: "worker",
    libelle: "Vérification des changements après 7, 14 et 28 jours",
  },
  {
    nom: "SEO_REGISTRE_RECETTES_ENABLED",
    cible: "worker",
    libelle: "Suivi des corrections qui ont fait leurs preuves",
  },
  {
    nom: "SEO_MESURE_PR_ENABLED",
    cible: "worker",
    libelle: "Effet des changements de code sur le trafic",
  },
  { nom: "SEO_REDIRECTIONS_ENABLED", cible: "site", libelle: "Redirections validées à l'écran" },
  {
    nom: "KB_FACT_REDIRECTIONS_ESSAI",
    cible: "site",
    libelle: "Essai de redirection de deux fiches retirées",
  },
  {
    nom: "KB_FACT_FUSION_THEMES",
    cible: "worker",
    lu: "les-deux",
    libelle: "Regroupement des fiches d'un thème en une page",
  },
  {
    nom: "HOTE_ENABLED",
    cible: "worker",
    libelle: "Contrôle du serveur, du nom de domaine et du certificat",
  },
  {
    nom: "HOTE_SOUS_DOMAINES_ENABLED",
    cible: "worker",
    libelle: "Liste des sous-domaines visibles",
  },
  {
    nom: "SEO_SONDES_ENABLED",
    cible: "worker",
    libelle: "Contrôles quotidiens des pages et des espaces privés",
  },
  {
    nom: "SEO_PAGES_TEMOINS_ENABLED",
    cible: "worker",
    libelle: "Pages témoins comparées après chaque mise en ligne",
  },
  {
    nom: "SEO_ROBOTS_DIFF_ENABLED",
    cible: "worker",
    libelle: "Alerte quand le fichier robots.txt change",
  },
  {
    nom: "ROBOTS_NOINDEX_LISIBLE_ENABLED",
    cible: "les-deux",
    libelle: "Pages hors Google laissées lisibles par les robots",
  },
  { nom: "SEO_CONTROLES_CI", cible: "site", libelle: "Résultats des contrôles du code à l'écran" },
  { nom: "SEO_JOURNAL_DEPLOIEMENTS_ENABLED", cible: "site", libelle: "Journal des mises en ligne" },
  {
    nom: "SEO_DEPLOIEMENTS_RELEVE_ENABLED",
    cible: "les-deux",
    lu: "personne",
    libelle: "Relevé des mises en ligne (sans effet aujourd'hui)",
  },
  {
    nom: "CONTROLE_PUBLICATION_ENABLED",
    cible: "worker",
    libelle: "Contrôle de chaque page juste après sa publication",
  },
  {
    nom: "JSONLD_VALIDATEUR_ENABLED",
    cible: "les-deux",
    libelle: "Contrôle des données structurées",
  },
  { nom: "LIENS_PILOTAGE_ENABLED", cible: "worker", libelle: "Contrôle des liens internes" },
  {
    nom: "EXTERNAL_LINKS_MONITOR_ENABLED",
    cible: "worker",
    libelle: "Contrôle des liens vers d'autres sites",
  },
  { nom: "CONTROLE_IMAGES_ENABLED", cible: "worker", libelle: "Contrôle des images des pages" },
  {
    nom: "IMAGES_DOUBLONS_ENABLED",
    cible: "worker",
    libelle: "Liste des images en double ou inutilisées",
  },
  {
    nom: "SEO_ECRAN_IMAGES_ENABLED",
    cible: "site",
    libelle: "Bloc « Contrôle des images » à l'écran",
  },
  {
    nom: "OG_ARTICLE_CARTE_ENABLED",
    cible: "site",
    libelle: "Image de partage propre à chaque article",
  },
  { nom: "PSI_BUREAU_ENABLED", cible: "worker", libelle: "Vitesse des pages sur ordinateur" },
  {
    nom: "EXPLORATION_MAISON_ENABLED",
    cible: "worker",
    libelle: "Passages des robots sur le site",
  },
  {
    nom: "EXPLORATION_DOSSIERS_ENABLED",
    cible: "worker",
    libelle: "Passages des robots, dossier par dossier",
  },
  {
    nom: "EXPLORATION_HORAIRE_ENABLED",
    cible: "worker",
    libelle: "Erreurs et passages des robots, heure par heure",
  },
  {
    nom: "EXPLORATION_SONDEUR_ROBOTS_ENABLED",
    cible: "worker",
    libelle: "Ce que voient les robots, et en combien de temps",
  },
  {
    nom: "EXPLORATION_STATS_GSC_ENABLED",
    cible: "worker",
    libelle: "Lecture de l'export « Statistiques d'exploration »",
  },
  {
    nom: "CLOUDFLARE_DERIVE_ENABLED",
    cible: "worker",
    libelle: "Alerte quand les réglages Cloudflare changent",
  },
  { nom: "BING_RELEVE_ENABLED", cible: "les-deux", libelle: "Résultats dans Bing" },
  {
    nom: "BING_RELEVE_ELARGI_ENABLED",
    cible: "worker",
    libelle: "Relevé Bing élargi : liens reçus et réglages",
  },
  {
    nom: "BING_VOLUMES_ENABLED",
    cible: "worker",
    libelle: "Nombre de recherches par mot-clé, selon Bing",
  },
  {
    nom: "BING_MEDECIN_ENABLED",
    cible: "worker",
    libelle: "Pages inconnues de Bing signalées à Bing",
  },
  {
    nom: "BING_QUOTA_GARDE_ENABLED",
    cible: "les-deux",
    libelle: "Arrêt des envois à Bing avant la limite du jour",
  },
  {
    nom: "CITABILITE_ENABLED",
    cible: "les-deux",
    lu: "worker",
    libelle: "Note de citabilité des pages par les IA",
  },
  {
    nom: "PANEL_GEO_V2_ENABLED",
    cible: "les-deux",
    libelle: "Questions posées aux IA, trois fois par mois",
  },
  {
    nom: "ENTITE_SONDE_ENABLED",
    cible: "worker",
    libelle: "Mêmes informations sur l'entreprise partout",
  },
  {
    nom: "SEO_DOSSIER_BING_IA_ENABLED",
    cible: "site",
    libelle: "Dernier dépôt Bing IA transmis à l'équipe SEO",
  },
  {
    nom: "SEO_FICHE_EQUIPE4_ENABLED",
    cible: "site",
    libelle: "Lignes en plus dans la lecture mensuelle",
  },
  { nom: "SOURCES_SITE_ENABLED", cible: "worker", libelle: "Visites et erreurs par page" },
  {
    nom: "SOURCES_SITE_INDEXNOW_ENABLED",
    cible: "worker",
    libelle: "Pages modifiées signalées à IndexNow",
  },
  {
    nom: "SOURCES_TRAFIC_ENABLED",
    cible: "les-deux",
    libelle: "Visites venues des autres moteurs et des IA",
  },
  {
    nom: "CLARITY_LECTURE_ENABLED",
    cible: "les-deux",
    libelle: "Gêne des visiteurs, page par page",
  },
  { nom: "PROSPECTS_ARRIVEE_ENABLED", cible: "site", libelle: "Page d'arrivée des prospects" },
  {
    nom: "PROSPECTS_OBJECTIFS_ENABLED",
    cible: "worker",
    libelle: "Objectifs atteints par page d'arrivée",
  },
  {
    nom: "PROSPECTS_VALEUR_ENABLED",
    cible: "site",
    libelle: "Rendez-vous, devis et Journées IA par page d'arrivée",
  },
  { nom: "MAJ_ARTICLES_ACTIVE", cible: "les-deux", libelle: "Mise à jour d'articles déjà publiés" },
  {
    nom: "MAJ_ARTICLES_OPPORTUNITES",
    cible: "les-deux",
    libelle: "Propositions de mise à jour d'articles",
  },
  {
    nom: "ACTUALITES_PART_PROPRE_ENABLED",
    cible: "worker",
    libelle: "Actualités trop proches de leur source retenues",
  },
  {
    nom: "SUJETS_CIBLES_ENABLED",
    cible: "worker",
    libelle: "Page visée et priorité de chaque mot-clé",
  },
  {
    nom: "SUJETS_VOLUME_PRIORITAIRE_ENABLED",
    cible: "worker",
    libelle: "Mots-clés les plus recherchés d'abord",
  },
  {
    nom: "SUJETS_MOTCLE_PAR_TYPE_ENABLED",
    cible: "les-deux",
    lu: "worker",
    libelle: "Mot-clé choisi selon le type de contenu",
  },
  {
    nom: "SUJETS_MOTS_CLES_PROBLEMES_ENABLED",
    cible: "les-deux",
    lu: "worker",
    libelle: "Sujets tirés des problèmes rencontrés",
  },
  {
    nom: "SUJETS_VILLES_ORGANISATIONS_ENABLED",
    cible: "les-deux",
    lu: "worker",
    libelle: "Sujets « ville » ouverts aux organisations",
  },
  {
    nom: "VILLES_PORTE_QUALITE_ACTIVE",
    cible: "les-deux",
    libelle: "Contrôle de qualité des pages de villes",
  },
  {
    nom: "DEPARTEMENTS_VIDES_NOINDEX_ENABLED",
    cible: "site",
    lu: "les-deux",
    libelle: "Départements sans contenu retirés de Google",
  },
  {
    nom: "SEO_ARTICLES_VILLE_ENABLED",
    cible: "site",
    libelle: "Relevé des articles « mot-clé et ville »",
  },
  {
    nom: "IDENTITE_SANS_DATE_CREATION_ENABLED",
    cible: "les-deux",
    lu: "site",
    libelle: "Présentation de l'entreprise sans date de création",
  },
  { nom: "VIDEOS_SITE_ENABLED", cible: "les-deux", libelle: "Pages vidéos du site" },
  { nom: "SEO_SERIES_DATEES_ENABLED", cible: "worker", libelle: "Historique daté des mesures" },
  {
    nom: "SEO_CONSERVATION_A_BLANC_ENABLED",
    cible: "worker",
    libelle: "Compte des vieilles mesures, sans rien effacer",
  },
  {
    nom: "SEO_CONSERVATION_PURGE_ENABLED",
    cible: "worker",
    libelle: "Suppression des vieilles mesures",
  },
];

type Env = Readonly<Record<string, string | undefined>>;

/** Thèmes connus de `themeAFusionner` (`prisma/seeds/content-gen/fusion-kb-theme.ts`), trop lourd à charger ici. */
const THEMES_FUSIONNABLES: ReadonlyArray<string> = ["ai-act"];

/** Même règle que le code qui lit l'interrupteur : `"true"` EXACT, sauf le regroupement d'un thème. */
export function interrupteurAllume(nom: string, env: Env): boolean {
  if (nom !== "KB_FACT_FUSION_THEMES") return env[nom] === "true";
  const themes = (env[nom] ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return themes.length === 1 && THEMES_FUSIONNABLES.includes(themes[0]!);
}
