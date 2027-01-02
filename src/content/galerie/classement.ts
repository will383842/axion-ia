/**
 * Classement de la banque d'images `/fr/galerie` par THÈME (lot L3 du plan hub-2027).
 * DONNÉES SEULES : rien n'est lu ni affiché par le site tant que le lot L4 ne les branche pas.
 * Littéral pur, aucun import (même esprit que `images-masquees.ts`).
 *
 * 🔑 Chaque image a été REGARDÉE avant d'être rangée (3 décembre 2026) ; le classement se fait
 * sur ce que montre le visuel, pas sur son nom de fichier. Il reste à relire par une personne :
 * voir `docs/image-bank/hub-2027/classement.html` (vignettes par thème).
 *
 * Périmètre : les slugs PUBLIÉS aujourd'hui. Les anciens slugs qui redirigent en 301
 * (`redirections-g9-3.ts`) ne sont pas classés : on classe leur CIBLE. Ces cibles et les 11
 * fiches renommées par G9-3 ne sont pas dans la graine `seed-images.ts` : elles figurent dans
 * `SLUGS_HORS_GRAINE`. Le fichier image de ces fiches porte encore l'ancien nom.
 *
 * Les images MASQUÉES (`images-masquees.ts`) sont classées comme les autres : c'est à l'affichage
 * (lot L4) de les écarter, pas au classement. Jamais de vitrine masquée (test).
 *
 * « Mise en place sur mesure » (`implementations`) : chaque image reçoit exactement une tâche.
 * Les autres rubriques n'ont pas d'entrée par image, leur `module` suffit.
 * L'image « axion-ia-williams-jullin-portrait-salle-de-reunion » est en cours de retrait :
 * elle n'est classée nulle part et n'est dans aucune vitrine.
 */

const A = "axion-ia-";

export interface ThemeGalerie {
  readonly cle: string;
  readonly titre: string;
  readonly module: string;
  /** Tâche de la mise en place (`module === "implementations"`) ; absente pour une rubrique entière. */
  readonly theme?: string;
}

export const THEMES: ReadonlyArray<ThemeGalerie> = [
  { cle: "formations-ateliers", titre: "Formations et ateliers", module: "interventions" },
  { cle: "audit-ia", titre: "Audit IA", module: "audits" },
  { cle: "coaching-individuel", titre: "Coaching individuel", module: "un-a-un" },
  {
    cle: "emails-courrier",
    titre: "E-mails et courrier",
    module: "implementations",
    theme: "emails-courrier",
  },
  {
    cle: "devis-factures-relances",
    titre: "Devis, factures et relances",
    module: "implementations",
    theme: "devis-factures-relances",
  },
  {
    cle: "stocks-commandes",
    titre: "Stocks et commandes",
    module: "implementations",
    theme: "stocks-commandes",
  },
  {
    cle: "recrutement-arrivee-salarie",
    titre: "Recrutement et arrivée d'un salarié",
    module: "implementations",
    theme: "recrutement-arrivee-salarie",
  },
  {
    cle: "reunions-comptes-rendus",
    titre: "Réunions et comptes rendus",
    module: "implementations",
    theme: "reunions-comptes-rendus",
  },
  {
    cle: "veille-marches-publics",
    titre: "Veille et marchés publics",
    module: "implementations",
    theme: "veille-marches-publics",
  },
  {
    cle: "clients-ventes-service-client",
    titre: "Clients, ventes et service client",
    module: "implementations",
    theme: "clients-ventes-service-client",
  },
  {
    cle: "tableaux-de-bord-suivi",
    titre: "Tableaux de bord et suivi",
    module: "implementations",
    theme: "tableaux-de-bord-suivi",
  },
  { cle: "infographies", titre: "Infographies", module: "graphique" },
  { cle: "propositions", titre: "Nos propositions", module: "proposition" },
  { cle: "logo-identite", titre: "Logo et identité", module: "logo" },
  // Les villes se rangent par région (lot L5) : pas de vitrine ici.
  { cle: "villes", titre: "Nos villes, région par région", module: "ville" },
];

