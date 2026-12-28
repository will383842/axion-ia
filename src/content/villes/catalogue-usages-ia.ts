/**
 * Catalogue d'usages concrets de l'IA pour une entreprise, par fonction et par métier.
 *
 * Sert de réserve éditoriale aux pages de villes : chaque ville choisit quelques usages
 * de secteurs compatibles, puis les réécrit avec ses propres mots. Les textes sont
 * volontairement simples : un dirigeant non technique doit comprendre la tâche décrite,
 * sans jargon. Aucun chiffre, aucune promesse de résultat.
 */

/** Vocabulaire de secteurs partagé par le catalogue et les villes. */
export const SECTEURS_USAGES = [
  "services-aux-entreprises",
  "conseil",
  "banque-finance",
  "assurance",
  "it-numerique",
  "logiciel-edition",
  "cybersecurite",
  "juridique",
  "communication-medias",
  "audiovisuel",
  "jeu-video",
  "mode-luxe",
  "commerce-detail",
  "e-commerce",
  "logistique",
  "transport",
  "maritime-portuaire",
  "sante",
  "biotech",
  "pharmacie",
  "chimie",
  "agroalimentaire",
  "viticulture",
  "agriculture-elevage",
  "construction-batiment",
  "industrie-manufacturiere",
  "mecanique-precision",
  "automobile",
  "aeronautique",
  "energie",
  "environnement",
  "tourisme",
  "hotellerie-restauration",
  "arts-creatif-design",
  "formation-enseignement",
  "recherche",
  "artisanat",
  "professions-liberales",
  "associations",
  "textile",
  "horlogerie",
  "porcelaine-ceramique",
  "bioeconomie",
  "immobilier",
  "administration-publique",
  "defense",
] as const;

export type SecteurUsage = (typeof SECTEURS_USAGES)[number];

/** Fonctions de l'entreprise couvertes par le catalogue. */
export const FONCTIONS_USAGES = [
  "direction",
  "commercial",
  "marketing",
  "comptabilité-finance",
  "RH",
  "DSI-informatique",
  "achats",
  "production",
  "logistique-stocks",
  "qualité",
  "juridique-conformité",
  "service-client",
  "administratif",
  "formation",
  "direction-générale-TPE",
  "métiers-bâtiment",
  "métiers-restauration-hôtellerie",
  "métiers-santé",
  "métiers-commerce-de-détail",
  "métiers-artisanat",
  "métiers-transport",
  "métiers-industrie",
  "métiers-agriculture-agroalimentaire",
  "métiers-immobilier",
  "métiers-associations",
  "métiers-professions-libérales",
  "métiers-tourisme",
  "métiers-éducation",
] as const;

export type FonctionUsage = (typeof FONCTIONS_USAGES)[number];

export type CibleUsage = "TPE" | "PME" | "TPE+PME";

export interface UsageIA {
  readonly id: string;
  readonly fonction: FonctionUsage;
  readonly cibles: CibleUsage;
  /** Secteurs concernés, ou "tous" quand l'usage ne dépend pas du métier. */
  readonly secteurs: ReadonlyArray<SecteurUsage> | "tous";
  /** Une phrase simple, comprise par un dirigeant non technique. */
  readonly titre: string;
  /** « Aujourd'hui… demain… » en une seule phrase. */
  readonly avantApres: string;
}

