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
      "Jusqu'à 35 M€ ou 7 % du CA mondial pour les pratiques interdites, et 15 M€ ou 3 % pour les manquements sur le haut risque.",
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
    titre: "Journée IA : la garantie de 10 000 € HT de gains",
    description:
      "Sous 10 000 € HT de gains identifiés par an, la journée est remboursée sur demande écrite, hors heures de dépassement, selon les CGV.",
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
};