export const THEME_DES_IMAGES: Readonly<Record<string, string>> = {
  // — emails-courrier (8) —
  [`${A}boite-mail-liberte-automatisation-emails-ia-affiche`]: "emails-courrier",
  [`${A}cas-concret-classement-automatique-documents-carre`]: "emails-courrier",
  [`${A}cas-concret-emails-80-pourcent-traites-auto-carre`]: "emails-courrier",
  [`${A}envoi-message-numerique-automatique-campagne-email-affiche`]: "emails-courrier",
  [`${A}inondation-emails-mur-brisant-automatisation-ia-banniere`]: "emails-courrier",
  [`${A}traitement-courrier-intelligent-ia-3h-a-20min-affiche`]: "emails-courrier",
  [`${A}tri-emails-847-recus-1-compte-ia-carre`]: "emails-courrier",
  [`${A}tri-emails-inbox-3h-a-20min-entonnoir-ia-banniere`]: "emails-courrier",
  // — devis-factures-relances (13) —
  [`${A}cas-concret-impayes-relance-clients-automatique-argent-recupere-carre`]:
    "devis-factures-relances",
  [`${A}cas-concret-soirees-admin-devis-factures-automatiques-pme-carre`]:
    "devis-factures-relances",
  [`${A}devis-automatise-30-secondes-envoi-gain-temps-banniere`]: "devis-factures-relances",
  [`${A}devis-envoye-28-secondes-avant-raccrochage-client-affiche`]: "devis-factures-relances",
  [`${A}facturation-automatique-flux-ia-tva-zero-saisie-infographie`]: "devis-factures-relances",
  [`${A}flux-facturation-ia-zero-saisie-manuelle-infographie`]: "devis-factures-relances",
  [`${A}gestion-factures-comptabilite-capture-extraction-validation-ia-banniere`]:
    "devis-factures-relances",
  [`${A}relance-clients-boutique-sms-anniversaire-fidelisation-ia-carre`]:
    "devis-factures-relances",
  [`${A}relance-clients-nuit-virement-3200-euros-ia-carre`]: "devis-factures-relances",
  [`${A}relance-clients-zero-manuel-100-pourcent-automatique-carre`]: "devis-factures-relances",
  [`${A}tampon-validation-encre-terracotta-automatisation-documents-banniere`]:
    "devis-factures-relances",
  [`${A}transformation-chaos-devis-rentabilite-croissance-banniere`]: "devis-factures-relances",
  [`${A}validation-document-tampon-comptabilite-controle-ia-carre`]: "devis-factures-relances",
  // — stocks-commandes (9) —
  [`${A}cas-concret-saisie-commandes-unique-zero-erreur-carre`]: "stocks-commandes",
  [`${A}commande-farine-boulangerie-automatique-sans-saisie-carre`]: "stocks-commandes",
  [`${A}commande-fournisseur-45min-a-0min-automatique-boulangerie-carre`]: "stocks-commandes",
  [`${A}commande-fournisseur-5-etapes-ventes-stock-boulangerie-carre`]: "stocks-commandes",
  [`${A}gestion-stocks-boucherie-zero-rupture-zero-surstock-ia-carre`]: "stocks-commandes",
  [`${A}gestion-stocks-prevision-j45-commandes-automatiques-ia-infographie`]: "stocks-commandes",
  [`${A}optimisation-vente-viande-boucherie-flux-ia-carre`]: "stocks-commandes",
  [`${A}reduction-dechets-viande-300-a-47-euros-reassort-ia-carre`]: "stocks-commandes",
  [`${A}tableau-bord-boucherie-zero-invendu-zero-rupture-zero-calcul-carre`]: "stocks-commandes",
  // — recrutement-arrivee-salarie (5) —
  [`${A}meilleur-candidat-etoile-or-parmi-200-cv-3-min-banniere`]: "recrutement-arrivee-salarie",
  [`${A}onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere`]:
    "recrutement-arrivee-salarie",
  [`${A}recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere`]:
    "recrutement-arrivee-salarie",
  [`${A}selection-cv-200-candidatures-3-minutes-entonnoir-ia-banniere`]:
    "recrutement-arrivee-salarie",
  [`${A}selection-meilleur-candidat-pyramide-cv-ia-affiche`]: "recrutement-arrivee-salarie",
  // — reunions-comptes-rendus (7) —
  [`${A}cas-concret-comptes-rendus-reunions-automatiques-sans-effort-carre`]:
    "reunions-comptes-rendus",
  [`${A}compte-rendu-reunion-ecrit-automatiquement-equipe-bureau-banniere`]:
    "reunions-comptes-rendus",
  [`${A}reunion-1-heure-compte-rendu-4-minutes-ia-sablier-banniere`]: "reunions-comptes-rendus",
  [`${A}reunion-chaos-ia-clarifie-contexte-decision-actions-affiche`]: "reunions-comptes-rendus",
  [`${A}reunion-compte-rendu-ia-vue-aerienne-table-carre`]: "reunions-comptes-rendus",
  [`${A}transcription-audio-flux-donnees-ia-automatique-carre`]: "reunions-comptes-rendus",
  [`${A}transcription-reunion-microphone-60min-a-5min-ia-banniere`]: "reunions-comptes-rendus",
  // — veille-marches-publics (5) —
  [`${A}cas-concret-appel-offres-2h-au-lieu-2-semaines-carre`]: "veille-marches-publics",
  [`${A}cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre`]:
    "veille-marches-publics",
  [`${A}marches-publics-score-opportunites-dossier-prepare-ia-banniere`]: "veille-marches-publics",
  [`${A}veille-concurrentielle-847-sources-12-signaux-ia-banniere`]: "veille-marches-publics",
  [`${A}veille-marches-publics-47000-sources-opportunites-ia-banniere`]: "veille-marches-publics",
  // — clients-ventes-service-client (15) —
  [`${A}accueil-client-vip-automatique-onboarding-crm-banniere`]: "clients-ventes-service-client",
  [`${A}cas-concret-chatbot-service-client-24h-carre`]: "clients-ventes-service-client",
  [`${A}cas-concret-contenu-1-idee-5-posts-carre`]: "clients-ventes-service-client",
  [`${A}cas-concret-leads-reponse-4-minutes-conversion-carre`]: "clients-ventes-service-client",
  [`${A}cas-concret-onboarding-client-automatique-post-signature-carre`]:
    "clients-ventes-service-client",
  [`${A}cas-concret-score-sante-client-alerte-retention-carre`]: "clients-ventes-service-client",
  [`${A}crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre`]:
    "clients-ventes-service-client",
  [`${A}crm-scoring-contacts-action-automatique-bon-moment-banniere`]:
    "clients-ventes-service-client",
  [`${A}detection-profil-ideal-foule-ia-ne-cherche-pas-elle-trouve-carre`]:
    "clients-ventes-service-client",
  [`${A}generation-contenu-6-formats-4-minutes-brief-ia-infographie`]:
    "clients-ventes-service-client",
  [`${A}personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere`]:
    "clients-ventes-service-client",
  [`${A}pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere`]:
    "clients-ventes-service-client",
  [`${A}pipeline-marketing-lead-qualifie-scoring-crm-ia-banniere`]: "clients-ventes-service-client",
  [`${A}support-client-reclamation-reponse-ia-34-secondes-affiche`]:
    "clients-ventes-service-client",
  [`${A}traitement-reclamations-312-semaine-4-minutes-ia-banniere`]:
    "clients-ventes-service-client",
  // — tableaux-de-bord-suivi (20) —
  [`${A}5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere`]: "tableaux-de-bord-suivi",
  [`${A}analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere`]: "tableaux-de-bord-suivi",
  [`${A}architecture-groupe-international-consolidation-financiere-rh-banniere`]:
    "tableaux-de-bord-suivi",
  [`${A}automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre`]:
    "tableaux-de-bord-suivi",
  [`${A}automatisation-ia-benefices-concrets-mesurables-durables-banniere`]:
    "tableaux-de-bord-suivi",
  [`${A}automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`]:
    "tableaux-de-bord-suivi",
  [`${A}automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre`]:
    "tableaux-de-bord-suivi",
  [`${A}cas-concret-80-pourcent-flux-sans-intervention-carre`]: "tableaux-de-bord-suivi",
  [`${A}cas-concret-rapport-hebdomadaire-automatique-carre`]: "tableaux-de-bord-suivi",
  [`${A}cas-concret-tresorerie-previsionnelle-automatique-carre`]: "tableaux-de-bord-suivi",
  [`${A}cerveau-ia-analyse-donnees-60-min-a-4-min-carre`]: "tableaux-de-bord-suivi",
  [`${A}comparatif-actions-humaines-vs-automatisation-ia-7-etapes-infographie`]:
    "tableaux-de-bord-suivi",
  [`${A}dispatch-interventions-carte-technicien-bon-endroit-ia-banniere`]: "tableaux-de-bord-suivi",
  [`${A}equilibre-moins-effort-plus-resultats-optimisation-ia-carre`]: "tableaux-de-bord-suivi",
  [`${A}gain-productivite-45-pourcent-bureau-implementation-ia-banniere`]: "tableaux-de-bord-suivi",
  [`${A}planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere`]:
    "tableaux-de-bord-suivi",
  [`${A}prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere`]:
    "tableaux-de-bord-suivi",
  [`${A}rapport-performance-hebdomadaire-automatique-lundi-matin-banniere`]:
    "tableaux-de-bord-suivi",
  [`${A}reporting-executif-ca-1248000-euros-marge-leads-ia-banniere`]: "tableaux-de-bord-suivi",
  [`${A}williams-jullin-presentation-ia-controle-qualite-industrie`]: "tableaux-de-bord-suivi",
  // — 9 fiches de la banque 2026-12 (décembre 2026), regardées avant d'être rangées —
  [`${A}appels-offres-reponses-preparees-ia`]: "veille-marches-publics",
  [`${A}automatisation-devis-entreprise`]: "devis-factures-relances",
  [`${A}automatisation-publication-contenus`]: "clients-ventes-service-client",
  [`${A}commande-vocale-outils-entreprise-ia`]: "tableaux-de-bord-suivi",
  [`${A}crm-ia-suivi-clients-banniere`]: "clients-ventes-service-client",
  [`${A}sous-titrage-automatique-videos-ia`]: "reunions-comptes-rendus",
  [`${A}tri-traitement-emails-ia`]: "emails-courrier",
  [`${A}chatbot-ia-site-web-visiteurs`]: "clients-ventes-service-client",
  [`${A}referencement-seo-geo-visible-google-ia`]: "clients-ventes-service-client",
};

