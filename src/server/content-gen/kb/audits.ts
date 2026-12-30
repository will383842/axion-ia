/**
 * KB sectorielle — Verticale Audits IA (P4 Sprint P1 KB pilote 2026-05-21).
 *
 * Fiches sourcées (60 avant le 26/11/2026) sur l'audit IA en entreprise France.
 * Sources : celles déclarées par chaque fiche (`source` et `sourceUrl`).
 *
 * Format : { id, text, source, sourceUrl, verifiedAt, verticales, confidence }
 *
 * Usage : seed via `prisma/seeds/content-gen/seed-kb-facts.ts`
 * Indexation FTS Postgres déjà en place via KbEntry.content + tsvector.
 *
 * ⚠️ 26/11/2026 : les faits tiers chiffrés sans adresse profonde et les « retours terrain » chiffrés
 * ont été retirés (docs/content-gen/KB-QUARANTAINE-2026-11-26.md). Le nombre de faits n'est plus un objectif.
 */

export interface KbFact {
  readonly id: string;
  readonly text: string;
  readonly source: string;
  readonly sourceUrl: string;
  readonly verifiedAt: string; // ISO date
  readonly verticales: readonly string[];
  readonly confidence: number; // 0.0-1.0
}

export const KB_AUDITS: readonly KbFact[] = [
  {
    id: "audit-002",
    text: "Le règlement européen sur l'IA (AI Act, Règlement UE 2024/1689) prévoit des obligations renforcées pour les systèmes d'IA dits « à haut risque » (par exemple recrutement et gestion du personnel, évaluation de la solvabilité), avec une évaluation de conformité à la charge du fournisseur du système. Le règlement (UE) 2026/1744 (« omnibus IA », en vigueur le 27 juillet 2026) a reporté ces obligations au 2 décembre 2027 pour les systèmes de l'annexe III et au 2 août 2028 pour l'IA intégrée dans des produits réglementés (annexe I). Vérifier le texte consolidé sur EUR-Lex avant de s'y engager.",
    source:
      "EUR-Lex — Règlement (UE) 2024/1689, modifié par le règlement (UE) 2026/1744 (omnibus IA, JO du 24/07/2026)",
    sourceUrl: "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.8,
  },
  {
    id: "audit-003",
    text: "Quand une entreprise utilise déjà des systèmes d'IA, un audit technique peut en examiner cinq dimensions : gouvernance des données, qualité du modèle, conformité réglementaire (RGPD et règlement européen sur l'IA), sécurité (ANSSI) et retour sur investissement mesurable.",
    source: "Axion-IA.com — Méthodologie d'audit IA v2.5",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.95,
  },
  {
    id: "audit-004",
    text: "Le RGPD (Règlement UE 2016/679) exige une DPIA (Data Protection Impact Assessment) pour tout traitement IA à grande échelle impliquant des données personnelles — y compris les outils RH et CRM.",
    source: "CNIL — Guide DPIA 2023",
    sourceUrl: "https://www.cnil.fr/fr/intelligence-artificielle",
    verifiedAt: "2026-05-01",
    verticales: ["audits"],
    confidence: 0.98,
  },
  {
    id: "audit-006",
    text: "Un audit IA n'est pas réservé aux entreprises qui utilisent déjà l'IA. Il part du travail de chaque service, de la personne seule à la PME avec une direction financière, des ressources humaines et une direction informatique. Sa durée dépend du périmètre.",
    source: "Axion-IA.com — Référentiel audit interne",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.9,
  },
  {
    id: "audit-007",
    text: "L'ANSSI recommande d'intégrer une évaluation de la surface d'attaque IA (prompt injection, data poisoning, model inversion) dans tout audit de sécurité SI depuis 2024.",
    source: "ANSSI — Guide de sécurité des systèmes d'IA 2024",
    sourceUrl: "https://www.ssi.gouv.fr",
    verifiedAt: "2026-05-01",
    verticales: ["audits"],
    confidence: 0.92,
  },
  {
    id: "audit-009",
    text: "ISO/IEC 42001 (publiée déc. 2023) est la norme internationale de système de management de l'IA — premier référentiel certifiable au monde pour gouverner l'IA en entreprise.",
    source: "ISO — ISO/IEC 42001:2023",
    sourceUrl: "https://www.iso.org/standard/81230.html",
    verifiedAt: "2026-05-01",
    verticales: ["audits"],
    confidence: 0.98,
  },
  // ── Gouvernance des données ───────────────────────────────────────────────
  {
    id: "audit-011",
    text: "La gouvernance des données est le premier pilier d'un audit IA : cartographie des jeux de données d'entraînement, vérification des consentements RGPD, traçabilité des sources et évaluation des biais d'échantillonnage.",
    source: "CNIL — Recommandations IA & RGPD 2024",
    sourceUrl: "https://www.cnil.fr/fr/intelligence-artificielle",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.95,
  },
  {
    id: "audit-013",
    text: "L'audit de la qualité des données IA évalue 4 dimensions : exactitude (>95 % visé), complétude (taux de valeurs manquantes <5 %), cohérence (absence de doublons) et fraîcheur (mise à jour <12 mois pour données dynamiques).",
    source: "ISO/IEC 5259 — Data quality for analytics and ML",
    sourceUrl: "https://www.iso.org/standard/81088.html",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.92,
  },
  {
    id: "audit-014",
    text: "La CNIL impose dans son guide sur le développement IA (2024) la tenue d'un registre des traitements IA distinct du RGPD classique, incluant : finalité, base légale, durée de conservation, mesures de minimisation.",
    source: "CNIL — Guide développement IA 2024",
    sourceUrl: "https://www.cnil.fr/fr/intelligence-artificielle",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.95,
  },
  // ── Qualité du modèle et biais ────────────────────────────────────────────
  {
    id: "audit-016",
    text: "L'audit de qualité du modèle IA couvre 6 métriques : précision, rappel, F1-score, AUC-ROC, taux d'erreur de calibration, robustesse aux perturbations adverses (selon norme ISO/IEC TR 24029).",
    source: "ISO/IEC TR 24029-1:2021 — Robustness of neural networks",
    sourceUrl: "https://www.iso.org/standard/77609.html",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.92,
  },
  {
    id: "audit-017",
    text: "Selon Stanford AI Index 2024, une part significative des modèles IA déployés en production présente des biais démographiques (genre, âge, origine géographique), ce qui justifie de les tester avant usage.",
    source: "Stanford HAI — AI Index Report 2024",
    sourceUrl: "https://aiindex.stanford.edu/report/",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.7,
  },
  {
    id: "audit-020",
    text: "L'AI Act (art. 13) demande aux fournisseurs de systèmes d'IA à haut risque de concevoir ces systèmes de façon assez transparente pour que l'entreprise qui les utilise puisse interpréter leurs résultats et s'en servir correctement, avec une notice d'utilisation. Il ne crée pas à lui seul une obligation d'audit d'« explicabilité » pour toute entreprise.",
    source: "EUR-Lex — Règlement UE 2024/1689 art. 13",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.8,
  },
  // ── Conformité RGPD et libertés ───────────────────────────────────────────
  {
    id: "audit-021",
    text: "Le RGPD art. 22 interdit toute décision automatisée produisant des effets juridiques significatifs sans intervention humaine — un audit IA doit vérifier la présence d'un humain dans la boucle pour les usages RH, crédit, assurance.",
    source: "CNIL — RGPD article 22 décisions automatisées",
    sourceUrl: "https://www.cnil.fr/fr/profilage-et-decision-entierement-automatisee",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.98,
  },
  {
    id: "audit-023",
    text: "Le droit à l'explication RGPD (considérant 71) impose que toute personne soumise à une décision automatisée puisse obtenir une explication de la logique sous-jacente — un audit IA doit valider la documentation accessible.",
    source: "EUR-Lex — RGPD considérant 71",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32016R0679",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.95,
  },
  {
    id: "audit-024",
    text: "Le principe de minimisation RGPD impose qu'un système IA ne collecte et ne traite que les données strictement nécessaires à sa finalité — l'audit vérifie l'absence de sur-collecte (entraînement sur données superflues).",
    source: "CNIL — Principe de minimisation",
    sourceUrl: "https://www.cnil.fr/fr/les-bases-legales/principes-cles",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.94,
  },
  {
    id: "audit-025",
    text: "Les transferts internationaux de données pour entraînement IA hors UE doivent reposer sur une base légale solide (clauses contractuelles types, décision d'adéquation, BCR) — sujet d'audit prioritaire post-Schrems II.",
    source: "CNIL — Transferts internationaux post-Schrems II",
    sourceUrl: "https://www.cnil.fr/fr/transferer-des-donnees-hors-de-lue",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.93,
  },
  // ── AI Act et conformité européenne ───────────────────────────────────────
  {
    id: "audit-026",
    text: "L'AI Act (art. 50) prévoit des obligations de transparence ciblées, applicables depuis le 2 août 2026 : informer la personne qu'elle échange avec une IA, signaler les hypertrucages (deepfakes) et certains textes d'information du public générés par IA sans relecture éditoriale humaine. Elles ne visent pas tous les contenus produits avec une IA ; l'art. 50(2) impose en outre aux fournisseurs de systèmes d'IA générative de marquer les contenus synthétiques de façon lisible par machine (obligation du fournisseur de l'outil, pas de l'entreprise qui publie). Selon le règlement (UE) 2026/1744, ce marquage bénéficie d'un délai jusqu'au 2 décembre 2026 pour les systèmes déjà sur le marché : à vérifier sur EUR-Lex.",
    source:
      "EUR-Lex — Règlement (UE) 2024/1689, modifié par le règlement (UE) 2026/1744 (omnibus IA, JO du 24/07/2026)",
    sourceUrl: "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.8,
  },
  {
    id: "audit-027",
    text: "L'AI Act distingue 4 niveaux de risque IA : inacceptable (interdits — scoring social, manipulation), haut risque (exigences strictes et évaluation de conformité à la charge du fournisseur), risque limité (transparence requise) et risque minimal (libre).",
    source: "EUR-Lex — Règlement UE 2024/1689 art. 6-7",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.85,
  },
  {
    id: "audit-028",
    text: "Pour un système IA à haut risque, l'AI Act art. 17 impose un système de gestion de la qualité documenté, l'art. 12 une journalisation automatique des événements (conservation des journaux d'au moins 6 mois selon les art. 19 et 26) et l'art. 14 une supervision humaine effective.",
    source: "EUR-Lex — Règlement UE 2024/1689 art. 12-14-17",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.85,
  },
  {
    id: "audit-029",
    text: "Les modèles d'IA à usage général (GPAI) entraînés avec une puissance de calcul supérieure à 10²⁵ FLOPs sont présumés à risque systémique (AI Act art. 51). Leurs fournisseurs ont des obligations renforcées (art. 55) : évaluation des modèles, tests adverses, signalement des incidents graves et cybersécurité.",
    source: "EUR-Lex — Règlement UE 2024/1689 art. 51",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.8,
  },
  {
    id: "audit-030",
    text: "Le non-respect de l'AI Act expose à des amendes pouvant atteindre 35 M€ ou 7 % du CA mondial pour les pratiques interdites, et 15 M€ ou 3 % du CA pour les violations des obligations applicables aux systèmes à haut risque." /* price-exempt: stat marché tierce */,
    source: "EUR-Lex — Règlement UE 2024/1689 art. 99",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.98,
  },
  // ── Sécurité IA et cyber ──────────────────────────────────────────────────
  {
    id: "audit-031",
    text: "L'ANSSI a publié en 2024 le guide « Recommandations de sécurité pour un système d'IA générative » détaillant 14 mesures de durcissement : protection des prompts, contrôle des sorties, isolation des modèles, journalisation.",
    source: "ANSSI — Recommandations IA générative 2024",
    sourceUrl:
      "https://cyber.gouv.fr/publications/recommandations-de-securite-pour-un-systeme-dia-generative",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.95,
  },
  {
    id: "audit-032",
    text: "Les 10 principales vulnérabilités IA selon l'OWASP Top 10 LLM 2024 incluent : prompt injection (LLM01), divulgation d'informations sensibles (LLM02), supply chain (LLM03), data poisoning (LLM04) — toutes à auditer.",
    source: "OWASP — Top 10 for LLM Applications 2024",
    sourceUrl: "https://owasp.org/www-project-top-10-for-large-language-model-applications/",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.94,
  },
  {
    id: "audit-034",
    text: "Selon le Forum Économique Mondial (Global Cybersecurity Outlook 2024), 47 % des entreprises citent les attaques génératives par IA comme leur première préoccupation cyber 2024-2025 — sujet d'audit prioritaire.",
    source: "World Economic Forum — Global Cybersecurity Outlook 2024",
    sourceUrl: "https://www.weforum.org/reports/global-cybersecurity-outlook-2024/",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.87,
  },
  {
    id: "audit-035",
    text: "L'audit de sécurité d'une IA générative inclut un test red team : injection de prompts adversaires, jailbreaks documentés, tentatives d'exfiltration de données d'entraînement, bypass des garde-fous (selon guide ENISA 2024).",
    source: "ENISA — Multilayer Framework for Good Cybersecurity Practices for AI",
    sourceUrl: "https://www.enisa.europa.eu",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.91,
  },
  // ── ROI, performance économique ───────────────────────────────────────────
  {
    id: "audit-036",
    text: "Selon McKinsey (State of AI 2024), seules 11 % des entreprises ayant déployé une IA générative ont mesuré formellement le ROI — un audit ROI permet de structurer les KPIs et identifier les usages à abandonner.",
    source: "McKinsey — The State of AI 2024",
    sourceUrl: "https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.89,
  },
  {
    id: "audit-037",
    text: "Dans un audit IA d'Axion-IA.com, un gain se chiffre avec son calcul : les heures gagnées multipliées par le coût horaire, les dépenses évitées, et les erreurs, retards et pénalités évités. Les ventes possibles sont présentées à part.",
    source: "Axion-IA.com — Méthodologie ROI IA 2026",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.9,
  },
  // ── Outils, méthodologies, frameworks d'audit ─────────────────────────────
  {
    id: "audit-041",
    text: "L'AFNOR Spec 2213 (mars 2024) propose un référentiel français pour l'audit d'IA frugale : critères d'évaluation environnementale, métriques de consommation énergétique et empreinte carbone des modèles.",
    source: "AFNOR — Spec 2213:2024 IA frugale",
    sourceUrl: "https://www.afnor.org",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.9,
  },
  {
    id: "audit-042",
    text: "Le LNE (Laboratoire national de métrologie) a publié en 2024 le premier référentiel français de certification IA : LNE Certif IA évalue 60 critères répartis sur conception, entraînement, déploiement et maintenance.",
    source: "LNE — Référentiel Certif IA 2024",
    sourceUrl: "https://www.lne.fr/fr/services/certification-intelligence-artificielle",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.93,
  },
  {
    id: "audit-043",
    text: "Le framework NIST AI RMF 1.0 (janvier 2023) structure l'audit IA en 4 fonctions : Govern (gouvernance), Map (cartographie risques), Measure (mesure) et Manage (mitigation) — standard de référence aux États-Unis.",
    source: "NIST — AI Risk Management Framework 1.0",
    sourceUrl: "https://www.nist.gov/itl/ai-risk-management-framework",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.94,
  },
  {
    id: "audit-044",
    text: "ISO/IEC 23894:2023 (premier standard international de management du risque IA) propose un cycle PDCA appliqué aux systèmes IA, complémentaire de ISO 42001 (système de management) et ISO 5338 (cycle de vie IA).",
    source: "ISO/IEC 23894:2023 — AI risk management",
    sourceUrl: "https://www.iso.org/standard/77304.html",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.95,
  },
  {
    id: "audit-045",
    text: "L'outil français Confiance.ai (programme DGE 2021-2024) fournit une méthodologie et des bibliothèques open-source pour l'audit IA industriel : certification, robustesse, explicabilité, qualification opérationnelle.",
    source: "DGE — Programme Confiance.ai",
    sourceUrl: "https://confiance.ai",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.88,
  },
  // ── Cas sectoriels (RH / finance / santé / industrie) ─────────────────────
  {
    id: "audit-046",
    text: "Les systèmes d'IA utilisés pour le recrutement et la gestion des salariés sont classés « à haut risque » par l'AI Act (annexe III, point 4), sous réserve des exceptions de l'art. 6. Les obligations portent surtout sur le fournisseur (gestion des risques, documentation, évaluation de conformité) et, pour l'entreprise qui l'utilise, sur la supervision humaine, la conservation des journaux et l'information des salariés (art. 26). Le texte ne prévoit pas d'« audit annuel » obligatoire. Dates d'application : à vérifier sur EUR-Lex.",
    source: "EUR-Lex — Règlement UE 2024/1689 annexe III",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32024R1689",
    verifiedAt: "2026-11-08",
    verticales: ["audits"],
    confidence: 0.8,
  },
  {
    id: "audit-047",
    text: "Pour le secteur financier, l'audit IA s'inscrit dans le cadre de la SREP de la BCE et du règlement DORA (2025) : tests de résilience opérationnelle, audit des modèles de scoring crédit et anti-fraude.",
    source: "BCE — SREP guidelines & DORA UE 2022/2554",
    sourceUrl: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32022R2554",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.92,
  },
  {
    id: "audit-048",
    text: "L'audit IA en santé est encadré par la HAS (référentiel certification 2024) et le marquage CE dispositif médical (MDR/IVDR) : évaluation clinique, performance diagnostique, surveillance post-marché.",
    source: "HAS — Référentiel certification dispositifs médicaux IA",
    sourceUrl: "https://www.has-sante.fr",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.91,
  },
  {
    id: "audit-049",
    text: "Dans l'industrie 4.0, l'audit IA des systèmes de maintenance prédictive et de contrôle qualité couvre la fiabilité des capteurs, la qualité des jeux de données capteurs, et la résilience aux perturbations physiques (ISO 23894).",
    source: "ISO/IEC 23894:2023 — AI risk management",
    sourceUrl: "https://www.iso.org/standard/77304.html",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.89,
  },
  {
    id: "audit-050",
    text: "La maturité en gouvernance de l'IA varie fortement d'un secteur à l'autre : un audit formel situe l'organisation avant d'étendre les usages.",
    source: "Deloitte — State of AI in the Enterprise 5e éd. 2024",
    sourceUrl:
      "https://www.deloitte.com/global/en/services/consulting/research/state-of-generative-ai-in-enterprise.html",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.83,
  },
  // ── Méthodologie Axion-IA & retours terrain ───────────────────────────────
  {
    id: "audit-051",
    text: "L'audit IA d'Axion-IA.com se fait avec vous, service par service. Il part du travail de vos équipes, et de vos comptes si vous le voulez. Chaque gain identifié est chiffré en euros, avec son calcul, et le plan d'action sur 90 jours dit par quoi commencer.",
    source: "Axion-IA.com — Méthodologie d'audit IA v2.5",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.95,
  },
  {
    id: "audit-052",
    text: "Après l'audit, Axion-IA.com vous remet un rapport écrit : vos gains chiffrés en heures et en euros, les tâches à automatiser classées par rentabilité, et votre plan d'action sur 90 jours.",
    source: "Axion-IA.com — Livrables audit type",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.92,
  },
  {
    id: "audit-053",
    text: "L'audit IA d'Axion-IA.com regarde ensemble le métier, la technique et les règles à respecter (RGPD, règlement européen sur l'IA). Nous partons de vos outils et de vos règles : ce qui peut être confié à l'IA, et ce qui ne doit pas l'être, est écrit noir sur blanc.",
    source: "Axion-IA.com — Offre audit 2026",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.93,
  },
  {
    id: "audit-054",
    // R7 (08/11/2026) : plus aucun montant au public hors Journée IA — sur devis.
    text: "L'audit IA d'Axion-IA.com regarde toute votre entreprise avec vous, service par service : ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus. Vous repartez avec une vue complète de votre entreprise et un plan d'action écrit, pas avec un discours sur l'IA. Il est sur devis, après un premier échange gratuit et sans engagement.",
    source: "Axion-IA.com — Offre audit 2026",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.92,
  },
  // ── Statistiques générales d'adoption et marchés ──────────────────────────
  {
    id: "audit-058",
    text: "Le Conseil d'État (étude IA & service public 2022) recommande l'audit systématique des systèmes IA déployés par les administrations publiques — pratique généralisée par la DINUM via la doctrine ALGORITHMES PUBLICS.",
    source: "Conseil d'État — Étude IA et action publique 2022",
    sourceUrl: "https://www.conseil-etat.fr",
    verifiedAt: "2026-05-22",
    verticales: ["audits"],
    confidence: 0.88,
  },
  {
    id: "audit-059",
    text: "Quand faire un audit IA ? Quand vous travaillez plus sans qu'il vous reste plus, quand tout passe encore par une seule personne, quand vous voulez vous mettre à l'IA sans savoir par où commencer, ou quand un outil d'IA déjà en service pose un problème de qualité ou de données.",
    source: "Axion-IA.com — Offre audit 2026",
    sourceUrl: "https://axion-ia.com/audits",
    verifiedAt: "2026-12-29",
    verticales: ["audits"],
    confidence: 0.87,
  },
];
