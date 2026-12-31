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
};