/** Slugs publiés qui ne sont pas dans la graine (cibles de 301 G9-3, fiches renommées). */
export const SLUGS_HORS_GRAINE: ReadonlyArray<string> = [
  `${A}cas-concret-emails-80-pourcent-traites-auto-carre`,
  `${A}cas-concret-classement-automatique-documents-carre`,
  `${A}cas-concret-saisie-commandes-unique-zero-erreur-carre`,
  `${A}cas-concret-appel-offres-2h-au-lieu-2-semaines-carre`,
  `${A}personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere`,
  `${A}cas-concret-chatbot-service-client-24h-carre`,
  `${A}cas-concret-leads-reponse-4-minutes-conversion-carre`,
  `${A}cas-concret-contenu-1-idee-5-posts-carre`,
  `${A}cas-concret-score-sante-client-alerte-retention-carre`,
  `${A}cas-concret-rapport-hebdomadaire-automatique-carre`,
  `${A}cas-concret-tresorerie-previsionnelle-automatique-carre`,
  `${A}cas-concret-80-pourcent-flux-sans-intervention-carre`,
  `${A}automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`,
  `${A}automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre`,
  `${A}automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre`,
  `${A}automatisation-ia-benefices-concrets-mesurables-durables-banniere`,
];

/**
 * Vitrines : 4 à 6 slugs par thème, CHOISIS EN OUVRANT L'IMAGE. Une vitrine ne montre ni prix,
 * ni montant, ni pourcentage promis, ni ville du siège, ni Grenoble, ni image masquée ; son slug
 * ne porte ni « euros », ni « pourcent », ni nombre de 2 chiffres ou plus (test).
 * Les images chiffrées restent dans leur thème (`THEME_DES_IMAGES`), pas en vitrine.
 *
 * ⚠️ Faute d'images conformes, des thèmes ont MOINS de 4 vitrines (liste `THEMES_A_COMPLETER`).
 * On n'a pas rempli avec des images chiffrées pour atteindre le compte : décision à prendre
 * par Will (nouvelle image sans chiffre, ou vitrine plus courte).
 */
