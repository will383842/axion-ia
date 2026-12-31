/**
 * Titres et descriptions des fiches de connaissance, écrits à la main, par identifiant de fiche.
 *
 * Règles : titre de 30 à 60 caractères, description de 110 à 155 caractères (phrase entière), uniques. Rien qui ne
 * soit pas dans le texte de la fiche ; un chiffre repris l'est avec sa nuance. Jamais de prix en dur.
 * Lu par `prisma/seeds/content-gen/seed-kb-facts.ts` ; vérifié par `titres-fiches.test.ts`.
 */
export interface TitreFiche {
  readonly titre: string;
  readonly description: string;
}

export const TITRES_FICHES: Readonly<Record<string, TitreFiche>> = {
  "audit-002": {
    titre: "AI Act : les systèmes à haut risque reportés à quand ?",
    description:
      "Les obligations « haut risque » sont reportées au 2 décembre 2027 (annexe III) et au 2 août 2028 (annexe I), à vérifier sur EUR-Lex.",
  },
  "audit-003": {
    titre: "Que peut examiner un audit technique de votre IA ?",
    description:
      "Gouvernance des données, qualité du modèle, conformité réglementaire, sécurité et retour sur investissement : cinq dimensions possibles.",
  },
  "audit-004": {
    titre: "DPIA : quand le RGPD l'impose-t-il pour un projet d'IA ?",
    description:
      "Le RGPD exige une DPIA pour tout traitement IA à grande échelle impliquant des données personnelles, y compris les outils RH et CRM.",
  },
  "audit-006": {
    titre: "L'audit IA si vous n'utilisez pas encore l'IA",
    description:
      "Un audit IA part du travail de chaque service, même sans IA en place, de la personne seule à la PME. Sa durée dépend du périmètre.",
  },
  "audit-007": {
    titre: "Audit de sécurité : quelles attaques IA évaluer ?",
    description:
      "L'ANSSI recommande d'évaluer la surface d'attaque IA (prompt injection, data poisoning, model inversion) dans tout audit de sécurité SI.",
  },
  "audit-009": {
    titre: "ISO/IEC 42001 : la norme de management de l'IA",
    description:
      "Publiée en décembre 2023, ISO/IEC 42001 est la norme internationale de système de management de l'IA, un référentiel certifiable.",
  },
  "audit-011": {
    titre: "Audit IA : que vérifier sur la gouvernance des données ?",
    description:
      "Cartographie des données d'entraînement, consentements RGPD, traçabilité des sources et biais d'échantillonnage sont vérifiés.",
  },
  "audit-013": {
    titre: "Qualité des données IA : les 4 dimensions auditées",
    description:
      "Exactitude (plus de 95 % visé), complétude (moins de 5 % de valeurs manquantes), cohérence et fraîcheur sont évaluées.",
  },
  "audit-014": {
    titre: "Registre des traitements IA : que doit-il contenir ?",
    description:
      "Selon le guide de la CNIL de 2024, le registre IA comporte notamment finalité, base légale, durée de conservation et minimisation.",
  },
  "audit-016": {
    titre: "Quelles métriques pour auditer un modèle d'IA ?",
    description:
      "Précision, rappel, F1-score, AUC-ROC, erreur de calibration et robustesse aux perturbations adverses : six métriques sont couvertes.",
  },
  "audit-017": {
    titre: "Biais des modèles d'IA : pourquoi les tester ?",
    description:
      "D'après Stanford AI Index 2024, une part significative des modèles en production présente des biais démographiques. Testez avant usage.",
  },
  "audit-020": {
    titre: "AI Act article 13 : quelle transparence à haut risque ?",
    description:
      "Le fournisseur doit concevoir un système assez transparent et fournir une notice. Cet article n'impose pas à lui seul un audit d'explicabilité.",
  },
  "audit-021": {
    titre: "Décision automatisée : que dit l'article 22 du RGPD ?",
    description:
      "Il interdit les décisions automatisées à effets juridiques significatifs sans intervention humaine : l'audit vérifie la présence d'un humain.",
  },
  "audit-023": {
    titre: "RGPD : le droit à l'explication face à une décision IA",
    description:
      "Toute personne soumise à une décision automatisée doit pouvoir obtenir l'explication de sa logique : l'audit vérifie la documentation.",
  },
  "audit-024": {
    titre: "Minimisation RGPD : quelles données pour votre IA ?",
    description:
      "Un système IA ne doit collecter et traiter que les données strictement nécessaires à sa finalité. L'audit vérifie l'absence de sur-collecte.",
  },
  "audit-025": {
    titre: "Entraîner une IA hors UE : quelle base légale ?",
    description:
      "Les transferts de données hors UE exigent une base solide : clauses contractuelles types, décision d'adéquation ou BCR.",
  },
  "audit-026": {
    titre: "AI Act article 50 : que devez-vous signaler ?",
    description:
      "Depuis le 2 août 2026 : informer qu'on échange avec une IA, signaler les deepfakes et certains textes publics générés sans relecture humaine.",
  },
  "audit-027": {
    titre: "AI Act : quels sont les 4 niveaux de risque ?",
    description:
      "Inacceptable (interdit), haut risque (exigences strictes), risque limité (transparence) et risque minimal (libre).",
  },
  "audit-028": {
    titre: "IA à haut risque : qualité, journaux et supervision",
    description:
      "L'AI Act impose un système de gestion de la qualité, des journaux conservés au moins 6 mois et une supervision humaine effective.",
  },
  "audit-029": {
    titre: "GPAI à risque systémique : quelles obligations ?",
    description:
      "Au-delà de 10²⁵ FLOPs, un modèle est présumé à risque systémique : évaluation, tests adverses, signalement d'incidents et cybersécurité.",
  },
  "audit-030": {
    titre: "AI Act : quelles amendes en cas de non-respect ?",
    description:
      "Jusqu'à 35 M€ ou 7 % du CA mondial pour les pratiques interdites, et 15 M€ ou 3 % pour les manquements sur le haut risque.", // price-exempt: plafonds d'amende de l'AI Act
  },
  "audit-031": {
    titre: "IA générative : le guide de sécurité de l'ANSSI",
    description:
      "Publié en 2024, ce guide détaille 14 mesures de durcissement : protection des prompts, contrôle des sorties, isolation et journalisation.",
  },
  "audit-032": {
    titre: "OWASP Top 10 LLM : les vulnérabilités à auditer",
    description:
      "Prompt injection, divulgation d'informations sensibles, supply chain et data poisoning figurent dans l'OWASP Top 10 LLM 2024.",
  },
  "audit-034": {
    titre: "Attaques par IA générative : une préoccupation cyber",
    description:
      "Selon le Forum Économique Mondial (2024), 47 % des entreprises citent les attaques génératives comme leur première préoccupation cyber.",
  },
  "audit-035": {
    titre: "Red team : comment tester la sécurité d'une IA ?",
    description:
      "Un audit de sécurité d'IA générative teste injections de prompts, jailbreaks, exfiltration de données et contournement des garde-fous.",
  },
  "audit-036": {
    titre: "ROI de l'IA générative : qui le mesure vraiment ?",
    description:
      "Selon McKinsey (2024), seules 11 % des entreprises ayant déployé une IA générative ont mesuré formellement le retour sur investissement.",
  },
  "audit-037": {
    titre: "Comment chiffrer un gain dans un audit IA ?",
    description:
      "Heures gagnées multipliées par le coût horaire, dépenses, erreurs et retards évités ; les ventes possibles sont présentées à part.",
  },
  "audit-041": {
    titre: "IA frugale : que propose l'AFNOR Spec 2213 ?",
    description:
      "Ce référentiel français de mars 2024 évalue l'environnement, l'énergie consommée et l'empreinte carbone des modèles d'IA.",
  },
  "audit-042": {
    titre: "LNE Certif IA : la certification française de l'IA",
    description:
      "Publié en 2024, ce référentiel du LNE évalue 60 critères couvrant conception, entraînement, déploiement et maintenance.",
  },
  "audit-043": {
    titre: "NIST AI RMF : les 4 fonctions pour auditer l'IA",
    description:
      "Govern, Map, Measure et Manage structurent l'audit IA dans ce cadre de janvier 2023, standard de référence aux États-Unis.",
  },
  "audit-044": {
    titre: "ISO/IEC 23894 : gérer les risques liés à l'IA",
    description:
      "Ce standard de 2023 propose un cycle PDCA appliqué aux systèmes IA, complémentaire des normes ISO 42001 et ISO 5338.",
  },
  "audit-045": {
    titre: "Confiance.ai : une méthode d'audit pour l'IA industrielle",
    description:
      "Ce programme français de la DGE fournit une méthodologie et des bibliothèques open source : certification, robustesse, explicabilité.",
  },
  "audit-046": {
    titre: "Recrutement par IA : quelles obligations de l'AI Act ?",
    description:
      "Classée à haut risque sous réserve d'exceptions, elle demande supervision humaine, journaux conservés et information des salariés.",
  },
  "audit-047": {
    titre: "Audit IA dans la finance : quel cadre s'applique ?",
    description:
      "Il s'inscrit dans le SREP de la BCE et le règlement DORA : résilience opérationnelle, modèles de scoring crédit et anti-fraude.",
  },
  "audit-048": {
    titre: "Audit IA en santé : quelles règles l'encadrent ?",
    description:
      "HAS et marquage CE dispositif médical encadrent l'audit : évaluation clinique, performance diagnostique et surveillance après la mise sur le marché.",
  },
  "audit-049": {
    titre: "Maintenance prédictive : que contrôle l'audit IA ?",
    description:
      "Fiabilité des capteurs, qualité des jeux de données et résistance aux perturbations physiques, avec la norme ISO 23894 en repère.",
  },
  "audit-050": {
    titre: "Gouvernance de l'IA : où en est votre organisation ?",
    description:
      "La maturité varie fortement d'un secteur à l'autre : un audit formel situe votre organisation avant d'étendre les usages.",
  },
  "audit-051": {
    titre: "Comment se déroule l'audit IA d'Axion-IA.com ?",
    description:
      "Service par service, avec vous : chaque gain identifié est chiffré en euros avec son calcul, et le plan sur 90 jours dit par quoi commencer.",
  },
  "audit-052": {
    titre: "Que contient le rapport remis après l'audit IA ?",
    description:
      "Vos gains chiffrés en heures et en euros, les tâches à automatiser classées par rentabilité et votre plan d'action sur 90 jours.",
  },
  "audit-053": {
    titre: "Audit IA : métier, technique et règles ensemble",
    description:
      "À partir de vos outils et de vos règles, ce qui peut être confié à l'IA et ce qui ne doit pas l'être est écrit noir sur blanc.",
  },
  "audit-054": {
    titre: "Audit IA sur devis : toute votre entreprise regardée",
    description:
      "Service par service, ce qui freine, coûte et peut rapporter plus, avec un plan d'action écrit. Premier échange gratuit, sans engagement.",
  },
  "audit-058": {
    titre: "IA publique : l'audit recommandé par le Conseil d'État",
    description:
      "Une étude de 2022 recommande l'audit systématique des systèmes IA des administrations, pratique généralisée par la DINUM.",
  },
  "audit-059": {
    titre: "Quand faire un audit IA dans votre entreprise ?",
    description:
      "Quand vous travaillez plus sans garder plus, quand tout passe par une personne, ou quand vous ne savez pas par où commencer avec l'IA.",
  },
  "form-001": {
    titre: "Formation IA en demi-journée pour vos équipes",
    description:
      "Un format de 4 h en intra-entreprise, de 2 à 15 participants, pour découvrir les outils IA sans immobiliser l'équipe.",
  },
  "form-002": {
    titre: "Combien de temps dure une formation IA complète ?",
    description:
      "Les formations complètes d'Axion-IA.com durent 1 à 3 jours, selon le niveau des participants et les outils ciblés.",
  },
  "form-003": {
    titre: "Formation IA puis coaching : un suivi en 3 phases",
    description:
      "Une formation intensive de 1 à 3 jours puis un coaching 1-to-1 régulier : découverte, expérimentation, intégration opérationnelle.",
  },
  "form-004": {
    titre: "Quels outils IA apprend-on en formation ?",
    description:
      "ChatGPT, Claude, Copilot Microsoft 365, Perplexity, Make, Zapier et Notion AI, pour la rédaction, l'automatisation et la recherche.",
  },
  "form-006": {
    titre: "Formation IA : des parcours pour 5 profils",
    description:
      "Dirigeants, managers, marketing, commerciaux et RH : les formations d'Axion-IA.com sont adaptées à chacun de ces profils.",
  },
  "form-008": {
    titre: "Sur quelles tâches l'IA fait-elle gagner du temps ?",
    description:
      "La formation vise d'abord la rédaction, le résumé de documents et la préparation de réunions. Le gain réel se mesure avec vous.",
  },
  "form-009": {
    titre: "IA générative : quel temps récupérable au bureau ?",
    description:
      "McKinsey Global Institute (2023) évalue à 45 minutes par jour le temps récupérable par un salarié de bureau grâce à l'IA générative.",
  },
  "form-010": {
    titre: "Formation découverte IA sur devis pour 2 à 15 personnes",
    description:
      "Une demi-journée de 4 h en entreprise, pour un groupe de 2 à 15 personnes, sur devis, avec les supports pédagogiques inclus.",
  },
  "form-011": {
    titre: "Formation IA d'une journée en entreprise, sur devis",
    description:
      "Pour 2 à 15 personnes, sur devis selon la catégorie : offre générale, par métier ou par secteur. Premier échange gratuit, sans engagement.",
  },
  "form-017": {
    titre: "Une formation IA sur les cas réels de votre entreprise",
    description:
      "Chaque exercice utilise les données, les documents et les enjeux de votre entreprise, sans simulation générique.",
  },
  "form-020": {
    titre: "Conférence IA pour sensibiliser vos dirigeants",
    description:
      "Conférences, keynotes et tables rondes sont des formats courts pour sensibiliser un COMEX en amont d'un programme de formation.",
  },
  "form-021": {
    titre: "Conférence IA sur votre secteur : format et devis",
    description:
      "Une plénière sur 1 journée pour grands effectifs, sur devis selon le périmètre, le format (sur place, à distance ou hybride) et les déplacements.",
  },
  "form-081": {
    titre: "La Journée IA : audit et formation en un seul jour",
    description:
      "Le matin, toute votre entreprise est regardée service par service ; l'après-midi, jusqu'à 15 personnes sont formées, dans vos locaux.",
  },
  "form-082": {
    titre: "Journée IA : la garantie de 10 000 € HT de gains", // price-exempt: seuil de garantie, hors grille
    description:
      "Sous 10 000 € HT de gains identifiés par an : remboursement sur demande écrite, hors dépassement, si décideur et équipe prévue sont là.", // price-exempt: seuil de garantie, hors grille
  },
  "form-083": {
    titre: "Journée IA : ce que l'on regarde dans l'entreprise",
    description:
      "Ce qui la freine, ce qui lui coûte et ce qui peut lui rapporter plus ; les ventes possibles sont présentées à part des gains.",
  },
  "form-084": {
    titre: "Journée IA : comment se passe le jour J ?",
    description:
      "Chaque service est reçu le matin, jusqu'à 15 personnes sont formées l'après-midi et un point sur l'entreprise est fait le soir.",
  },
  "form-085": {
    titre: "La Journée IA pour l'artisan et le commerçant",
    description:
      "Elle convient à l'artisan, au commerçant et à l'indépendant : nous cherchons ce qui peut vous laisser plus à la fin du mois.",
  },
  "form-086": {
    titre: "La Journée IA dans une PME de plusieurs services",
    description:
      "Direction, finances, ressources humaines et informatique : gains chiffrés avec calcul, attestations et règles d'usage écrites.",
  },
  "form-090": {
    titre: "Journée IA : la formation de l'après-midi",
    description:
      "Jusqu'à 15 personnes, même débutantes, avec attestation par personne et règles d'usage écrites, en lien avec l'article 4 de l'AI Act.",
  },
  "form-093": {
    titre: "Après la Journée IA : quelles suites possibles ?",
    description:
      "Formations, automatisations, accompagnement du dirigeant, sites et outils sur mesure : vous choisissez, avec un devis écrit.",
  },
  "form-023": {
    titre: "Que saurez-vous faire après une formation IA ?",
    description:
      "Construire des prompts efficaces, évaluer les réponses de l'IA, l'intégrer à votre travail et appliquer les bonnes pratiques RGPD.",
  },
  "form-025": {
    titre: "Emplois et IA d'ici 2030 : l'estimation de l'OCDE",
    description:
      "L'OCDE estime que 40 % des emplois des pays développés seront significativement transformés par l'IA d'ici 2030.",
  },
  "form-027": {
    titre: "Ancrer la formation IA avec un champion interne",
    description:
      "Sans relais identifié, les acquis retombent : désigner un champion IA fait partie de la restitution de fin de formation.",
  },
  "form-028": {
    titre: "Référent IA interne : un relais après la formation",
    description:
      "La formation peut être complétée par la désignation et le coaching d'un référent IA, pour faciliter l'adoption et l'autonomie.",
  },
  "form-030": {
    titre: "Former les dirigeants à la gouvernance de l'IA",
    description:
      "Politique d'utilisation acceptable, gestion des risques de biais et traçabilité des décisions aidées par l'IA sont abordées.",
  },
  "form-031": {
    titre: "Quel délai avant de suivre une formation IA ?",
    description:
      "Comptez environ 2 semaines entre votre demande et la formation, à une date convenue lors d'un échange gratuit et sans engagement.",
  },
  "form-032": {
    titre: "Où se déroulent les interventions d'Axion-IA.com ?",
    description:
      "Partout en France, en français ou en anglais ; la Journée IA a lieu dans vos locaux, le premier échange en visio ou par téléphone.",
  },
  "form-052": {
    titre: "IA au travail : une compétence demandée en 2027",
    description:
      "Le World Economic Forum classe « travailler efficacement avec l'IA » 3e compétence la plus demandée à l'horizon 2027.",
  },
  "form-059": {
    titre: "AI Act article 4 : faut-il former ses salariés ?",
    description:
      "Les entreprises qui utilisent l'IA prennent des mesures pour sa maîtrise. Le règlement omnibus a assoupli l'obligation, sans la supprimer.",
  },
  "form-060": {
    titre: "RGPD et IA : pourquoi former vos équipes ?",
    description:
      "La CNIL recommande de former les équipes à la minimisation des données, à la transparence algorithmique et aux droits des personnes.",
  },
  "form-063": {
    titre: "Formations IA par secteur : 8 secteurs couverts",
    description:
      "Immobilier, juridique, RH, finance, marketing, logistique, santé et e-commerce font l'objet de formations IA spécialisées.",
  },
  "form-064": {
    titre: "Formation IA pour les équipes RH : quel contenu ?",
    description:
      "Offres d'emploi, lecture des CV avec attention aux biais (la décision reste humaine), accueil des salariés et tableaux de bord RH.",
  },
  "form-067": {
    titre: "Lancer un premier groupe pilote en demi-journée",
    description:
      "Le format de 4 h initie un premier groupe sans mobiliser un budget de formation complet, avec des supports remis à la fin.",
  },
  "form-068": {
    titre: "Bootcamp IA : 3 jours pour un premier prototype",
    description:
      "En 3 jours, une équipe de 2 à 15 personnes apprend les fondamentaux de l'IA générative et produit un prototype d'automatisation.",
  },
  "form-069": {
    titre: "Comment suivre l'effet d'une formation à l'IA ?",
    description:
      "Outils d'IA utilisés au quotidien, temps gagné par semaine et projets lancés ensuite : l'effet de la formation se suit avec vous.",
  },
  "form-071": {
    titre: "Un questionnaire avant chaque formation IA",
    description:
      "Envoyé aux participants avant la session, il permet d'adapter le contenu au niveau réel et aux cas d'usage de votre équipe.",
  },
  "form-072": {
    titre: "Des supports de formation IA tenus à jour",
    description:
      "Ils sont mis à jour tous les 90 jours avec les modèles récents d'OpenAI, Anthropic et Google, utilisés au moment de la formation.",
  },
  "form-073": {
    titre: "Formation IA en intra : sur site ou à distance",
    description:
      "Les formations se font en intra-entreprise, partout en France ou à distance, calibrées sur votre secteur et vos cas réels.",
  },
  "form-075": {
    titre: "Handicap et formation IA : un référent à contacter",
    description:
      "Un référent handicap, joignable avant l'entrée en formation, étudie chaque situation et convient des adaptations possibles.",
  },
  "form-080": {
    titre: "Formation IA à la prospection pour les commerciaux",
    description:
      "LinkedIn Sales Navigator assisté par IA, messages personnalisés à grande échelle et qualification automatique des leads.",
  },
  "ua-001": {
    titre: "Coaching IA individuel : à qui s'adresse-t-il ?",
    description:
      "Indépendant, artisan, commerçant, gérant, dirigeant de PME ou responsable d'association : faire entrer l'IA dans vos décisions.",
  },
  "ua-002": {
    titre: "Coaching 1-to-1 : journée complète ou suivi régulier ?",
    description:
      "Deux formats : une journée pour un dirigeant ou un collaborateur clé, ou une session par mois ou tous les deux mois.",
  },
  "ua-003": {
    titre: "Contrat de coaching IA de 6, 12 ou 24 mois",
    description:
      "Une session par mois ou tous les deux mois pour progresser et intégrer durablement l'IA dans votre quotidien de dirigeant.",
  },
  "ua-004": {
    titre: "Coaching IA : par quoi commence l'accompagnement ?",
    description:
      "Un échange gratuit permet de cartographier vos tâches, de repérer les usages à ROI rapide et de calibrer la journée sur votre poste.",
  },
  "ua-005": {
    titre: "Tout passe par vous ? Le coaching IA du dirigeant",
    description:
      "Quand l'entreprise grandit et que tout passe encore par vous, le coaching travaille sur ce qui peut avancer sans vous attendre.",
  },
  "ua-006": {
    titre: "Coaching IA pour DAF, DRH, DSI et directions",
    description:
      "Reporting financier, recrutement augmenté ou cybersécurité : le coaching 1-to-1 porte sur les outils IA de votre périmètre.",
  },
  "ua-007": {
    titre: "Journée 1-to-1 : un format sur devis",
    description:
      "Pour un collaborateur clé ou un dirigeant : une journée complète calibrée sur le poste réel, supports personnalisés inclus.",
  },
  "ua-008": {
    titre: "Coaching IA régulier sur devis : quelle durée ?",
    description:
      "Contrat de 6, 12 ou 24 mois, avec une session par mois ou tous les 2 mois, pour mener un projet IA stratégique dans la durée.",
  },
  "ua-009": {
    titre: "Coaching IA : viser un premier cas d'usage en production",
    description:
      "Le coaching régulier de 6, 12 ou 24 mois vise la mise en production d'un premier cas d'usage IA dans votre organisation.",
  },
  "ua-010": {
    titre: "Synthèse, reporting, décisions : l'IA pour dirigeant",
    description:
      "Le coaching porte sur les tâches qui prennent le plus de temps sans valeur ajoutée. Le gain se constate poste par poste.",
  },
  "ua-012": {
    titre: "Coaching ou formation collective pour le dirigeant ?",
    description:
      "Harvard Business Review (2024) voit le coaching individuel comme le levier le plus efficace d'adoption de l'IA chez les dirigeants.",
  },
  "ua-013": {
    titre: "Les 5 domaines abordés en coaching 1-to-1 IA",
    description:
      "Productivité personnelle, aide à la décision, communication augmentée, veille automatisée et pilotage des projets IA internes.",
  },
  "ua-014": {
    titre: "Comment se déroule une séance de coaching IA ?",
    description:
      "Trois temps : bilan de la période, travail pratique sur un cas réel de votre poste, puis plan d'action jusqu'à la séance suivante.",
  },
  "ua-015": {
    titre: "Claude pour vos documents et décisions complexes",
    description:
      "Le coaching intègre la maîtrise de Claude (Anthropic) pour synthétiser des documents stratégiques et préparer des décisions.",
  },
  "ua-016": {
    titre: "Coaching IA : vos informations restent confidentielles",
    description:
      "Un accord de confidentialité (NDA) : rien de ce que vous partagez n'est utilisé à d'autres fins ni divulgué à des tiers.",
  },
  "ua-017": {
    titre: "Déontologie du coaching : les principes appliqués",
    description:
      "Axion-IA.com applique la charte ICF : confidentialité, absence de jugement, autonomie du coaché et absence de conflit d'intérêts.",
  },
  "ua-018": {
    titre: "Coaching IA : sur place, en visio ou hybride ?",
    description:
      "Trois formats : dans vos locaux partout en France, en visioconférence (Zoom ou Teams) ou hybride selon la semaine.",
  },
  "ua-019": {
    titre: "Un espace de travail partagé pour chaque coaché",
    description:
      "Sur Notion ou Obsidian, il réunit comptes rendus de séances, prompts testés, ressources recommandées et objectifs du programme.",
  },
  "ua-020": {
    titre: "Quand le dirigeant montre l'exemple sur l'IA",
    description:
      "L'exemplarité du dirigeant coaché est l'un des leviers d'adoption les plus cités par les équipes pour diffuser les pratiques.",
  },
  "ua-022": {
    titre: "Coaching IA : un livrable concret à chaque séance",
    description:
      "Prompt, workflow ou tableau de bord : chaque séance produit un résultat utilisable dès le lendemain, avec un ancrage opérationnel.",
  },
  "ua-023": {
    titre: "Une journée dirigeant et une journée collaborateur",
    description:
      "Le dirigeant structure l'entreprise, un collaborateur clé monte en compétence : deux journées qui peuvent se combiner.",
  },
  "ua-027": {
    titre: "Fin de coaching : votre feuille de route IA 12 mois",
    description:
      "Projets IA priorisés, indicateurs associés, budget indicatif et plan de montée en compétences clôturent chaque programme.",
  },
  "ua-028": {
    titre: "Décision IA critique : un échange gratuit d'abord",
    description:
      "Choix d'outil, lancement ou appel d'offres : un échange gratuit sur rendez-vous, puis la journée 1-to-1 pour structurer la décision.",
  },
  "ua-038": {
    titre: "La méthode GROW appliquée à un projet d'IA",
    description:
      "Définir l'objectif IA, analyser la situation, explorer les options et s'engager sur un plan d'action concret en séance.",
  },
  "ua-040": {
    titre: "Coaching IA quand votre agenda est chargé",
    description:
      "Une session par mois ou tous les deux mois : un compromis entre profondeur d'apprentissage et contraintes opérationnelles.",
  },
  "ua-041": {
    titre: "Des outils IA personnels construits en coaching",
    description:
      "Prompts, assistants et automatisations conçus pendant les séances pour les tâches répétitives et la charge mentale.",
  },
  "ua-046": {
    titre: "Stratégie IA à 18 mois pour dirigeant : quoi prévoir ?",
    description:
      "Priorités d'usage, gouvernance, budget et ressources humaines, réunis dans un plan stratégique IA de 20 à 30 pages.",
  },
  "ua-047": {
    titre: "Comment parler de l'IA à vos équipes ?",
    description:
      "Un module aide à présenter la stratégie IA, à répondre aux craintes de remplacement et à créer une culture d'innovation.",
  },
  "ua-049": {
    titre: "Coaching IA : aucune IA sur vos confidences",
    description:
      "Les informations confidentielles partagées en séance ne sont traitées par aucun outil IA et ne partent pas sans votre accord.",
  },
  "ua-051": {
    titre: "Diffuser l'IA au comité de direction et aux managers",
    description:
      "Le coaching prévoit la transmission des pratiques aux managers de niveau N-1, avec un effet d'entraînement sur le comité.",
  },
  "ua-052": {
    titre: "Module Décisions IA augmentées avec ChatGPT et Claude",
    description:
      "Arbres de décision, simulation de scénarios stratégiques et repérage des angles morts d'une réflexion de dirigeant.",
  },
  "ua-053": {
    titre: "Red teaming IA : challenger vos propres décisions",
    description:
      "Utiliser un LLM comme avocat du diable pour mettre vos choix stratégiques à l'épreuve avant le conseil d'administration.",
  },
  "ua-055": {
    titre: "Résistances à l'IA : accompagner le changement",
    description:
      "Comprendre les résistances, communiquer sans créer d'anxiété et convaincre les sceptiques par de premiers résultats concrets.",
  },
  "ua-056": {
    titre: "Séance de clôture du coaching : les 3 livrables",
    description:
      "La clôture produit un bilan des compétences face aux objectifs, une feuille de route IA 12 mois et un kit de veille autonome.",
  },
  "ua-058": {
    titre: "Coaching IA : devenir autonome sur vos outils",
    description:
      "Le programme 1-to-1 vise l'autonomie du dirigeant sur un socle d'outils IA utilisés chaque semaine dans son travail.",
  },
  "ua-060": {
    titre: "Coaching IA pour fondateurs de startups",
    description:
      "De l'amorçage à la série A : une journée intensive pour intégrer l'IA au produit, puis un coaching de 6 à 24 mois.",
  },
  "impl-001": {
    titre: "Chatbot IA métier : quels usages en entreprise ?",
    description:
      "Demandes clients, FAQ dynamique et assistance interne RH ou finance, avec Claude API et une base de connaissances RAG.",
  },
  "impl-002": {
    titre: "Interroger vos documents internes avec un RAG",
    description:
      "Contrats, procédures et emails se consultent par conversation, sans que les données quittent votre infrastructure.",
  },
  "impl-003": {
    titre: "Quelle stack technique pour un projet d'IA ?",
    description:
      "Next.js, Claude API d'Anthropic, PostgreSQL avec pgvector, Vercel ou Hetzner et Prisma forment la stack standard.",
  },
  "impl-004": {
    titre: "6 domaines à automatiser avec l'IA",
    description:
      "Emails, devis et rapports, veille sectorielle, extraction de données, scoring de leads et relances commerciales.",
  },
  "impl-005": {
    titre: "Délai pour un chatbot branché sur vos documents",
    description:
      "Il dépend de la complexité de la base documentaire et du nombre d'intégrations avec vos outils, et figure dans votre devis.",
  },
  "impl-006": {
    titre: "Projet d'IA en entreprise : les 5 phases",
    description:
      "Audit des besoins et données, prototype, développement et tests, formation des utilisateurs, puis suivi en production de 3 mois.",
  },
  "impl-007": {
    titre: "Délai d'un projet d'IA complexe avec ERP ou CRM",
    description:
      "Plusieurs modules, intégration ERP ou CRM, plusieurs sites : le délai dépend du périmètre et s'écrit dans votre devis, avec les étapes.",
  },
  "impl-008": {
    titre: "Chatbot RAG simple : périmètre et devis",
    description:
      "Jusqu'à 1 000 documents, un canal et deux intégrations : développement et maintenance sur devis selon le périmètre.",
  },
  "impl-009": {
    titre: "Automatiser un processus avec l'IA : sur devis",
    description:
      "Le prix dépend du périmètre, des étapes et des intégrations. Le code sur mesure est l'approche par défaut, les gains se mesurent avec vous.",
  },
  "impl-010": {
    titre: "Projet IA multi-agents et ERP : devis et objectifs",
    description:
      "Système multi-agents, intégration ERP ou tableau de bord IA : sur devis selon le périmètre, avec des objectifs écrits.",
  },
  "impl-014": {
    titre: "RGPD et implémentation IA : quelles protections ?",
    description:
      "Pas de données personnelles envoyées à des API IA tierces sans consentement, chiffrement et droit à l'effacement garanti.",
  },
  "impl-015": {
    titre: "Chatbot IA : informer qu'on parle à une machine",
    description:
      "L'utilisateur est informé qu'il échange avec une IA, conformément à l'article 50 de l'AI Act, dates à vérifier sur EUR-Lex.",
  },
  "impl-016": {
    titre: "Pourquoi Claude comme modèle principal ?",
    description:
      "Claude Sonnet est retenu pour ses textes techniques en français, la non-réutilisation des données clients et le coût par token.",
  },
  "impl-017": {
    titre: "Quels usages de l'IA mettre en place chez vous ?",
    description:
      "Support client, propositions commerciales, contrats, reporting ou veille : nous partons de ce qui freine et coûte à votre entreprise.",
  },
  "impl-018": {
    titre: "Chatbot de support : répondre plus vite aux demandes",
    description:
      "Il réduit fortement le délai de première réponse sur les demandes standard couvertes par sa base documentaire, sans intervention humaine.",
  },
  "impl-019": {
    titre: "Limiter les hallucinations d'un chatbot avec le RAG",
    description:
      "Ancrer les réponses sur des documents vérifiés de votre entreprise réduit sensiblement les hallucinations du modèle.",
  },
  "impl-020": {
    titre: "Connecter l'IA à votre CRM, ERP ou SharePoint",
    description:
      "Salesforce, HubSpot, SAP, Sage, Dolibarr, SharePoint ou Notion, via API sur mesure ; Make et Zapier sur demande seulement.",
  },
  "impl-024": {
    titre: "Code source et documentation : ce qui vous revient",
    description:
      "Chaque implémentation est livrée avec documentation complète, code source propriété du client et formation de vos équipes IT.",
  },
  "impl-025": {
    titre: "Implémentation IA : devis fixe, sans engagement",
    description:
      "Aucune mensualité imposée ni engagement de durée : les indicateurs sont définis avant le projet et mesurés après déploiement.",
  },
  "impl-029": {
    titre: "Projet RAG : pourquoi auditer d'abord vos données ?",
    description:
      "La préparation et la structuration des données sources pèsent lourd dans la charge d'un projet RAG : un audit qualité les précède.",
  },
  "impl-030": {
    titre: "Données sensibles : IA sur site ou cloud souverain",
    description:
      "Pour les données RH, financières ou de santé, un déploiement sur site ou chez OVH Cloud ou Scaleway, sans serveur hors UE.",
  },
  "impl-031": {
    titre: "Systèmes multi-agents : automatiser de bout en bout",
    description:
      "Plusieurs modèles spécialisés enchaînent les étapes, par exemple d'un email client à la réponse et à la mise à jour du CRM.",
  },
  "impl-050": {
    titre: "IA à haut risque : quelles obligations et quand ?",
    description:
      "Documentation, évaluation de conformité et supervision humaine, reportées au 2 décembre 2027 pour l'annexe III, à vérifier sur EUR-Lex.",
  },
  "impl-051": {
    titre: "Comment classer votre projet IA selon l'AI Act ?",
    description:
      "Niveau de risque inacceptable, élevé, limité ou minimal, documentation technique requise et mesures de supervision humaine.",
  },
  "impl-055": {
    titre: "Projet d'IA : faire examiner vos données d'abord",
    description:
      "Gouvernance, qualité, accessibilité et sécurité : cet examen dit quel travail préparatoire est nécessaire avant le projet.",
  },
  "impl-057": {
    titre: "Bases vectorielles pour le RAG : pourquoi pgvector ?",
    description:
      "Devenues indispensables aux projets RAG en 2024 ; PostgreSQL avec pgvector limite la complexité d'exploitation chez le client.",
  },
  "impl-059": {
    titre: "Comment surveiller la dérive d'un modèle d'IA ?",
    description:
      "Alertes automatiques de dérive des données et des concepts, avec des tableaux de bord hebdomadaires sur la qualité des réponses.",
  },
  "impl-060": {
    titre: "Annonces immobilières : les rédiger avec l'IA",
    description:
      "Annonces et comptes rendus de visite sont un usage direct : un volume de rédaction élevé, répétitif et très structuré.",
  },
  "impl-062": {
    titre: "Quels garde-fous éthiques pour une IA en entreprise ?",
    description:
      "Filtrage des contenus inappropriés, limitation des biais et contrôle régulier des réponses par un humain qualifié.",
  },
  "impl-063": {
    titre: "Registre des traitements IA recommandé par la CNIL",
    description:
      "La CNIL recommande un registre spécifique pour les systèmes IA traitant des données personnelles : un modèle pré-rempli est fourni.",
  },
  "impl-070": {
    titre: "Commencer un projet d'IA par un prototype",
    description:
      "Un projet d'IA peut commencer par un prototype que vous essayez avant d'engager le budget complet, au délai écrit au devis.",
  },
  "impl-071": {
    titre: "Sécurité IA : tester les attaques avant de déployer",
    description:
      "Prompt injection, data poisoning et extraction de modèle font l'objet de tests de robustesse au moment du déploiement.",
  },
  "impl-072": {
    titre: "Sécuriser un système d'IA avec le guide de l'ANSSI",
    description:
      "Publié en 2024, ce guide sert d'appui aux implémentations, notamment pour le cloisonnement et la journalisation.",
  },
  "impl-077": {
    titre: "Méthode agile pour un projet d'IA : comment ?",
    description:
      "Sprints de 2 semaines avec démo, priorités selon la valeur métier et validations RGPD dans la définition de terminé.",
  },
  "impl-079": {
    titre: "Comment faire adopter un outil d'IA par vos équipes ?",
    description:
      "Le taux d'adoption est nettement supérieur quand la formation porte sur les cas propres à chaque poste, plutôt que sur l'outil seul.",
  },
  "impl-080": {
    titre: "Conduite du changement dans un projet d'IA",
    description:
      "Communication anticipée, ambassadeurs IA internes et accompagnement individuel des utilisateurs les plus résistants.",
  },
  "web-001": {
    titre: "Site web augmenté par l'IA : que contient-il ?",
    description:
      "Chatbot, contenu SEO généré, recommandations et analyse comportementale, livrés clé en main en 4 à 8 semaines.",
  },
  "web-002": {
    titre: "Ajouter de l'IA à un site existant sans refonte",
    description:
      "Chatbot Claude API, recherche sémantique ou FAQ dynamique sur WordPress, Webflow ou Next.js, sans refonte complète.",
  },
  "web-003": {
    titre: "Projet web IA : les 3 phases et leur durée",
    description:
      "Audit de l'existant (1 semaine), développement des fonctions IA (2 à 6 semaines), puis intégration et formation (1 semaine).",
  },
  "web-009": {
    titre: "Contenu généré par IA : qu'en pense Google ?",
    description:
      "Google distingue le contenu IA utile et validé par un humain du contenu de masse pénalisé : la transparence devient un signal positif.",
  },
  "web-016": {
    titre: "Projet web avec IA : un échange gratuit puis un devis",
    description:
      "En visio ou par téléphone, sans engagement, pour repérer les usages prioritaires ; le chiffrage fait ensuite l'objet d'un devis écrit.",
  },
  "web-017": {
    titre: "Faut-il prévenir qu'un chatbot est une IA ?",
    description:
      "Oui depuis le 2 août 2026 selon l'article 50 de l'AI Act, sauf si cela ressort clairement du contexte. À vérifier sur EUR-Lex.",
  },
  "web-018": {
    titre: "Mention « assistant IA » sur votre chatbot",
    description:
      "Il est recommandé d'indiquer qu'il s'agit d'un assistant IA et de garder une trace des consignes données à l'assistant.",
  },
  "web-019": {
    titre: "Chatbot et RGPD : quelles règles respecter ?",
    description:
      "Base légale documentée, information des personnes, droit à l'effacement et registre de traitement quand des données personnelles sont traitées.",
  },
  "web-023": {
    titre: "Développement assisté par IA : et pour le prix ?",
    description:
      "Les outils comme Claude Code et Cursor apportent un gain de productivité répercuté sur le prix client plutôt que sur la marge.",
  },
  "web-025": {
    titre: "Relier votre chatbot à HubSpot ou Salesforce",
    description:
      "Par API, chaque prospect capté par le chatbot est qualifié et ajouté au suivi commercial sans action manuelle, avec Pipedrive aussi.",
  },
  "web-027": {
    titre: "Chatbot RAG : répondre à partir de vos documents",
    description:
      "Il s'appuie sur vos PDF, Google Docs ou Notion, avec des réponses ancrées dans les sources réelles de votre entreprise.",
  },
  "web-028": {
    titre: "Où sont hébergés les chatbots et sites livrés ?",
    description:
      "Sur une infrastructure européenne (Hetzner et Cloudflare), conforme au RGPD, surveillée et sans SaaS américain pour les données clients.",
  },
  "web-031": {
    titre: "Schéma Speakable : préparer la recherche vocale",
    description:
      "Il indique aux moteurs et aux assistants vocaux les passages à lire en priorité ; Google recommande son adoption.",
  },
  "web-035": {
    titre: "Réponses par IA : les clics vers votre site changent",
    description:
      "Résultats enrichis, réponses générées et position 0 pèsent sur les clics classiques : un site doit aussi être conçu pour être cité.",
  },
  "web-037": {
    titre: "AEO : comment être cité par les moteurs IA ?",
    description:
      "Structurez vos contenus pour répondre aux questions de ChatGPT, Perplexity ou Gemini, avec un balisage JSON-LD adapté.",
  },
  "web-038": {
    titre: "Données structurées JSON-LD d'un site web IA",
    description:
      "Organization, WebSite, FAQPage, Article ou LocalBusiness selon les pages, pour les résumés par IA et les réponses des modèles.",
  },
  "web-044": {
    titre: "Un chatbot ralentit-il votre site web ?",
    description:
      "Chargé de façon synchrone, il peut nuire à l'INP : ici, les chatbots sont chargés en différé pour préserver les Core Web Vitals.",
  },
  "web-047": {
    titre: "Accessibilité d'un site avec IA : quels critères ?",
    description:
      "Conception selon WCAG 2.1 niveau AA : chatbot au clavier et messages clairs ; le niveau atteint est mesuré projet par projet.",
  },
  "web-048": {
    titre: "Site multilingue avec l'IA : à moindre coût",
    description:
      "Une traduction automatique avec relecture et correction humaine coûte moins cher qu'une traduction intégrale du site.",
  },
  "web-049": {
    titre: "Performance : les seuils avant mise en ligne",
    description:
      "Un budget contrôlé automatiquement : LCP de 1,8 s au plus, INP de 100 ms au plus et CLS à 0, sinon la livraison est bloquée.",
  },
  "web-050": {
    titre: "Audit SEO et AEO livré avec votre projet web",
    description:
      "Maturité des données structurées, occasions d'extraits optimisés et plan JSON-LD priorisé selon l'impact métier estimé.",
  },
  "web-053": {
    titre: "Qualifier les prospects avec un chatbot et un CRM",
    description:
      "Budget, autorité, besoin, calendrier et taille sont qualifiés automatiquement, ce qui allège le premier tri des commerciaux.",
  },
  "web-054": {
    titre: "Repérer les pages abandonnées avec l'IA",
    description:
      "Cartes de chaleur, relecture de sessions résumée et prévision d'abandon aident à prioriser les améliorations, avec Plausible.",
  },
  "web-056": {
    titre: "Sécurité d'un site web IA : quelles protections ?",
    description:
      "Politique CSP stricte, en-têtes de sécurité comme HSTS et analyse de vulnérabilités OWASP automatique à chaque déploiement.",
  },
  "web-057": {
    titre: "Protéger un site contre les attaques DDoS et bots",
    description:
      "Avec Cloudflare, pare-feu applicatif et limitation du débit sont configurés par défaut pour préserver la disponibilité.",
  },
  "web-058": {
    titre: "GEO : être cité par ChatGPT, Claude et Gemini",
    description:
      "Le GEO optimise un site pour être cité par les modèles : contenu factuel sourcé, peu d'erreurs et balisage sémantique riche.",
  },
  "web-059": {
    titre: "Fichiers llms.txt et ai.txt : à quoi servent-ils ?",
    description:
      "Ces standards émergents indiquent aux modèles la structure du site et les règles d'usage du contenu, comme robots.txt aux moteurs.",
  },
  "web-060": {
    titre: "Schéma Article : les balises pour les réponses IA",
    description:
      "Perplexity et ChatGPT Search citent en priorité les schémas complets avec auteur, dates de publication, de mise à jour et organisation.",
  },
  "ville-001": {
    titre: "Combien d'habitants à Paris et dans son aire ?",
    description:
      "Environ 2,1 millions d'habitants intra-muros (INSEE 2021) et plus de 12 millions dans l'aire urbaine, soit 18 % des Français.",
  },
  "ville-003": {
    titre: "Île-de-France : quel poids dans l'économie ?",
    description:
      "31 % du PIB national et les sièges de 65 % des entreprises du CAC 40, avec une forte présence de la tech, de la finance et du conseil.",
  },
  "ville-006": {
    titre: "Lyon : population de la ville et de la métropole",
    description:
      "Environ 522 000 habitants intra-muros (INSEE 2021) et 2,3 millions dans la métropole, 2e métropole économique de France.",
  },
  "ville-010": {
    titre: "Lyon : les grandes écoles qui forment à la tech",
    description:
      "L'ENS de Lyon, l'université Claude Bernard Lyon 1 et l'INSA Lyon forment un vivier de talents tech et scientifiques pour l'IA.",
  },
  "ville-011": {
    titre: "Marseille : combien d'habitants ?",
    description:
      "Environ 870 000 habitants intra-muros (INSEE 2021) et 1,76 million dans la métropole Aix-Marseille-Provence, 2e ville de France.",
  },
  "ville-012": {
    titre: "Startups à Marseille : quels pôles tech ?",
    description:
      "Marseille Innovation, la French Tech Aix-Marseille et des pôles maritime, tourisme numérique et logistique, avec le 1er port de France.",
  },
  "ville-015": {
    titre: "Toulouse : population et croissance",
    description:
      "Environ 480 000 habitants intra-muros (INSEE 2021), 1,4 million dans l'aire urbaine et une forte croissance démographique.",
  },
  "ville-018": {
    titre: "French Tech Toulouse : quels secteurs forts ?",
    description:
      "Aérospatial, cybersécurité, santé et agritech, avec l'IoT Valley, un pôle spécialisé dans les objets connectés.",
  },
  "ville-019": {
    titre: "Bordeaux : population et attractivité",
    description:
      "Environ 260 000 habitants intra-muros (INSEE 2021) et 900 000 dans la métropole, attractive depuis le TGV Paris-Bordeaux en 2h04.",
  },
  "ville-020": {
    titre: "Startups à Bordeaux : les secteurs en pointe",
    description:
      "Bordeaux Métropole French Tech anime un écosystème actif dans la wine-tech, la santé, les technologies propres et l'éducation.",
  },
  "ville-022": {
    titre: "Nice : combien d'habitants et de touristes ?",
    description:
      "Environ 344 000 habitants (INSEE 2021), 1 million dans la métropole et 5 millions de touristes par an, 1er pôle hors Paris.",
  },
  "ville-024": {
    titre: "French Tech Côte d'Azur : Nice et Sophia Antipolis",
    description:
      "Cybersécurité, objets connectés, santé et tourisme numérique, avec les bureaux de recherche de plusieurs licornes européennes.",
  },
  "ville-025": {
    titre: "Nantes : population et attractivité",
    description:
      "Environ 320 000 habitants intra-muros (INSEE 2021) et 960 000 dans la métropole, régulièrement citée parmi les villes attractives.",
  },
  "ville-027": {
    titre: "French Tech Nantes : quels domaines ?",
    description:
      "Jeux vidéo, numérique industriel, agroalimentaire numérique et ville intelligente, avec l'incubateur La Ruche.",
  },
  "ville-028": {
    titre: "Strasbourg : population et rôle européen",
    description:
      "Environ 285 000 habitants (INSEE 2021), 850 000 dans l'Eurométropole, et capitale européenne co-siège du Parlement européen.",
  },
  "ville-029": {
    titre: "Strasbourg : un pôle tech transfrontalier",
    description:
      "L'Espace Européen de l'Entreprise et la French Tech Alsace, à proximité de l'Allemagne et de la Suisse, réunissent les startups.",
  },
  "ville-031": {
    titre: "Montpellier : une démographie en croissance",
    description:
      "Environ 295 000 habitants (INSEE 2021), 640 000 dans la métropole, 7e ville de France et une croissance soutenue depuis 30 ans.",
  },
  "ville-034": {
    titre: "Lille : combien d'habitants dans la métropole ?",
    description:
      "Environ 232 000 habitants intra-muros (INSEE 2021), 1,1 million dans la métropole et plus de 2 millions dans l'aire transfrontalière.",
  },
  "ville-036": {
    titre: "French Tech Lille : commerce et logistique",
    description:
      "Une expertise reconnue dans le commerce, l'e-commerce et la chaîne logistique intelligente, avec Décathlon, Leroy Merlin et La Redoute.",
  },
  "ville-037": {
    titre: "Rennes : un pôle numérique français",
    description:
      "Environ 221 000 habitants (INSEE 2021), 450 000 dans la métropole et plus de 10 000 emplois dans les technologies de l'information.",
  },
  "ville-043": {
    titre: "Rouen : population et port fluvial",
    description:
      "Environ 110 000 habitants (INSEE 2021), 660 000 dans la métropole, 1er port fluvial de France et pôle industriel de Normandie.",
  },
  "ville-044": {
    titre: "Rouen : industrie 4.0 et incubateur SEINARI",
    description:
      "La Normandie French Tech relie pétrochimie, pharmacie et logistique fluviale, avec SEINARI comme incubateur phare.",
  },
  "ville-045": {
    titre: "Toulon : population et base navale",
    description:
      "Environ 176 000 habitants (INSEE 2021), 635 000 dans la métropole et la plus grande base navale d'Europe occidentale.",
  },
  "ville-046": {
    titre: "Toulon : tech maritime et cyberdéfense",
    description:
      "Maritime, cyberdéfense liée à la Marine nationale et tourisme intelligent, avec le technopôle de la Mer et l'IFREMER.",
  },
  "ville-047": {
    titre: "Saint-Étienne : population et reconversion",
    description:
      "Environ 171 000 habitants (INSEE 2021), 510 000 dans la métropole : de l'armement et du textile au design et à la créativité.",
  },
  "ville-049": {
    titre: "Le Havre : population et poids du port",
    description:
      "Environ 170 000 habitants (INSEE 2021), 250 000 dans la communauté urbaine et le 1er port français pour les conteneurs.",
  },
  "ville-050": {
    titre: "Le Havre : l'IA au service du port",
    description:
      "Une offre spécialisée dans la logistique portuaire, avec l'Université Le Havre Normandie et l'ISEL pour former des ingénieurs.",
  },
  "ville-051": {
    titre: "Dijon : population et économie",
    description:
      "Environ 155 000 habitants (INSEE 2021), 420 000 dans la métropole, centre agro-industriel et universitaire de la région.",
  },
  "ville-052": {
    titre: "Dijon : Vitagora, agritech et foodtech",
    description:
      "Vitagora, pôle goût-nutrition-santé, des acteurs liés à la viticulture bourguignonne et un nœud logistique ferroviaire.",
  },
  "ville-053": {
    titre: "Angers : population et filière du végétal",
    description:
      "Environ 155 000 habitants (INSEE 2021), 430 000 dans la métropole, et un pôle majeur en horticulture et en French Tech du végétal.",
  },
  "ville-054": {
    titre: "French Tech Angers : végétal et numérique",
    description:
      "Labellisée depuis 2014, Angers est forte dans le végétal avec Végépolys Valley, le numérique et les mobilités électriques.",
  },
  "ville-055": {
    titre: "Reims : population, champagne et patrimoine",
    description:
      "Environ 182 000 habitants (INSEE 2021), 320 000 dans la métropole, connue pour le champagne et la cathédrale classée à l'UNESCO.",
  },
  "ville-057": {
    titre: "Clermont-Ferrand : population et Michelin",
    description:
      "Environ 147 000 habitants (INSEE 2021), 500 000 dans la métropole, siège mondial de Michelin et pôle industriel d'Auvergne.",
  },
  "ville-058": {
    titre: "Clermont-Ferrand : industrie 4.0 et IA",
    description:
      "Pneu intelligent, mobilité et matériaux avancés : Michelin y expérimente l'IA pour optimiser ses procédés de fabrication.",
  },
  "ville-059": {
    titre: "Metz : population, culture et numérique",
    description:
      "Environ 116 000 habitants (INSEE 2021), 400 000 dans la métropole, avec le Centre Pompidou-Metz et une reconversion réussie.",
  },
  "ville-060": {
    titre: "Metz : jeux vidéo et IA industrielle",
    description:
      "Un pôle gaming et esport, et une stratégie d'IA industrielle transfrontalière du Grand Est avec le Luxembourg et l'Allemagne.",
  },
  "ville-061": {
    titre: "Nancy : population, université et recherche",
    description:
      "Environ 104 000 habitants (INSEE 2021), 450 000 dans la métropole, 60 000 étudiants et les laboratoires INRIA Grand Est et LORIA.",
  },
  "ville-062": {
    titre: "Nancy : la recherche en IA et en langage",
    description:
      "Le LORIA-CNRS travaille l'IA et le traitement du langage, avec l'incubateur IMPACT et des partenariats dans le secteur forestier.",
  },
  "ville-063": {
    titre: "Tours : population et situation en Touraine",
    description:
      "Environ 136 000 habitants (INSEE 2021), 380 000 dans la métropole, au cœur de la Touraine et sur l'axe Paris-Bordeaux.",
  },
  "ville-064": {
    titre: "Tours : énergie intelligente et IoT industriel",
    description:
      "Le pôle S2E2 sur l'énergie électrique intelligente, des acteurs de l'IoT industriel et la proximité des centrales de la Loire.",
  },
  "ville-065": {
    titre: "Caen : population, industries et recherche",
    description:
      "Environ 105 000 habitants (INSEE 2021), 430 000 dans la métropole, avec Philips, NXP Semiconductors et la recherche en mémoires.",
  },
  "ville-067": {
    titre: "Brest : population et ville maritime",
    description:
      "Environ 140 000 habitants (INSEE 2021), 400 000 dans la métropole, avec la base de la Marine nationale et l'IFREMER.",
  },
  "ville-068": {
    titre: "Brest : l'IA au service des sciences de la mer",
    description:
      "IFREMER, École Navale et IMT Atlantique y innovent en IA pour l'observation des océans et la robotique sous-marine.",
  },
  "ville-069": {
    titre: "Limoges : porcelaine et céramique de pointe",
    description:
      "Environ 129 000 habitants (INSEE 2021), 300 000 dans la métropole, porcelaine, céramique haute technologie et école ENSIL-ENSCI.",
  },
  "ville-070": {
    titre: "Limoges : céramiques techniques et photonique",
    description:
      "Le pôle ESTER Technopole et des PME en fabrication additive et photonique, où l'IA d'optimisation des procédés est demandée.",
  },
  "ville-071": {
    titre: "Orléans : population et entreprises attirées",
    description:
      "Environ 114 000 habitants (INSEE 2021), 440 000 dans la métropole, à 1h10 de Paris : logistique, cosmétique et pharmacie.",
  },
  "ville-073": {
    titre: "Amiens : population et activités industrielles",
    description:
      "Environ 133 000 habitants (INSEE 2021), 290 000 dans la métropole, pôle industriel et agroalimentaire avec logistique automatisée.",
  },
  "ville-075": {
    titre: "Perpignan : population et carrefour logistique",
    description:
      "Environ 120 000 habitants (INSEE 2021), 340 000 dans la métropole, entre France et Espagne, avec un hub de fret européen.",
  },
  "ville-076": {
    titre: "Besançon : capitale de la microtechnique",
    description:
      "Environ 117 000 habitants (INSEE 2021), 260 000 dans la métropole, avec le laboratoire FEMTO-ST en sciences de l'ingénieur.",
  },
  "ville-078": {
    titre: "Poitiers : population, université et recherche",
    description:
      "Environ 90 000 habitants (INSEE 2021), 26 000 étudiants et un pôle de recherche en matériaux, chimie et sciences humaines numériques.",
  },
  "ville-079": {
    titre: "La Rochelle : pionnière de la mobilité électrique",
    description:
      "Environ 79 000 habitants (INSEE 2021), pionnière du développement durable avec le projet Île de Ré 100% électrique.",
  },
  "ville-080": {
    titre: "La Rochelle : cleantech maritime et offshore",
    description:
      "Cleantech maritime et énergie en mer, avec le technopôle Atlantech et des startups en transition énergétique et mobilité.",
  },
  "ville-081": {
    titre: "Chambéry : montagne, tourisme et énergies",
    description:
      "Environ 63 000 habitants (INSEE 2021), 230 000 dans la métropole, pour les technologies de montagne et les énergies renouvelables.",
  },
  "ville-082": {
    titre: "Mulhouse : population et industrie frontalière",
    description:
      "Environ 108 000 habitants (INSEE 2021), 285 000 dans la métropole : automobile, chimie et textile technique, près de l'Allemagne.",
  },
  "ville-083": {
    titre: "Pau : du pétrole à l'hydrogène",
    description:
      "Environ 77 000 habitants (INSEE 2021), un pôle pétrolier avec le centre de recherche de TotalEnergies et une reconversion engagée.",
  },
  "ville-084": {
    titre: "Avignon : culture, logistique et agritech",
    description:
      "Environ 93 000 habitants (INSEE 2021), 350 000 dans l'agglomération, au carrefour Rhône-Durance, avec un pôle agritech.",
  },
  "ville-085": {
    titre: "Valence : logistique, plasturgie et mécanique",
    description:
      "Environ 64 000 habitants (INSEE 2021), 220 000 avec Romans : nœud logistique, agroalimentaire et mécanique de précision.",
  },
  "ville-086": {
    titre: "Bayonne : un pôle tech sur la côte basque",
    description:
      "Environ 52 000 habitants (INSEE 2021), 320 000 avec Anglet et Biarritz, une zone côtière attractive pour les entreprises numériques.",
  },
  "ville-087": {
    titre: "Chartres : la Cosmetic Valley et l'industrie",
    description:
      "Environ 38 000 habitants (INSEE 2021), 140 000 dans l'agglomération, avec des sites de L'Oréal, LVMH et de la pharmacie.",
  },
  "ville-088": {
    titre: "Brive : agroalimentaire et contrôle qualité",
    description:
      "Environ 47 000 habitants (INSEE 2021), un hub agroalimentaire où l'IA de contrôle qualité et de traçabilité progresse.",
  },
  "ville-089": {
    titre: "Annecy : mécanique de précision et outdoor",
    description:
      "Environ 127 000 habitants (INSEE 2021), 225 000 dans l'agglomération : décolletage, mécatronique et technologies des sports outdoor.",
  },
  "ville-090": {
    titre: "Aix-en-Provence : une ville d'affaires",
    description:
      "Environ 143 000 habitants (INSEE 2021), dans la métropole Aix-Marseille-Provence, avec de nombreux sièges de groupes internationaux.",
  },
  "ville-092": {
    titre: "Montbéliard : berceau automobile et robotique",
    description:
      "Environ 26 000 habitants (INSEE 2021), berceau de l'industrie automobile française, avec des compétences en industrie 4.0 et robotique.",
  },
  "ville-093": {
    titre: "Angoulême : bande dessinée et création numérique",
    description:
      "Environ 42 000 habitants (INSEE 2021), capitale de la bande dessinée et pôle du motion design et de l'animation 3D.",
  },
  "ville-094": {
    titre: "Troyes : textile, mode et IA appliquée",
    description:
      "Environ 60 000 habitants (INSEE 2021), capitale de la bonneterie, qui développe l'IA pour la mode : vision et gestion des stocks.",
  },
  "ville-095": {
    titre: "Thionville : services aux frontaliers du Luxembourg",
    description:
      "Environ 41 000 habitants (INSEE 2021), 200 000 dans l'agglomération, un pôle de services financiers et informatiques.",
  },
  "ville-096": {
    titre: "Vannes : tourisme numérique et mer",
    description:
      "Environ 56 000 habitants (INSEE 2021), 180 000 dans l'agglomération, avec une tech côtière autour de la mer et des énergies marines.",
  },
  "ville-097": {
    titre: "Saint-Nazaire : construction navale et IA",
    description:
      "Environ 70 000 habitants (INSEE 2021), pôle mondial de construction navale qui développe l'IA pour la conception numérique.",
  },
  "ville-098": {
    titre: "Lorient : course au large et IA embarquée",
    description:
      "Environ 57 000 habitants (INSEE 2021), 1er port thonnier français et compétences en bateaux de course avec IA embarquée.",
  },
  "ai-act-001": {
    titre: "AI Act : quel calendrier d'application ?",
    description:
      "Entré en vigueur le 1er août 2024, il s'applique par étapes ; le haut risque est reporté à décembre 2027 et août 2028, à vérifier sur EUR-Lex.",
  },
  "ai-act-002": {
    titre: "AI Act : de l'IA interdite au risque minimal",
    description:
      "Risque inacceptable interdit, haut risque avec obligations strictes, risque limité avec transparence, risque minimal sans obligation spécifique.",
  },
  "ai-act-003": {
    titre: "Quelles pratiques d'IA sont interdites dans l'UE ?",
    description:
      "Notation sociale par les gouvernements, manipulation subliminale, abus de vulnérabilités et, sauf exceptions, biométrie en direct dans l'espace public.",
  },
  "ai-act-004": {
    titre: "IA à haut risque : quels domaines sont visés ?",
    description:
      "L'annexe III vise notamment l'éducation, les ressources humaines, le crédit, les assurances, la santé, la biométrie et les frontières.",
  },
  "ai-act-005": {
    titre: "Haut risque : quelles obligations respecter ?",
    description:
      "Gestion des risques, gouvernance des données, documentation, journaux, transparence, supervision humaine, exactitude et robustesse.",
  },
  "ai-act-006": {
    titre: "Grands modèles GPAI : les obligations renforcées",
    description:
      "Au-delà de 10^25 FLOPs d'entraînement, transparence et évaluation des risques systémiques sont renforcées depuis août 2025.",
  },
  "ai-act-007": {
    titre: "IA à haut risque : l'enregistrement européen",
    description:
      "Les systèmes de l'annexe III s'inscrivent dans une base européenne avant mise sur le marché ; report au 2 décembre 2027 à vérifier.",
  },
  "ai-act-008": {
    titre: "Sanctions de l'AI Act : quels montants pour une PME ?",
    description:
      "Jusqu'à 35 millions d'euros ou 7 % du CA selon le manquement ; pour les PME, c'est le montant le plus bas des deux qui s'applique.",
  },
  "ai-act-009": {
    titre: "Chatbots et deepfakes : la transparence exigée",
    description:
      "Les utilisateurs doivent être informés qu'ils échangent avec une IA, et les deepfakes doivent être clairement signalés.",
  },
  "ai-act-010": {
    titre: "Quelle autorité contrôle l'AI Act en France ?",
    description:
      "À l'automne 2026, la loi de désignation était encore discutée : coordination envisagée à la DGCCRF et rôle central à la CNIL.",
  },
  "ai-act-011": {
    titre: "AI Act : la recherche et développement est-elle visée ?",
    description:
      "Les systèmes en phase de R&D n'ont pas les mêmes obligations qu'en production, mais les tests en conditions réelles ne sont pas couverts.",
  },
  "ai-act-012": {
    titre: "AI Act : quelles aides pour les PME et startups ?",
    description:
      "Bacs à sable réglementaires, frais d'évaluation de conformité proportionnés à la taille et soutien des autorités nationales.",
  },
  "ai-act-013": {
    titre: "AI Office : à quoi sert le bureau européen de l'IA ?",
    description:
      "Créé au sein de la Commission européenne, il coordonne la mise en œuvre de l'AI Act et supervise les modèles à risque systémique.",
  },
  "ai-act-014": {
    titre: "Décision par IA : le droit à une explication",
    description:
      "Pour une IA à haut risque de l'annexe III, les personnes concernées peuvent obtenir une explication claire du rôle du système.",
  },
  "ai-act-015": {
    titre: "AI Act : concerne-t-il les entreprises hors UE ?",
    description:
      "Oui, pour les systèmes utilisés dans l'UE : fournisseurs, utilisateurs, importateurs et distributeurs sont visés, où qu'ils soient.",
  },
  "ai-act-016": {
    titre: "Machines et dispositifs médicaux : double conformité",
    description:
      "L'IA intégrée dans un produit déjà réglementé par l'UE doit respecter à la fois l'AI Act et la réglementation de son secteur.",
  },
  "ai-act-017": {
    titre: "Surveillance après mise sur le marché d'une IA",
    description:
      "Les fournisseurs d'IA à haut risque surveillent leurs systèmes en continu et déclarent les incidents graves à l'autorité nationale.",
  },
  "ai-act-018": {
    titre: "GPAI et droit d'auteur : quelles obligations ?",
    description:
      "Les fournisseurs respectent le droit d'auteur, dont la directive 2019/790, et publient une politique en la matière.",
  },
  "ai-act-019": {
    titre: "Analyse d'impact sur les droits fondamentaux",
    description:
      "Elle vise certains utilisateurs d'IA à haut risque : organismes publics, services publics et évaluation de solvabilité ou d'assurance.",
  },
  "ai-act-020": {
    titre: "Audit de conformité AI Act : que contient-il ?",
    description:
      "Cartographie des systèmes, classification des risques, écarts de documentation, gouvernance des données, biais et supervision humaine.",
  },
  "ai-act-021": {
    titre: "ISO 42001, un complément à l'AI Act",
    description:
      "La norme de management de l'IA ISO/IEC 42001:2023 est recommandée pour structurer la gouvernance des entreprises européennes.",
  },
  "ai-act-022": {
    titre: "Marquage CE pour une IA à haut risque",
    description:
      "Il atteste la conformité aux exigences essentielles du règlement, après évaluation, pour les systèmes mis sur le marché de l'UE.",
  },
  "ai-act-024": {
    titre: "IA déjà sur le marché : quel régime transitoire ?",
    description:
      "Les dates d'application sont reportées au 2 décembre 2027 et au 2 août 2028 ; le détail des transitions est à vérifier sur EUR-Lex.",
  },
  "ai-act-025": {
    titre: "Informer qu'on parle à un assistant virtuel",
    description:
      "Obligation en vigueur depuis le 2 août 2026, sauf si le contexte le montre clairement ; seul le marquage des contenus est différé.",
  },
  "ai-act-026": {
    titre: "Fournisseur d'IA hors UE : un représentant exigé",
    description:
      "Pour une IA à haut risque, le fournisseur établi hors de l'UE désigne un représentant autorisé établi dans l'UE.",
  },
  "ai-act-027": {
    titre: "IA dans la justice : un classement à haut risque",
    description:
      "Les systèmes d'aide à la décision pour les tribunaux sont classés à haut risque et soumis aux obligations les plus strictes.",
  },
  "ai-act-028": {
    titre: "AI Act et RGPD : quelle différence ?",
    description:
      "Le RGPD cible les données personnelles ; l'AI Act cible les systèmes d'IA dans leur ensemble, avec ou sans données personnelles.",
  },
  "ai-act-029": {
    titre: "Maîtrise de l'IA : que demande l'article 4 ?",
    description:
      "Depuis le 2 février 2025, l'entreprise qui utilise l'IA favorise la maîtrise de ses équipes, sans garantir un niveau précis.",
  },
  "ai-act-030": {
    titre: "Codes de conduite volontaires pour l'IA",
    description:
      "Pour les systèmes qui ne sont pas à haut risque, des associations professionnelles peuvent élaborer des codes validés par l'AI Office.",
  },
  "roi-ia-001": {
    titre: "IA générative : quelle valeur pour l'économie ?",
    description:
      "McKinsey (2023) estime qu'elle pourrait ajouter 2 600 à 4 400 milliards USD par an, avec 40 % de productivité sur certains processus.",
  },
  "roi-ia-002": {
    titre: "Quels usages de l'IA créent le plus de valeur ?",
    description:
      "Selon McKinsey (2023) : contenu marketing, service client, recherche et développement et chaîne logistique, avec des effets chiffrés.",
  },
  "roi-ia-003": {
    titre: "IA générative en entreprise : la projection Gartner",
    description:
      "Gartner prévoyait 80 % d'entreprises utilisant des modèles génératifs en production à l'horizon 2026, contre moins de 5 % début 2023.",
  },
  "roi-ia-005": {
    titre: "IA : pourquoi éviter les projets isolés ?",
    description:
      "Selon BCG (2023), une adoption systématique (formation, processus, données) donne des gains de productivité 1,5x supérieurs.",
  },
  "roi-ia-008": {
    titre: "IA au support client : quel effet mesuré ?",
    description:
      "Une étude Stanford HAI et MIT (2023) relève 14 % de productivité en plus en moyenne, avec un bénéfice plus marqué pour les juniors.",
  },
  "roi-ia-009": {
    titre: "GitHub Copilot : quel gain pour les développeurs ?",
    description:
      "Cet assistant de code accélère les tâches de développement répétitives ; le gain réel se mesure sur les tâches de votre équipe.",
  },
  "roi-ia-012": {
    titre: "IA et économie mondiale d'ici 2030 selon PwC",
    description:
      "PwC (2023) évalue la contribution possible à 15 700 milliards USD, dont 6 600 par la productivité et 9 100 par la consommation.",
  },
  "roi-ia-016": {
    titre: "Budgets IA : ce que prévoient les dirigeants",
    description:
      "Selon Accenture (2024), 97 % voient l'IA au cœur de leur croissance et 75 % prévoient d'augmenter leur budget IA de plus de 20 %.",
  },
  "roi-ia-018": {
    titre: "IA et recrutement : trier les CV plus vite",
    description:
      "L'IA peut réduire le temps de présélection et le coût d'une embauche, avec des outils classés à haut risque par l'AI Act.",
  },
  "roi-ia-024": {
    titre: "Entreprises avancées en IA : quel écart de valeur ?",
    description:
      "Selon BCG (2023), les 10 % les plus avancées tirent 3x plus de valeur de l'IA que la médiane, d'où l'intérêt d'une stratégie.",
  },
  "roi-ia-026": {
    titre: "Stratégie IA : où en sont les dirigeants français ?",
    description:
      "Selon Deloitte (2024), 70 % jugent l'IA essentielle à leur compétitivité, mais seuls 12 % ont une stratégie complète déployée.",
  },
  "roi-ia-032": {
    titre: "Ne pas adopter l'IA : quel risque selon Gartner ?",
    description:
      "Gartner (2025) évoque un risque de perdre 10-15 % de part de marché face aux concurrents nés avec l'IA, sous 2 ans.",
  },
  "roi-ia-034": {
    titre: "IA et croissance : ce qu'observe McKinsey",
    description:
      "En 2024, le quart le plus avancé a plus souvent une croissance des revenus supérieure à 15 % et des coûts réduits de plus de 10 %.",
  },
  "roi-ia-038": {
    titre: "IA, données et compétences : investir ensemble",
    description:
      "Selon Accenture (2023), investir dans les trois à la fois donne un ROI 3x supérieur à l'investissement dans la seule technologie.",
  },
  "roi-ia-039": {
    titre: "IA et logistique : réduire transport et stockage",
    description:
      "L'optimisation des tournées et des entrepôts peut réduire ces coûts ; l'ampleur du gain dépend des flux et des données de chaque site.",
  },
  "roi-ia-043": {
    titre: "IA et recommandations produits dans le commerce",
    description:
      "Selon Bain (2024), la valeur vie client a augmenté de 15-25 % sur 24 mois chez les détaillants ayant personnalisé avec l'IA.",
  },
  "roi-ia-044": {
    titre: "IA multimodale : la tendance vue par Gartner",
    description:
      "Texte, image et voix : Gartner la classe tendance n°1 de 2025-2026, avec un marché estimé à 67 milliards USD en 2025.",
  },
};