export const CATALOGUE_USAGES_IA: ReadonlyArray<UsageIA> = [
  // ─── Direction ───────────────────────────────────────────────────────────
  {
    id: "dir-synthese-hebdo",
    fonction: "direction",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une synthèse hebdomadaire prépare vos points de direction.",
    avantApres:
      "Aujourd'hui vous reconstituez la semaine à la main, demain un résumé est prêt à relire.",
  },
  {
    id: "dir-veille-marche",
    fonction: "direction",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une veille simple suit les mouvements de votre marché.",
    avantApres: "Aujourd'hui la veille se fait par hasard, demain une note régulière la rassemble.",
  },
  {
    id: "dir-note-decision",
    fonction: "direction",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une note d'aide à la décision prépare vos choix importants.",
    avantApres:
      "Aujourd'hui les options se comparent de tête, demain une note les met côte à côte.",
  },
  {
    id: "dir-priorites",
    fonction: "direction",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Vos demandes sont triées par urgence et par importance.",
    avantApres: "Aujourd'hui tout arrive en vrac, demain une liste classe ce qui compte vraiment.",
  },
  {
    id: "dir-comite",
    fonction: "direction",
    cibles: "PME",
    secteurs: "tous",
    titre: "La préparation des comités de pilotage prend moins de temps.",
    avantApres:
      "Aujourd'hui le dossier se monte pièce par pièce, demain il part d'une trame remplie.",
  },

  // ─── Direction générale de TPE ───────────────────────────────────────────
  {
    id: "dgt-premiers-pas",
    fonction: "direction-générale-TPE",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Un premier projet d'assistant est cadré à votre mesure.",
    avantApres:
      "Aujourd'hui vous ne savez pas par où commencer, demain une première étape simple est choisie.",
  },
  {
    id: "dgt-taches-repetitives",
    fonction: "direction-générale-TPE",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les tâches répétitives de votre semaine sont repérées.",
    avantApres:
      "Aujourd'hui elles se répètent sans être nommées, demain une liste les montre et les allège.",
  },
  {
    id: "tableau-bord-simple",
    fonction: "direction-générale-TPE",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Un tableau de bord simple remplace votre fichier tableur.",
    avantApres:
      "Aujourd'hui tout tient dans un fichier, demain un écran unique montre l'essentiel.",
  },
  {
    id: "dgt-aides",
    fonction: "direction-générale-TPE",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les aides et dispositifs utiles à votre activité sont suivis.",
    avantApres: "Aujourd'hui les annonces se perdent, demain une veille simple les rassemble.",
  },

  // ─── Commercial ──────────────────────────────────────────────────────────
  {
    id: "com-appels-offres-veille",
    fonction: "commercial",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une veille repère les appels d'offres qui vous concernent.",
    avantApres:
      "Aujourd'hui ils se découvrent au dernier moment, demain une liste arrive chaque semaine.",
  },
  {
    id: "com-appels-offres-dossier",
    fonction: "commercial",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les dossiers de réponse aux appels d'offres se remplissent plus vite.",
    avantApres:
      "Aujourd'hui chaque dossier repart de zéro, demain une trame réutilise vos réponses.",
  },
  {
    id: "com-crm",
    fonction: "commercial",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Un CRM intelligent résume chaque échange avec un client.",
    avantApres: "Aujourd'hui l'historique est éparpillé, demain une fiche raconte la relation.",
  },
  {
    id: "com-devis",
    fonction: "commercial",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les devis se préparent à partir de vos anciens documents.",
    avantApres:
      "Aujourd'hui le devis se refait ligne par ligne, demain une base propose les postes.",
  },
  {
    id: "com-relances",
    fonction: "commercial",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les relances de prospects sont préparées et datées.",
    avantApres: "Aujourd'hui les relances dépendent de la mémoire, demain une liste les rappelle.",
  },
  {
    id: "com-visites",
    fonction: "commercial",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les comptes rendus de visite sont rédigés après le rendez-vous.",
    avantApres: "Aujourd'hui la note se prend dans la voiture, demain un texte clair est prêt.",
  },
  {
    id: "com-suivi",
    fonction: "commercial",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le suivi des dossiers et des engagements est tenu à jour.",
    avantApres:
      "Aujourd'hui le suivi dépend d'un tableur, demain une vue unique montre l'avancement.",
  },
  {
    id: "com-tarifs",
    fonction: "commercial",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les conditions commerciales se mettent à jour sans erreur.",
    avantApres: "Aujourd'hui les anciennes versions circulent, demain un document unique fait foi.",
  },

  // ─── Marketing ───────────────────────────────────────────────────────────
  {
    id: "mkt-reseaux",
    fonction: "marketing",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les publications sur les réseaux sociaux sont préparées à l'avance.",
    avantApres:
      "Aujourd'hui les idées viennent au jour le jour, demain un calendrier les organise.",
  },
  {
    id: "mkt-fiches-produits",
    fonction: "marketing",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les fiches produits sont rédigées à partir de vos informations.",
    avantApres: "Aujourd'hui chaque fiche se rédige à la main, demain une trame la remplit.",
  },
  {
    id: "mkt-newsletter",
    fonction: "marketing",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les lettres d'information sont composées à partir de vos actualités.",
    avantApres: "Aujourd'hui la lettre se prépare dans l'urgence, demain un brouillon est prêt.",
  },
  {
    id: "mkt-annuaires",
    fonction: "marketing",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Votre activité est décrite clairement dans les annuaires en ligne.",
    avantApres:
      "Aujourd'hui les descriptions sont incomplètes, demain un texte juste les complète.",
  },
  {
    id: "mkt-avis",
    fonction: "marketing",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les réponses aux avis clients sont proposées et relues.",
    avantApres: "Aujourd'hui les avis restent sans réponse, demain un brouillon adapté est prêt.",
  },
  {
    id: "mkt-etude",
    fonction: "marketing",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les études de marché sont résumées en points clairs.",
    avantApres: "Aujourd'hui les rapports s'accumulent, demain une synthèse les relie.",
  },
  {
    id: "mkt-export",
    fonction: "marketing",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les contenus pour l'export sont traduits et adaptés.",
    avantApres:
      "Aujourd'hui la traduction attend un prestataire, demain une première version est prête.",
  },

  // ─── Comptabilité-finance ────────────────────────────────────────────────
  {
    id: "cpt-preasaisie",
    fonction: "comptabilité-finance",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les factures sont présaisies avant le contrôle du comptable.",
    avantApres:
      "Aujourd'hui les factures se saisissent une à une, demain elles arrivent déjà lues.",
  },
  {
    id: "cpt-rapprochement",
    fonction: "comptabilité-finance",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le rapprochement des relevés bancaires est préparé.",
    avantApres: "Aujourd'hui les écarts se cherchent à la main, demain une liste les signale.",
  },
  {
    id: "cpt-impayes",
    fonction: "comptabilité-finance",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les relances d'impayés sont rédigées et suivies.",
    avantApres:
      "Aujourd'hui les relances se font au cas par cas, demain un calendrier les déclenche.",
  },
  {
    id: "cpt-depenses",
    fonction: "comptabilité-finance",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les justificatifs de dépenses sont contrôlés avant remboursement.",
    avantApres:
      "Aujourd'hui les justificatifs s'empilent, demain une vérification simple les trie.",
  },
  {
    id: "cpt-budget",
    fonction: "comptabilité-finance",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le budget se prépare à partir de vos derniers exercices.",
    avantApres: "Aujourd'hui le budget se reconstruit, demain une base propose les lignes.",
  },
  {
    id: "cpt-banque",
    fonction: "comptabilité-finance",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le dossier de reporting à la banque est assemblé plus vite.",
    avantApres:
      "Aujourd'hui les pièces se rassemblent à la main, demain un dossier structuré est prêt.",
  },
  {
    id: "cpt-subventions",
    fonction: "comptabilité-finance",
    cibles: "TPE+PME",
    secteurs: ["associations", "agroalimentaire", "industrie-manufacturiere", "tourisme"],
    titre: "Les dossiers de subventions sont repérés et préparés.",
    avantApres:
      "Aujourd'hui les appels à projets passent inaperçus, demain une liste les rend visibles.",
  },

  // ─── Ressources humaines ─────────────────────────────────────────────────
  {
    id: "rh-tri-candidatures",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les candidatures reçues sont résumées et mises en forme.",
    avantApres: "Aujourd'hui les profils se lisent un par un, demain une synthèse aide à les lire.",
  },
  {
    id: "rh-integration",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le parcours d'intégration des nouveaux est préparé.",
    avantApres:
      "Aujourd'hui l'accueil s'improvise, demain une liste claire guide les premiers jours.",
  },
  {
    id: "rh-paie-absences",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le suivi de la paie et des absences est préparé.",
    avantApres:
      "Aujourd'hui les absences se notent sur plusieurs supports, demain un seul tableau les suit.",
  },
  {
    id: "rh-entretiens",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les comptes rendus d'entretiens sont rédigés et classés.",
    avantApres:
      "Aujourd'hui les notes d'entretien se perdent, demain un compte rendu rejoint le dossier.",
  },
  {
    id: "rh-annonces",
    fonction: "RH",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les annonces et fiches de poste sont rédigées clairement.",
    avantApres: "Aujourd'hui chaque annonce se réécrit, demain une trame adapte le texte au poste.",
  },
  {
    id: "rh-plannings",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les plannings et les compétences de l'équipe sont rapprochés.",
    avantApres:
      "Aujourd'hui le planning se fait sur un tableur, demain une vue montre qui fait quoi.",
  },
  {
    id: "rh-formation",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les supports de formation interne sont préparés.",
    avantApres:
      "Aujourd'hui chaque session repart d'une page blanche, demain un support est prêt à ajuster.",
  },

  // ─── DSI-informatique ────────────────────────────────────────────────────
  {
    id: "dsi-securite",
    fonction: "DSI-informatique",
    cibles: "PME",
    secteurs: "tous",
    titre: "La sécurité informatique de base est vérifiée régulièrement.",
    avantApres:
      "Aujourd'hui les contrôles se font quand on y pense, demain une liste les rappelle.",
  },
  {
    id: "dsi-sauvegardes",
    fonction: "DSI-informatique",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Le suivi des sauvegardes est tenu à jour.",
    avantApres: "Aujourd'hui on suppose que la sauvegarde a marché, demain un suivi le confirme.",
  },
  {
    id: "dsi-acces",
    fonction: "DSI-informatique",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les accès et les droits des salariés sont suivis.",
    avantApres:
      "Aujourd'hui les droits s'accumulent, demain une liste montre qui garde quel accès.",
  },
  {
    id: "dsi-assistance",
    fonction: "DSI-informatique",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "L'assistance aux salariés traite les demandes courantes.",
    avantApres:
      "Aujourd'hui chaque question revient par téléphone, demain une réponse est proposée.",
  },
  {
    id: "dsi-base-connaissances",
    fonction: "DSI-informatique",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une base de connaissances interne rassemble les réponses utiles.",
    avantApres: "Aujourd'hui le savoir reste chez quelques personnes, demain une base le partage.",
  },
  {
    id: "dsi-inventaire",
    fonction: "DSI-informatique",
    cibles: "TPE",
    secteurs: "tous",
    titre: "L'inventaire du matériel et des licences est tenu à jour.",
    avantApres: "Aujourd'hui le parc se connaît mal, demain une liste le décrit sans oubli.",
  },
  {
    id: "dsi-failles",
    fonction: "DSI-informatique",
    cibles: "PME",
    secteurs: ["it-numerique", "cybersecurite", "banque-finance", "sante"],
    titre: "La veille sur les failles et les mises à jour est organisée.",
    avantApres:
      "Aujourd'hui les alertes arrivent dans le désordre, demain une note les trie par urgence.",
  },

  // ─── Achats ──────────────────────────────────────────────────────────────
  {
    id: "ach-comparaison",
    fonction: "achats",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les offres des fournisseurs sont comparées sur les mêmes critères.",
    avantApres:
      "Aujourd'hui les devis se comparent à la main, demain un tableau les met face à face.",
  },
  {
    id: "ach-commandes",
    fonction: "achats",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Le suivi des commandes et les relances fournisseurs sont préparés.",
    avantApres:
      "Aujourd'hui les relances se font de mémoire, demain une liste montre ce qui est en retard.",
  },
  {
    id: "ach-contrats",
    fonction: "achats",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les contrats fournisseurs sont lus et résumés avant signature.",
    avantApres:
      "Aujourd'hui les conditions se lisent en diagonale, demain une synthèse les met en clair.",
  },
  {
    id: "ach-cahier-des-charges",
    fonction: "achats",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les cahiers des charges se rédigent à partir de vos besoins.",
    avantApres:
      "Aujourd'hui chaque demande repart d'une page blanche, demain une trame la structure.",
  },
  {
    id: "ach-matieres",
    fonction: "achats",
    cibles: "PME",
    secteurs: ["industrie-manufacturiere", "construction-batiment", "agroalimentaire"],
    titre: "L'évolution du coût des matières est suivie.",
    avantApres: "Aujourd'hui les variations se constatent trop tard, demain une note les signale.",
  },

  // ─── Production ──────────────────────────────────────────────────────────
  {
    id: "prod-ordres",
    fonction: "production",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les ordres de fabrication sont préparés à partir des commandes.",
    avantApres: "Aujourd'hui chaque ordre se recopie, demain il part de la commande déjà lue.",
  },
  {
    id: "prod-maintenance",
    fonction: "production",
    cibles: "PME",
    secteurs: "tous",
    titre: "Un plan de maintenance préventive est tenu à jour.",
    avantApres: "Aujourd'hui on intervient après la panne, demain un calendrier prévient l'arrêt.",
  },
  {
    id: "prod-controle",
    fonction: "production",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les résultats des contrôles qualité sont synthétisés.",
    avantApres: "Aujourd'hui les relevés restent sur papier, demain une synthèse les rassemble.",
  },
  {
    id: "prod-planning-atelier",
    fonction: "production",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Le planning de l'atelier est préparé à partir des priorités.",
    avantApres: "Aujourd'hui le planning se refait chaque matin, demain une vue le tient à jour.",
  },
  {
    id: "prod-amelioration",
    fonction: "production",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les incidents sont analysés et les actions correctives suivies.",
    avantApres: "Aujourd'hui les incidents se répètent sans trace, demain un suivi les relie.",
  },

  // ─── Logistique-stocks ───────────────────────────────────────────────────
  {
    id: "tableau-bord-stocks",
    fonction: "logistique-stocks",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Un tableau de bord des stocks remplace le fichier tableur.",
    avantApres:
      "Aujourd'hui les stocks se lisent dans un fichier, demain un écran unique les montre.",
  },
  {
    id: "log-inventaire",
    fonction: "logistique-stocks",
    cibles: "TPE",
    secteurs: "tous",
    titre: "La préparation et le contrôle des inventaires sont organisés.",
    avantApres:
      "Aujourd'hui l'inventaire se prépare à la main, demain une liste guide le comptage.",
  },
  {
    id: "log-tournees",
    fonction: "logistique-stocks",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les plannings et les tournées de livraison sont préparés.",
    avantApres: "Aujourd'hui les tournées se décident le matin, demain un plan les ordonne.",
  },
  {
    id: "log-documents-expedition",
    fonction: "logistique-stocks",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les documents d'expédition sont lus et résumés avant l'envoi.",
    avantApres:
      "Aujourd'hui les pièces se vérifient une à une, demain un résumé signale ce qui manque.",
  },
  {
    id: "log-reappro",
    fonction: "logistique-stocks",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les réapprovisionnements sont proposés à partir de vos seuils.",
    avantApres:
      "Aujourd'hui les manques se découvrent en rayon, demain une liste anticipe le réassort.",
  },
  {
    id: "log-transporteurs",
    fonction: "logistique-stocks",
    cibles: "PME",
    secteurs: "tous",
    titre: "Le suivi des transporteurs et des retards est rassemblé.",
    avantApres: "Aujourd'hui les retards s'apprennent par appel, demain une vue les montre.",
  },

  // ─── Qualité ─────────────────────────────────────────────────────────────
  {
    id: "qua-registres",
    fonction: "qualité",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les registres obligatoires sont tenus sans oubli.",
    avantApres:
      "Aujourd'hui les registres se remplissent en retard, demain un rappel les met à jour.",
  },
  {
    id: "qua-veille",
    fonction: "qualité",
    cibles: "PME",
    secteurs: "tous",
    titre: "La veille réglementaire est résumée en points applicables.",
    avantApres:
      "Aujourd'hui les textes se lisent au fil de l'eau, demain une note dit ce qui change.",
  },
  {
    id: "tableau-bord-qualite",
    fonction: "qualité",
    cibles: "PME",
    secteurs: "tous",
    titre: "Un tableau de bord qualité remplace les fichiers tableur.",
    avantApres:
      "Aujourd'hui les indicateurs vivent dans un fichier, demain un écran unique les montre.",
  },
  {
    id: "qua-non-conformites",
    fonction: "qualité",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les non-conformités sont décrites et regroupées par cause.",
    avantApres:
      "Aujourd'hui les fiches se classent à la main, demain une synthèse montre les causes.",
  },
  {
    id: "qua-certification",
    fonction: "qualité",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les dossiers de certification sont assemblés à partir de vos preuves.",
    avantApres:
      "Aujourd'hui les pièces se cherchent dans les dossiers, demain une liste les rassemble.",
  },

  // ─── Juridique-conformité ────────────────────────────────────────────────
  {
    id: "jur-contrats",
    fonction: "juridique-conformité",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les contrats sont résumés et les points sensibles signalés.",
    avantApres:
      "Aujourd'hui les clauses se relisent en entier, demain une note montre ce qui engage.",
  },
  {
    id: "jur-veille",
    fonction: "juridique-conformité",
    cibles: "PME",
    secteurs: "tous",
    titre: "La veille sur les textes réglementaires est organisée.",
    avantApres:
      "Aujourd'hui les textes arrivent sans contexte, demain une note dit ce qui concerne l'activité.",
  },
  {
    id: "jur-rgpd",
    fonction: "juridique-conformité",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Le registre des traitements de données est tenu à jour.",
    avantApres:
      "Aujourd'hui le registre se remplit une fois par an, demain il suit les évolutions.",
  },
  {
    id: "jur-cgv",
    fonction: "juridique-conformité",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les conditions de vente et les mentions sont mises à jour.",
    avantApres:
      "Aujourd'hui les anciennes mentions restent en ligne, demain une vérification les corrige.",
  },
  {
    id: "jur-litiges",
    fonction: "juridique-conformité",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les dossiers de litige sont préparés avec les pièces utiles.",
    avantApres:
      "Aujourd'hui les pièces s'assemblent dans l'urgence, demain un dossier est prêt à relire.",
  },

  // ─── Service-client ──────────────────────────────────────────────────────
  {
    id: "sc-base",
    fonction: "service-client",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les réponses s'appuient sur une base de connaissances relue.",
    avantApres:
      "Aujourd'hui chaque conseiller répond de mémoire, demain une réponse proposée est vérifiée.",
  },
  {
    id: "sc-classement",
    fonction: "service-client",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les demandes clients sont classées et priorisées.",
    avantApres: "Aujourd'hui la boîte de réception est en vrac, demain une liste montre l'urgent.",
  },
  {
    id: "sc-reponses",
    fonction: "service-client",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les réponses aux demandes courantes sont rédigées puis relues.",
    avantApres: "Aujourd'hui les réponses se réécrivent, demain un brouillon adapté est prêt.",
  },
  {
    id: "sc-satisfaction",
    fonction: "service-client",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les retours de satisfaction sont analysés par thème.",
    avantApres: "Aujourd'hui les retours s'accumulent, demain une synthèse montre les attentes.",
  },
  {
    id: "sc-multilingue",
    fonction: "service-client",
    cibles: "PME",
    secteurs: "tous",
    titre: "Les réponses aux clients étrangers sont préparées en plusieurs langues.",
    avantApres:
      "Aujourd'hui la traduction attend un collègue, demain un brouillon multilingue est prêt.",
  },

  // ─── Administratif ───────────────────────────────────────────────────────
  {
    id: "adm-comptes-rendus",
    fonction: "administratif",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les comptes rendus de réunion sont rédigés et partagés.",
    avantApres:
      "Aujourd'hui la prise de notes dépend d'une personne, demain un compte rendu est prêt.",
  },
  {
    id: "adm-courriers",
    fonction: "administratif",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les courriers et courriels courants sont rédigés plus vite.",
    avantApres:
      "Aujourd'hui chaque courrier repart de zéro, demain une trame l'adapte au destinataire.",
  },
  {
    id: "adm-classement",
    fonction: "administratif",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les documents sont classés et retrouvés plus facilement.",
    avantApres:
      "Aujourd'hui les pièces se cherchent dans les dossiers, demain une recherche les retrouve.",
  },
  {
    id: "adm-administrations",
    fonction: "administratif",
    cibles: "TPE",
    secteurs: "tous",
    titre: "Les réponses aux demandes des administrations sont préparées.",
    avantApres:
      "Aujourd'hui chaque demande surprend, demain une liste des pièces évite les allers-retours.",
  },
  {
    id: "adm-agenda",
    fonction: "administratif",
    cibles: "TPE",
    secteurs: "tous",
    titre: "L'agenda et les tâches de la semaine sont organisés.",
    avantApres: "Aujourd'hui les rendez-vous se chevauchent, demain une vue les ordonne.",
  },
  {
    id: "tableau-bord-planning",
    fonction: "administratif",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Un tableau de bord du planning remplace le fichier tableur.",
    avantApres: "Aujourd'hui le planning se lit dans un fichier, demain un écran unique le montre.",
  },

  // ─── Formation ───────────────────────────────────────────────────────────
  {
    id: "for-supports",
    fonction: "formation",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les supports de formation sont préparés à partir de vos contenus.",
    avantApres: "Aujourd'hui chaque support se réécrit, demain une trame l'adapte au public.",
  },
  {
    id: "for-quiz",
    fonction: "formation",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Les questionnaires d'évaluation sont préparés et corrigés.",
    avantApres: "Aujourd'hui les questions se rédigent à la main, demain une base les propose.",
  },
  {
    id: "for-tutorat",
    fonction: "formation",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Un assistant de révision accompagne les apprenants.",
    avantApres:
      "Aujourd'hui les questions restent sans réponse, demain une explication est proposée.",
  },
  {
    id: "for-veille",
    fonction: "formation",
    cibles: "TPE",
    secteurs: "tous",
    titre: "La veille sur les contenus pédagogiques est organisée.",
    avantApres:
      "Aujourd'hui les ressources se découvrent au hasard, demain une note les rassemble.",
  },

  // ─── Métiers : bâtiment ──────────────────────────────────────────────────
  {
    id: "met-bat-devis",
    fonction: "métiers-bâtiment",
    cibles: "TPE+PME",
    secteurs: ["construction-batiment", "artisanat"],
    titre: "Les devis se préparent à partir des plans et des métrés.",
    avantApres:
      "Aujourd'hui les quantités se recopient, demain une base propose les postes du chantier.",
  },
  {
    id: "met-bat-chantier",
    fonction: "métiers-bâtiment",
    cibles: "TPE+PME",
    secteurs: ["construction-batiment", "immobilier"],
    titre: "Les comptes rendus de chantier et les réserves sont suivis.",
    avantApres:
      "Aujourd'hui les réserves se notent sur un carnet, demain une liste les suit jusqu'au levé.",
  },
  {
    id: "met-bat-planning",
    fonction: "métiers-bâtiment",
    cibles: "PME",
    secteurs: ["construction-batiment", "immobilier"],
    titre: "Le planning prévisionnel du chantier est préparé.",
    avantApres:
      "Aujourd'hui les phases se recalent à la main, demain une vue montre les enchaînements.",
  },
  {
    id: "met-bat-appels-offres",
    fonction: "métiers-bâtiment",
    cibles: "PME",
    secteurs: ["construction-batiment"],
    titre: "Les réponses aux appels d'offres publics sont structurées.",
    avantApres:
      "Aujourd'hui chaque réponse repart du dossier, demain une trame réutilise vos pièces.",
  },
  {
    id: "met-bat-securite",
    fonction: "métiers-bâtiment",
    cibles: "TPE",
    secteurs: ["construction-batiment", "industrie-manufacturiere", "energie"],
    titre: "Les documents de sécurité et d'intervention sont préparés.",
    avantApres:
      "Aujourd'hui les consignes se recopient, demain une fiche adaptée au site est prête.",
  },

  // ─── Métiers : restauration-hôtellerie ───────────────────────────────────
  {
    id: "met-res-avis",
    fonction: "métiers-restauration-hôtellerie",
    cibles: "TPE",
    secteurs: ["hotellerie-restauration", "tourisme"],
    titre: "Les réponses aux avis des clients sont préparées en plusieurs langues.",
    avantApres: "Aujourd'hui les avis restent sans réponse, demain un brouillon adapté est prêt.",
  },
  {
    id: "met-res-planning",
    fonction: "métiers-restauration-hôtellerie",
    cibles: "TPE+PME",
    secteurs: ["hotellerie-restauration", "tourisme"],
    titre: "Le planning des équipes et des services est préparé.",
    avantApres:
      "Aujourd'hui le planning se refait chaque semaine, demain une vue montre les besoins.",
  },
  {
    id: "met-res-plats",
    fonction: "métiers-restauration-hôtellerie",
    cibles: "TPE",
    secteurs: ["hotellerie-restauration"],
    titre: "Les fiches de plats et les mentions d'allergènes sont tenues à jour.",
    avantApres: "Aujourd'hui les fiches se modifient par mémoire, demain une liste les met à jour.",
  },
  {
    id: "met-res-commandes",
    fonction: "métiers-restauration-hôtellerie",
    cibles: "TPE",
    secteurs: ["hotellerie-restauration"],
    titre: "Les commandes et les approvisionnements sont préparés.",
    avantApres:
      "Aujourd'hui les manques se voient au service, demain une liste anticipe les achats.",
  },
  {
    id: "met-res-groupes",
    fonction: "métiers-restauration-hôtellerie",
    cibles: "PME",
    secteurs: ["hotellerie-restauration", "tourisme"],
    titre: "Les demandes de groupes et de séminaires sont traitées plus vite.",
    avantApres:
      "Aujourd'hui chaque demande se recompose, demain une proposition adaptée est prête.",
  },

  // ─── Métiers : santé ─────────────────────────────────────────────────────
  {
    id: "met-sante-comptes-rendus",
    fonction: "métiers-santé",
    cibles: "TPE",
    secteurs: ["sante", "professions-liberales"],
    titre: "Les comptes rendus de consultation et les courriers sont préparés.",
    avantApres:
      "Aujourd'hui la saisie prend du temps, demain un texte clair est relu avant signature.",
  },
  {
    id: "met-sante-plannings",
    fonction: "métiers-santé",
    cibles: "TPE+PME",
    secteurs: ["sante", "pharmacie", "biotech"],
    titre: "Les plannings de consultation et les rappels sont organisés.",
    avantApres:
      "Aujourd'hui les rendez-vous se gèrent à la main, demain une vue montre les disponibilités.",
  },
  {
    id: "met-sante-dossiers",
    fonction: "métiers-santé",
    cibles: "PME",
    secteurs: ["sante", "biotech", "pharmacie"],
    titre: "Les dossiers patients sont préparés et classés avant la consultation.",
    avantApres: "Aujourd'hui les pièces se cherchent, demain un dossier est prêt à relire.",
  },
  {
    id: "met-sante-protocoles",
    fonction: "métiers-santé",
    cibles: "PME",
    secteurs: ["sante", "biotech", "pharmacie"],
    titre: "La veille sur les recommandations et les protocoles est organisée.",
    avantApres: "Aujourd'hui les mises à jour se découvrent tard, demain une note les signale.",
  },

  // ─── Métiers : commerce de détail ────────────────────────────────────────
  {
    id: "met-com-inventaire",
    fonction: "métiers-commerce-de-détail",
    cibles: "TPE",
    secteurs: ["commerce-detail", "e-commerce"],
    titre: "Les inventaires et les réassortiments sont préparés.",
    avantApres:
      "Aujourd'hui les manques se découvrent en rayon, demain une liste guide le réassort.",
  },
  {
    id: "met-com-fiches",
    fonction: "métiers-commerce-de-détail",
    cibles: "TPE",
    secteurs: ["commerce-detail", "e-commerce", "mode-luxe"],
    titre: "Les fiches produits et les descriptions en ligne sont rédigées.",
    avantApres: "Aujourd'hui chaque fiche se rédige à la main, demain une trame la complète.",
  },
  {
    id: "met-com-avis",
    fonction: "métiers-commerce-de-détail",
    cibles: "TPE",
    secteurs: ["commerce-detail", "e-commerce"],
    titre: "Les avis et les questions des clients sont traités.",
    avantApres:
      "Aujourd'hui les questions restent sans réponse, demain un brouillon adapté est prêt.",
  },
  {
    id: "met-com-operations",
    fonction: "métiers-commerce-de-détail",
    cibles: "PME",
    secteurs: ["commerce-detail", "e-commerce"],
    titre: "Les opérations commerciales sont préparées à l'avance.",
    avantApres:
      "Aujourd'hui les animations se montent au dernier moment, demain un plan les organise.",
  },

  // ─── Métiers : artisanat ─────────────────────────────────────────────────
  {
    id: "met-art-devis",
    fonction: "métiers-artisanat",
    cibles: "TPE",
    secteurs: ["artisanat", "construction-batiment"],
    titre: "Les devis pour des travaux sur mesure sont préparés.",
    avantApres: "Aujourd'hui le devis se refait à la main, demain une base propose les lignes.",
  },
  {
    id: "met-art-realisations",
    fonction: "métiers-artisanat",
    cibles: "TPE",
    secteurs: ["artisanat", "porcelaine-ceramique", "arts-creatif-design"],
    titre: "Les fiches de réalisation et les photos de chantier sont classées.",
    avantApres:
      "Aujourd'hui les photos restent dans le téléphone, demain une fiche raconte la réalisation.",
  },
  {
    id: "met-art-rendez-vous",
    fonction: "métiers-artisanat",
    cibles: "TPE",
    secteurs: ["artisanat", "professions-liberales", "hotellerie-restauration"],
    titre: "Les demandes et les rendez-vous des clients sont suivis.",
    avantApres:
      "Aujourd'hui les rendez-vous se notent sur un carnet, demain une vue les rassemble.",
  },
  {
    id: "met-art-fournisseurs",
    fonction: "métiers-artisanat",
    cibles: "TPE",
    secteurs: ["artisanat", "construction-batiment"],
    titre: "Les demandes de matériaux et les relances fournisseurs sont préparées.",
    avantApres:
      "Aujourd'hui les commandes se suivent de mémoire, demain une liste montre ce qui manque.",
  },

  // ─── Métiers : transport ─────────────────────────────────────────────────
  {
    id: "met-tra-tournees",
    fonction: "métiers-transport",
    cibles: "TPE+PME",
    secteurs: ["transport", "logistique"],
    titre: "Les tournées et les plannings des chauffeurs sont préparés.",
    avantApres:
      "Aujourd'hui les tournées se décident le matin, demain un plan tient compte des contraintes.",
  },
  {
    id: "met-tra-documents",
    fonction: "métiers-transport",
    cibles: "TPE+PME",
    secteurs: ["transport", "logistique", "maritime-portuaire"],
    titre: "Les documents de transport sont préparés et contrôlés.",
    avantApres:
      "Aujourd'hui les pièces se vérifient une à une, demain un résumé signale ce qui manque.",
  },
  {
    id: "met-tra-incidents",
    fonction: "métiers-transport",
    cibles: "PME",
    secteurs: ["transport", "logistique", "e-commerce"],
    titre: "Les incidents et les litiges de livraison sont traités.",
    avantApres:
      "Aujourd'hui les réclamations se dispersent, demain un dossier les relie au transport.",
  },
  {
    id: "met-tra-conducteurs",
    fonction: "métiers-transport",
    cibles: "PME",
    secteurs: ["transport", "logistique"],
    titre: "Le suivi des conducteurs et des congés est préparé.",
    avantApres:
      "Aujourd'hui les disponibilités se recoupent à la main, demain une vue montre les absences.",
  },

  // ─── Métiers : industrie ─────────────────────────────────────────────────
  {
    id: "met-ind-pannes",
    fonction: "métiers-industrie",
    cibles: "TPE+PME",
    secteurs: [
      "industrie-manufacturiere",
      "mecanique-precision",
      "automobile",
      "textile",
      "aeronautique",
    ],
    titre: "L'historique des pannes et des interventions est retrouvé facilement.",
    avantApres:
      "Aujourd'hui le diagnostic repart de zéro, demain les pannes déjà traitées sont rappelées.",
  },
  {
    id: "met-ind-commandes",
    fonction: "métiers-industrie",
    cibles: "PME",
    secteurs: ["industrie-manufacturiere", "mecanique-precision", "automobile", "textile"],
    titre: "Le suivi des commandes et des délais de production est préparé.",
    avantApres: "Aujourd'hui les délais se recalculent, demain une vue montre les échéances.",
  },
  {
    id: "met-ind-controle",
    fonction: "métiers-industrie",
    cibles: "TPE+PME",
    secteurs: [
      "industrie-manufacturiere",
      "agroalimentaire",
      "pharmacie",
      "mecanique-precision",
      "textile",
    ],
    titre: "Les relevés de contrôle et la traçabilité sont rassemblés.",
    avantApres: "Aujourd'hui les relevés restent sur papier, demain une synthèse les relie au lot.",
  },
  {
    id: "met-ind-technique",
    fonction: "métiers-industrie",
    cibles: "PME",
    secteurs: ["industrie-manufacturiere", "mecanique-precision", "defense"],
    titre: "Les dossiers techniques de réponse sont assemblés.",
    avantApres:
      "Aujourd'hui les documents se cherchent dans les archives, demain un dossier est prêt.",
  },

  // ─── Métiers : agriculture-agroalimentaire ───────────────────────────────
  {
    id: "met-agri-tracabilite",
    fonction: "métiers-agriculture-agroalimentaire",
    cibles: "TPE+PME",
    secteurs: ["agroalimentaire", "agriculture-elevage", "viticulture"],
    titre: "Les dossiers de traçabilité des lots sont préparés.",
    avantApres:
      "Aujourd'hui les relevés se recopient, demain un dossier relie le lot à ses contrôles.",
  },
  {
    id: "met-agri-parcelles",
    fonction: "métiers-agriculture-agroalimentaire",
    cibles: "TPE",
    secteurs: ["agriculture-elevage", "viticulture"],
    titre: "Les fiches de parcelles et les observations de terrain sont classées.",
    avantApres:
      "Aujourd'hui les notes restent dans un carnet, demain une fiche par parcelle les rassemble.",
  },
  {
    id: "met-agri-elevage",
    fonction: "métiers-agriculture-agroalimentaire",
    cibles: "TPE",
    secteurs: ["agriculture-elevage"],
    titre: "Les registres d'élevage et de soins sont tenus à jour.",
    avantApres:
      "Aujourd'hui les soins se notent après coup, demain un registre les suit par animal.",
  },
  {
    id: "met-agri-etiquettes",
    fonction: "métiers-agriculture-agroalimentaire",
    cibles: "PME",
    secteurs: ["agroalimentaire", "viticulture"],
    titre: "Les étiquettes et les mentions réglementaires sont vérifiées.",
    avantApres:
      "Aujourd'hui les mentions se contrôlent à la main, demain une liste signale les oublis.",
  },

  // ─── Métiers : immobilier ────────────────────────────────────────────────
  {
    id: "met-immo-annonces",
    fonction: "métiers-immobilier",
    cibles: "TPE+PME",
    secteurs: ["immobilier"],
    titre: "Les annonces et les descriptifs des biens sont rédigés.",
    avantApres:
      "Aujourd'hui chaque annonce se réécrit, demain une trame reprend les informations du bien.",
  },
  {
    id: "met-immo-dossiers",
    fonction: "métiers-immobilier",
    cibles: "TPE+PME",
    secteurs: ["immobilier", "professions-liberales", "juridique"],
    titre: "Les dossiers de vente et de location sont préparés.",
    avantApres:
      "Aujourd'hui les pièces se rassemblent à la main, demain un dossier est prêt à contrôler.",
  },
  {
    id: "met-immo-visites",
    fonction: "métiers-immobilier",
    cibles: "TPE",
    secteurs: ["immobilier"],
    titre: "Les comptes rendus de visite et le suivi des clients sont préparés.",
    avantApres:
      "Aujourd'hui les retours se gardent de mémoire, demain une fiche les relie au bien.",
  },

  // ─── Métiers : associations ──────────────────────────────────────────────
  {
    id: "met-asso-subventions",
    fonction: "métiers-associations",
    cibles: "TPE",
    secteurs: ["associations"],
    titre: "Les dossiers de subventions et les bilans sont préparés.",
    avantApres:
      "Aujourd'hui les appels à projets se découvrent tard, demain une liste les rend visibles.",
  },
  {
    id: "met-asso-benevoles",
    fonction: "métiers-associations",
    cibles: "TPE+PME",
    secteurs: ["associations"],
    titre: "La coordination des bénévoles et les plannings sont organisés.",
    avantApres:
      "Aujourd'hui les disponibilités se collectent par messages, demain une vue les rassemble.",
  },
  {
    id: "met-asso-communication",
    fonction: "métiers-associations",
    cibles: "TPE",
    secteurs: ["associations"],
    titre: "Les contenus qui présentent les actions de l'association sont préparés.",
    avantApres:
      "Aujourd'hui la communication se fait quand on peut, demain un calendrier la guide.",
  },

  // ─── Métiers : professions libérales ─────────────────────────────────────
  {
    id: "met-lib-dossiers",
    fonction: "métiers-professions-libérales",
    cibles: "TPE",
    secteurs: ["professions-liberales", "juridique", "conseil"],
    titre: "Les dossiers clients sont préparés et suivis.",
    avantApres:
      "Aujourd'hui les pièces se cherchent, demain un dossier est prêt avant le rendez-vous.",
  },
  {
    id: "met-lib-courriers",
    fonction: "métiers-professions-libérales",
    cibles: "TPE",
    secteurs: ["professions-liberales", "juridique"],
    titre: "Les courriers et les actes types sont adaptés à chaque dossier.",
    avantApres:
      "Aujourd'hui chaque courrier se recopie, demain une trame reprend les faits du dossier.",
  },
  {
    id: "met-lib-rendez-vous",
    fonction: "métiers-professions-libérales",
    cibles: "TPE",
    secteurs: ["professions-liberales", "sante"],
    titre: "Les rendez-vous et les rappels sont organisés.",
    avantApres:
      "Aujourd'hui les rendez-vous se prennent par téléphone, demain un suivi les confirme.",
  },
  {
    id: "met-lib-veille",
    fonction: "métiers-professions-libérales",
    cibles: "TPE",
    secteurs: ["professions-liberales", "juridique", "sante"],
    titre: "La veille dans votre spécialité est résumée.",
    avantApres: "Aujourd'hui les publications s'accumulent, demain une note montre ce qui compte.",
  },

  // ─── Métiers : tourisme ──────────────────────────────────────────────────
  {
    id: "met-tour-programmes",
    fonction: "métiers-tourisme",
    cibles: "TPE+PME",
    secteurs: ["tourisme", "hotellerie-restauration"],
    titre: "Les itinéraires et les programmes de visite sont préparés.",
    avantApres:
      "Aujourd'hui chaque programme se recompose, demain une base adapte les étapes au groupe.",
  },
  {
    id: "met-tour-groupes",
    fonction: "métiers-tourisme",
    cibles: "TPE",
    secteurs: ["tourisme", "hotellerie-restauration"],
    titre: "Les demandes de groupes et de visites sont traitées plus vite.",
    avantApres:
      "Aujourd'hui chaque demande se recompose, demain une proposition adaptée est prête.",
  },
  {
    id: "met-tour-avis",
    fonction: "métiers-tourisme",
    cibles: "TPE",
    secteurs: ["tourisme", "hotellerie-restauration"],
    titre: "Les avis des voyageurs sont résumés et les réponses préparées.",
    avantApres: "Aujourd'hui les avis se lisent en vrac, demain une synthèse montre les attentes.",
  },

  // ─── Métiers : éducation ─────────────────────────────────────────────────
  {
    id: "met-edu-supports",
    fonction: "métiers-éducation",
    cibles: "TPE+PME",
    secteurs: ["formation-enseignement", "recherche"],
    titre: "Les supports de cours et les fiches sont préparés.",
    avantApres:
      "Aujourd'hui chaque cours repart d'une page blanche, demain une trame l'adapte au niveau.",
  },
  {
    id: "met-edu-evaluations",
    fonction: "métiers-éducation",
    cibles: "TPE",
    secteurs: ["formation-enseignement"],
    titre: "Les évaluations et les corrections sont préparées.",
    avantApres: "Aujourd'hui les exercices se rédigent à la main, demain une base les propose.",
  },
  {
    id: "met-edu-orientation",
    fonction: "métiers-éducation",
    cibles: "PME",
    secteurs: ["formation-enseignement", "recherche"],
    titre: "Les questions d'orientation des élèves et des familles sont préparées.",
    avantApres:
      "Aujourd'hui les réponses se répètent, demain une base les adapte à chaque parcours.",
  },
  {
    id: "met-edu-inscriptions",
    fonction: "métiers-éducation",
    cibles: "PME",
    secteurs: ["formation-enseignement"],
    titre: "Le suivi administratif des inscriptions est organisé.",
    avantApres:
      "Aujourd'hui les dossiers se suivent dans un tableur, demain une vue montre les pièces reçues.",
  },

  // ─── Équipes d'agents de bout en bout ────────────────────────────────────
  {
    id: "agents-commande-facture",
    fonction: "commercial",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une équipe d'agents suit une commande de la demande à la facture.",
    avantApres:
      "Aujourd'hui chaque étape se transmet à la main, demain des agents la font avancer.",
  },
  {
    id: "agents-service-client",
    fonction: "service-client",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une équipe d'agents traite une réclamation de bout en bout.",
    avantApres: "Aujourd'hui la demande passe de service en service, demain des agents la suivent.",
  },
  {
    id: "agents-recrutement",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une équipe d'agents organise un recrutement de bout en bout.",
    avantApres:
      "Aujourd'hui les étapes se perdent entre deux échanges, demain des agents les enchaînent.",
  },
  {
    id: "agents-comptabilite",
    fonction: "comptabilité-finance",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une équipe d'agents suit une facture jusqu'au rapprochement.",
    avantApres:
      "Aujourd'hui chaque pièce se transmet à la main, demain des agents la font circuler.",
  },
  {
    id: "agents-chantier",
    fonction: "métiers-bâtiment",
    cibles: "PME",
    secteurs: ["construction-batiment", "immobilier"],
    titre: "Une équipe d'agents suit un chantier de l'ouverture à la clôture.",
    avantApres:
      "Aujourd'hui les réserves se dispersent, demain des agents les suivent jusqu'au levé.",
  },
  {
    id: "agents-production",
    fonction: "production",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une équipe d'agents suit un ordre de fabrication jusqu'à sa clôture.",
    avantApres: "Aujourd'hui les étapes se notent sur des feuilles, demain des agents les tracent.",
  },
  {
    id: "agents-achats",
    fonction: "achats",
    cibles: "PME",
    secteurs: "tous",
    titre: "Une équipe d'agents suit un achat de la demande au contrat.",
    avantApres:
      "Aujourd'hui le dossier se reconstitue à la main, demain des agents le tiennent à jour.",
  },

  // ─── Tableaux de bord ────────────────────────────────────────────────────
  {
    id: "tableau-bord-ventes",
    fonction: "direction",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Un tableau de bord des ventes remplace le fichier tableur.",
    avantApres:
      "Aujourd'hui les ventes se lisent dans un fichier, demain un écran unique les montre.",
  },
  {
    id: "tableau-bord-tresorerie",
    fonction: "comptabilité-finance",
    cibles: "PME",
    secteurs: "tous",
    titre: "Un tableau de bord de trésorerie remplace le fichier tableur.",
    avantApres:
      "Aujourd'hui la trésorerie se lit dans un fichier, demain un écran unique la montre.",
  },
  {
    id: "tableau-bord-activite",
    fonction: "direction",
    cibles: "TPE+PME",
    secteurs: "tous",
    titre: "Un tableau de bord de l'activité remplace les fichiers tableur.",
    avantApres:
      "Aujourd'hui chaque service tient son fichier, demain un écran unique montre l'activité.",
  },
  {
    id: "tableau-bord-effectifs",
    fonction: "RH",
    cibles: "PME",
    secteurs: "tous",
    titre: "Un tableau de bord des effectifs et des absences remplace le fichier tableur.",
    avantApres:
      "Aujourd'hui les absences se lisent dans un fichier, demain un écran unique les montre.",
  },
];