export const VITRINES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "formations-ateliers": [
    `${A}photo-formation-ia-salle-conference-participants-eclairage`,
    `${A}photo-formation-ia-equipe-mixte-exercices-pratiques-resultat`,
    `${A}williams-jullin-journee-ia-sante`,
    `${A}williams-jullin-discussion-atelier-bureau`,
  ],
  "audit-ia": [
    `${A}audit-ia-cartographie-outils-existants-systeme-information-banniere`,
    `${A}audit-ia-identification-gains-potentiels-automatisation-banniere`,
    `${A}audit-ia-schema-bilan-forces-faiblesses-opportunites-carre`,
    `${A}audit-ia-entreprise-prete-intelligence-artificielle-banniere`,
    `${A}williams-jullin-plans-atelier-menuiserie`,
    `${A}williams-jullin-visite-atelier-industriel-tablette`,
  ],
  "coaching-individuel": [
    `${A}dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere`,
    `${A}dirigeant-1to1-moins-subir-plus-piloter-impact-durable-photo-banniere`,
    `${A}dirigeant-1to1-moins-stress-clarte-performance-photo-banniere`,
    `${A}equipe-1to1-une-personne-grandir-competence-performance-photo-carre`,
    `${A}williams-jullin-echange-atelier-ceramique`,
    `${A}williams-jullin-reunion-dirigeant`,
  ],
  "emails-courrier": [
    `${A}envoi-message-numerique-automatique-campagne-email-affiche`,
    `${A}inondation-emails-mur-brisant-automatisation-ia-banniere`,
  ],
  "devis-factures-relances": [
    `${A}validation-document-tampon-comptabilite-controle-ia-carre`,
    `${A}facturation-automatique-flux-ia-tva-zero-saisie-infographie`,
    `${A}transformation-chaos-devis-rentabilite-croissance-banniere`,
    `${A}relance-clients-boutique-sms-anniversaire-fidelisation-ia-carre`,
    `${A}cas-concret-soirees-admin-devis-factures-automatiques-pme-carre`,
  ],
  "stocks-commandes": [
    `${A}commande-farine-boulangerie-automatique-sans-saisie-carre`,
    `${A}commande-fournisseur-5-etapes-ventes-stock-boulangerie-carre`,
  ],
  "recrutement-arrivee-salarie": [`${A}selection-meilleur-candidat-pyramide-cv-ia-affiche`],
  "reunions-comptes-rendus": [
    `${A}reunion-chaos-ia-clarifie-contexte-decision-actions-affiche`,
    `${A}transcription-audio-flux-donnees-ia-automatique-carre`,
    `${A}compte-rendu-reunion-ecrit-automatiquement-equipe-bureau-banniere`,
    `${A}reunion-compte-rendu-ia-vue-aerienne-table-carre`,
    `${A}reunion-1-heure-compte-rendu-4-minutes-ia-sablier-banniere`,
    `${A}cas-concret-comptes-rendus-reunions-automatiques-sans-effort-carre`,
  ],
  "veille-marches-publics": [],
  "clients-ventes-service-client": [
    `${A}accueil-client-vip-automatique-onboarding-crm-banniere`,
    `${A}detection-profil-ideal-foule-ia-ne-cherche-pas-elle-trouve-carre`,
    `${A}pipeline-marketing-lead-qualifie-scoring-crm-ia-banniere`,
    `${A}cas-concret-onboarding-client-automatique-post-signature-carre`,
  ],
  "tableaux-de-bord-suivi": [
    `${A}rapport-performance-hebdomadaire-automatique-lundi-matin-banniere`,
    `${A}planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere`,
    `${A}equilibre-moins-effort-plus-resultats-optimisation-ia-carre`,
    `${A}automatisation-ia-benefices-concrets-mesurables-durables-banniere`,
    `${A}williams-jullin-presentation-ia-controle-qualite-industrie`,
    `${A}comparatif-actions-humaines-vs-automatisation-ia-7-etapes-infographie`,
  ],
  infographies: [
    `${A}graphique-roi-implementation-ia-pme-courbe-croissance`,
    `${A}graphique-processus-5-etapes-timeline-infographie`,
  ],
  propositions: [
    `${A}proposition-booster-productivite-equipes-automatiser-affiche`,
    `${A}proposition-ia-simplifie-interventions-photo-banniere`,
    `${A}proposition-moins-taches-plus-valeur-carre`,
    `${A}proposition-solutions-ia-chaque-realite-5-secteurs-banniere`,
    `${A}proposition-temps-vers-argent-croissance-photo-banniere`,
  ],
  "logo-identite": [
    `${A}logo-horizontal-fond-blanc`,
    `${A}logo-plat-couleur-fond-blanc-usage-standard-large`,
    `${A}logo-format-cercle-avatar-profil-linkedin-reseaux`,
    `${A}logo-horizontal-fond-blanc-bordure-orange`,
    `${A}icone-app-transparent`,
  ],
  villes: [],
};

/** Thèmes qui n'ont pas encore 4 vitrines conformes (voir le commentaire de `VITRINES`). */
export const THEMES_A_COMPLETER: ReadonlyArray<string> = [
  "emails-courrier",
  "stocks-commandes",
  "recrutement-arrivee-salarie",
  "veille-marches-publics",
  "infographies",
];

/**
 * Module des vitrines qui ne sont pas dans la graine (inféré du nom et du contenu du fichier).
 * À CONFIRMER par la requête de contrôle en lecture seule du plan (§ L3).
 */
export const MODULE_DES_VITRINES_HORS_GRAINE: Readonly<Record<string, string>> = {
  [`${A}dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere`]: "un-a-un",
  [`${A}dirigeant-1to1-moins-subir-plus-piloter-impact-durable-photo-banniere`]: "un-a-un",
  [`${A}dirigeant-1to1-moins-stress-clarte-performance-photo-banniere`]: "un-a-un",
  [`${A}equipe-1to1-une-personne-grandir-competence-performance-photo-carre`]: "un-a-un",
  [`${A}audit-ia-entreprise-prete-intelligence-artificielle-banniere`]: "audits",
  [`${A}graphique-processus-5-etapes-timeline-infographie`]: "graphique",
  [`${A}proposition-booster-productivite-equipes-automatiser-affiche`]: "proposition",
  [`${A}proposition-ia-simplifie-interventions-photo-banniere`]: "proposition",
  [`${A}proposition-moins-taches-plus-valeur-carre`]: "proposition",
  [`${A}proposition-solutions-ia-chaque-realite-5-secteurs-banniere`]: "proposition",
  [`${A}proposition-temps-vers-argent-croissance-photo-banniere`]: "proposition",
  [`${A}icone-app-transparent`]: "logo",
  [`${A}logo-horizontal-fond-blanc`]: "logo",
  [`${A}logo-horizontal-fond-blanc-bordure-orange`]: "logo",
};

/**
 * Familles de classement des 32 visuels « transformation » et « architecte IA » (décembre 2026,
 * lots banque-transfo-2026-12 et banque-archi-2026-12). Ces images sont du module `proposition` :
 * leur famille est donc portée ici, à part de `THEME_DES_IMAGES` (réservé aux 82 images de la
 * mise en place). DONNÉES SEULES, comme le reste du fichier : chaque image a été regardée avant
 * d'être rangée (test : classement.familles-2027.spec.ts).
 */
export interface FamilleGalerie {
  readonly cle: string;
  readonly titre: string;
}

export const FAMILLES_TRANSFORMATION: ReadonlyArray<FamilleGalerie> = [
  { cle: "charges-couts", titre: "Charges et coûts" },
  { cle: "marge-rentabilite", titre: "Marge et rentabilité" },
  { cle: "chiffre-affaires-ventes", titre: "Chiffre d'affaires et ventes" },
  { cle: "productivite", titre: "Productivité" },
  { cle: "transformation", titre: "Transformation" },
  { cle: "architecture-ia", titre: "Architecture IA" },
];

export const FAMILLE_DES_IMAGES_2027: Readonly<Record<string, string>> = {
  // — charges-couts (6) —
  [`${A}charges-de-personnel-allegees-ia-carre`]: "charges-couts",
  [`${A}couts-moins-de-saisie-d-erreurs-de-reprises-ia-carre`]: "charges-couts",
  [`${A}masse-salariale-croissance-sans-recruter-ia-carre`]: "charges-couts",
  [`${A}frais-generaux-administratif-allege-ia-carre`]: "charges-couts",
  [`${A}erreurs-de-saisie-donnees-d-un-outil-a-l-autre-ia-carre`]: "charges-couts",
  [`${A}plus-de-clients-moins-de-charges-ia-carre`]: "charges-couts",
  // — marge-rentabilite (5) —
  [`${A}marge-produire-autant-avec-moins-de-couts-ia-carre`]: "marge-rentabilite",
  [`${A}rentabilite-taches-automatisees-ia-carre`]: "marge-rentabilite",
  [`${A}resultat-compte-de-resultat-ia-carre`]: "marge-rentabilite",
  [`${A}couts-maitrises-marge-renforcee-ia-carre`]: "marge-rentabilite",
  [`${A}transformer-couts-en-marge-tache-par-tache-ia-carre`]: "marge-rentabilite",
  // — chiffre-affaires-ventes (5) —
  [`${A}chiffre-d-affaires-prospects-rendez-vous-ia-carre`]: "chiffre-affaires-ventes",
  [`${A}ventes-prospection-en-continu-ia-carre`]: "chiffre-affaires-ventes",
  [`${A}devis-envoyes-avant-vos-concurrents-ia-carre`]: "chiffre-affaires-ventes",
  [`${A}appels-d-offres-reponses-preparees-plus-vite-ia-carre`]: "chiffre-affaires-ventes",
  [`${A}tresorerie-devis-factures-relances-ia-carre`]: "chiffre-affaires-ventes",
  // — productivite (4) —
  [`${A}productivite-equipes-concentrees-sur-l-essentiel-ia-carre`]: "productivite",
  [`${A}faire-plus-a-effectif-egal-ia-carre`]: "productivite",
  [`${A}taches-repetitives-automatisation-de-bout-en-bout-ia-carre`]: "productivite",
  [`${A}delais-de-la-demande-a-la-reponse-sans-attente-ia-carre`]: "productivite",
  // — transformation (4) —
  [`${A}entreprise-change-de-dimension-ia-carre`]: "transformation",
  [`${A}des-resultats-pas-des-gadgets-ia-carre`]: "transformation",
  [`${A}concurrents-distances-prendre-de-l-avance-ia-carre`]: "transformation",
  [`${A}entreprise-augmentee-partout-en-france-ia-carre`]: "transformation",
  // — architecture-ia (8) —
  [`${A}architecte-ia-2027-structure-durable-carre`]: "architecture-ia",
  [`${A}architecte-ia-gagner-plus-outils-choisis-carre`]: "architecture-ia",
  [`${A}architecte-ia-proteger-la-marge-depenses-inutiles-carre`]: "architecture-ia",
  [`${A}architecte-ia-voir-loin-des-2027-carre`]: "architecture-ia",
  [`${A}architecte-ia-reduire-les-couts-bon-modele-carre`]: "architecture-ia",
  [`${A}architecte-ia-equipes-produisent-plus-donnees-connectees-carre`]: "architecture-ia",
  [`${A}architecte-ia-du-bricolage-au-solide-2027-carre`]: "architecture-ia",
  [`${A}architecte-ia-cap-rentabilite-feuille-de-route-carre`]: "architecture-ia",
};

/**
 * Familles des 27 fiches hors « mise en place » des lots banque-2026-12 et banque-services-2026-12
 * (décembre 2026) : la clé est celle d'un thème de `THEMES` (rubrique entière), pas une nouvelle
 * vue. Les 9 fiches « mise en place » de ces lots sont dans `THEME_DES_IMAGES`.
 * Chaque image a été rangée d'après ce qu'elle montre (test : classement.lots-2026-12.spec.ts).
 */
export const FAMILLE_DES_IMAGES_BANQUE_2026_12: Readonly<Record<string, string>> = {
  [`${A}assistant-ia-bras-droit-dirigeant`]: "propositions",
  [`${A}journee-ia-audit-formation-entreprise`]: "propositions",
  [`${A}audit-ia-gains-productivite-rentabilite`]: "audit-ia",
  [`${A}maitrise-couts-entreprise-ia`]: "audit-ia",
  [`${A}formation-intelligence-artificielle-equipes`]: "formations-ateliers",
  [`${A}coaching-ia-dirigeants-entreprise`]: "coaching-individuel",
  [`${A}associations-benevoles-ia-banniere`]: "infographies",
  [`${A}associations-benevoles-ia-carre`]: "infographies",
  [`${A}batiment-devis-chantier-ia-banniere`]: "infographies",
  [`${A}batiment-devis-chantier-ia-carre`]: "infographies",
  [`${A}bras-droit-ia-assistant-banniere`]: "infographies",
  [`${A}bras-droit-ia-assistant-carre`]: "infographies",
  [`${A}conseil-ia-taches-avant-logiciels-banniere`]: "infographies",
  [`${A}conseil-ia-taches-avant-logiciels-carre`]: "infographies",
  [`${A}devenir-apporteur-affaires-banniere`]: "infographies",
  [`${A}devenir-apporteur-affaires-carre`]: "infographies",
  [`${A}salaries-heures-rendues-ia-banniere`]: "infographies",
  [`${A}salaries-heures-rendues-ia-carre`]: "infographies",
  [`${A}espace-travail-ia-tableau-de-bord-banniere`]: "propositions",
  [`${A}journee-ia-audit-matin-formation-apres-midi-banniere`]: "propositions",
  [`${A}journee-ia-rapport-chiffre-plan-action-banniere`]: "propositions",
  [`${A}journee-ia-journee-deduite-mise-en-place-banniere`]: "propositions",
  [`${A}transformation-ia-entreprise-audit-formation-integration-banniere`]: "infographies",
  [`${A}transformation-ia-plus-de-chiffre-affaires-prospection-banniere`]: "infographies",
  [`${A}transformation-ia-plus-de-rentabilite-tache-par-tache-banniere`]: "infographies",
  [`${A}transformation-ia-plus-de-productivite-emails-relances-banniere`]: "infographies",
  [`${A}transformation-ia-charges-de-personnel-allegees-banniere`]: "infographies",
};

/** Les 12 visuels du lot banque-2027-01 (module `proposition`), rangés d'après ce qu'ils montrent. */
export const FAMILLE_DES_IMAGES_BANQUE_2027_01: Readonly<Record<string, string>> = {
  [`${A}puzzle-valide-relier-ia-aux-outils`]: "propositions",
  [`${A}livre-ouvert-catalogue-des-offres`]: "propositions",
  [`${A}usine-commerce-sante-ia-par-metier`]: "propositions",
  [`${A}page-article-blog-ia-en-entreprise`]: "propositions",
  [`${A}echange-a-table-coaching-ia`]: "coaching-individuel",
  [`${A}documents-classes-cas-concrets-ia`]: "propositions",
  [`${A}question-article-liste-idees-ia-au-travail`]: "propositions",
  [`${A}trois-fiches-offres-point-de-depart`]: "propositions",
  [`${A}exemples-types-devis-comptes-rendus-relances`]: "propositions",
  [`${A}prise-coche-bulle-branche-teste-explique`]: "propositions",
  [`${A}grue-cloche-mairie-camion-votre-metier`]: "propositions",
  [`${A}table-vue-de-dessus-vos-propres-dossiers`]: "coaching-individuel",
};

/** Phrase affichée à la place de toute licence sur un logo d'Axion IA (décision du propriétaire). */
export const MENTION_LOGO_DROITS_RESERVES =
  "Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé.";

/**
 * Vrai si l'image est un logo d'Axion IA : classée dans un thème dont le module est `logo`
 * (`THEMES` + `VITRINES`), ou listée « logo » hors graine, ou de module `logo` en base.
 * Même source que le classement : aucune liste en dur de plus.
 */
export function imageEstUnLogo(image: {
  slug?: string | null;
  slugCanonique?: string | null;
  module?: string | null;
}): boolean {
  if (image.module === "logo") return true;
  // Le slug d'une traduction peut différer du slug de l'image : les deux sont lus.
  return [image.slug, image.slugCanonique].some(
    (slug) =>
      !!slug &&
      (MODULE_DES_VITRINES_HORS_GRAINE[slug] === "logo" ||
        THEMES.some((t) => t.module === "logo" && (VITRINES[t.cle] ?? []).includes(slug))),
  );
}

/**
 * Groupe de proximité d'une image pour les « Images voisines » : sa famille 2027
 * (`FAMILLE_DES_IMAGES_2027`) ou, à défaut, son thème de mise en place (`THEME_DES_IMAGES`).
 * `null` si l'image n'est classée dans aucun des deux. Les clés ne se recoupent pas.
 */
export function groupeDeProximite(slug: string | null | undefined): string | null {
  if (!slug) return null;
  return (
    FAMILLE_DES_IMAGES_2027[slug] ??
    FAMILLE_DES_IMAGES_BANQUE_2026_12[slug] ??
    FAMILLE_DES_IMAGES_BANQUE_2027_01[slug] ??
    THEME_DES_IMAGES[slug] ??
    null
  );
}
