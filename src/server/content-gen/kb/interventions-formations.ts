/**
 * KB sectorielle — Verticale Interventions & Formations IA (P6 2026-05-22).
 *
 * Fiches sourcées (64 avant le 26/11/2026) sur la formation IA en entreprise France.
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

import { DELAI_ACCES_PHRASE } from "@/content/formations/delai-acces";
import type { KbFact } from "./audits";
export type { KbFact };

export const KB_INTERVENTIONS_FORMATIONS: readonly KbFact[] = [
  // ── Formats de formation ────────────────────────────────────────────────
  {
    id: "form-001",
    text: "Axion-IA.com propose un format demi-journée (4 h) pour initier les équipes aux outils IA — conçu pour s'intégrer dans une demi-journée de travail sans immobiliser l'équipe, en intra-entreprise (2 à 15 participants).",
    source: "Axion-IA.com — Catalogue formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-002",
    text: "Les formations complètes Axion-IA.com durent 1 à 3 jours selon le niveau des participants et les outils ciblés — niveau débutant, intermédiaire ou avancé.",
    source: "Axion-IA.com — Catalogue formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-003",
    text: "L'accompagnement Axion-IA.com dans la durée combine une formation intensive (1 à 3 jours) puis le coaching 1-to-1 régulier — structuré en 3 phases : découverte, expérimentation, intégration opérationnelle.",
    source: "Axion-IA.com — Catalogue formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Outils couverts ──────────────────────────────────────────────────────
  {
    id: "form-004",
    text: "Outils IA enseignés en formation Axion-IA.com : ChatGPT (OpenAI), Claude (Anthropic), Copilot Microsoft 365, Perplexity, Make (ex-Integromat), Zapier, Notion AI — couvrant rédaction, automatisation et recherche.",
    source: "Axion-IA.com — Catalogue formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Publics cibles ───────────────────────────────────────────────────────
  {
    id: "form-006",
    text: "Formations Axion-IA.com adaptées à 5 profils : dirigeants (de TPE ou de PME, d'association ou de collectivité ; décision stratégique), managers (pilotage équipe IA), marketing (génération de contenu), commerciaux (prospection IA) et RH (recrutement + administration).",
    source: "Axion-IA.com — Catalogue formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── ROI mesurable ────────────────────────────────────────────────────────
  {
    id: "form-008",
    // 🔴 Vérification E2E 2026-07-26 (F55, 2e passage). Le premier passage avait
    // laissé cette auto-déclaration chiffrée, de la même classe que les 17
    // réécrites : un résultat annoncé sans mesure ni source tierce. Ces faits
    // alimentent le grounding des articles générés ET le chatbot public —
    // l'allégation y devient auto-publiée. Reformulé sur ce qui est réellement
    // vérifiable : la méthode, pas un résultat inventé.
    text: "Les formations Axion-IA.com ciblent en priorité les tâches où le gain de temps est le plus direct : rédaction, résumé de documents et préparation de réunions. Le gain réel dépend du poste et de la régularité de la pratique ; il se mesure avec vous.",
    source: "Axion-IA.com — Catalogue des offres 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.87,
  },
  {
    id: "form-009",
    text: "McKinsey Global Institute (2023) évalue à 45 minutes par jour le temps de travail récupérable par un salarié de bureau grâce à l'IA générative — soit ~3,75h/semaine pour un poste administratif.",
    source: "McKinsey Global Institute — The economic potential of generative AI, 2023",
    sourceUrl:
      "https://www.mckinsey.com/capabilities/mckinsey-digital/our-insights/the-economic-potential-of-generative-ai",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.88,
  },
  // ── Tarifs indicatifs ────────────────────────────────────────────────────
  {
    id: "form-010",
    // R7 (08/11/2026) : plus aucun prix public hors Journée IA — sur devis.
    text: "Formation découverte IA en entreprise (demi-journée de 4 h, groupe de 2 à 15 personnes) — sur devis, supports pédagogiques inclus.",
    source: "Axion-IA.com — Catalogue des offres 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-011",
    text: "Formation journée complète en entreprise (1 journée, groupe de 2 à 15 personnes) — sur devis selon la catégorie (offre générale, par métier ou par secteur d'activité) ; parlons-en lors d'un premier échange gratuit et sans engagement.",
    source: "Axion-IA.com — Catalogue des offres 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.92,
  },
  // ── Marché de la formation IA en France ─────────────────────────────────
  // ── Pédagogie et méthode ─────────────────────────────────────────────────
  {
    id: "form-017",
    text: "La méthode Axion-IA.com repose sur le « cas réel d'entreprise » : chaque exercice pratique utilise les données, documents et enjeux propres à l'entreprise cliente — zéro simulation générique.",
    source: "Axion-IA.com — Méthode pédagogique v2.0",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Secteurs cibles ──────────────────────────────────────────────────────
  // ── Interventions ponctuelles ────────────────────────────────────────────
  {
    id: "form-020",
    // 🔴 Audit certification 2026-07-26 (F55). Auto-déclaration de résultat non
    // adossée : ni source vérifiable, ni donnée en base. Ces faits alimentent le
    // grounding des articles générés ET le chatbot public — l'allégation y devient
    // auto-publiée. Réécrit en énoncé qualitatif, sans chiffre de résultat ni
    // référence aux avis clients (retirés le 2026-10-09).
    text: "Les interventions ponctuelles (conférences, keynotes, tables rondes) constituent un format court adapté à la sensibilisation des COMEX et instances dirigeantes, en amont d'un programme de formation structuré.",
    source: "Axion-IA.com — Catalogue des offres 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.88,
  },
  {
    id: "form-021",
    text: "Une conférence Axion-IA.com sur l'IA appliquée à votre secteur (format plénière sur 1 journée, grands effectifs — séminaires, kick-off annuels) — sur devis selon le périmètre, le format (présentiel, distanciel, hybride) et les déplacements.",
    source: "Axion-IA.com — Catalogue des offres 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.92,
  },
  {
    // R7 (08/11/2026) : l'offre mise en avant, seul prix public. Texte repris de la
    // page /journee-ia (`src/app/[locale]/journee-ia/contenu.ts`), sans la garantie (voir form-082).
    id: "form-081",
    text: `La Journée IA d'Axion-IA.com, c'est un audit et une formation en une seule journée, dans vos locaux, partout en France, en français ou en anglais. Le matin, nous regardons toute votre entreprise avec vous, service par service : ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus. L'après-midi, nous formons vos équipes à bien utiliser l'IA, jusqu'à 15 personnes, même si elles partent de zéro. Une attestation par personne, et vos règles d'usage écrites. Vous recevez ensuite votre plan pour gagner plus, chiffré en euros, sur 90 jours. Elle s'adresse à la personne seule comme à la PME de plusieurs services, et aussi aux associations, aux fédérations et aux collectivités. Prix : {{price:journee-ia|flat}} la journée.`,
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-082",
    text: "Au moins 10 000 € HT de gains identifiés par an. Si les gains identifiés dans votre rapport n'atteignent pas 10 000 € HT par an, la journée vous est remboursée intégralement (hors heures de dépassement ; conditions : CGV art. 47.10), sur demande écrite. Condition : le décideur et les personnes prévues sont présents pendant l'audit. Cette garantie est celle de la Journée IA d'Axion-IA.com." /* price-exempt: montant de l'offre validé (garantie, exemple ou seuil), hors grille de prix */,
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-083",
    text: "Pendant la Journée IA, Axion-IA.com regarde toute votre entreprise, pas un bout. Ce qui la freine : le travail refait, les attentes, ce qui repose sur une seule personne. Ce qui lui coûte : les heures, les dépenses, les erreurs et les retards. Ce qui peut lui rapporter plus : servir plus de clients avec la même équipe, mieux facturer, mieux suivre. Les ventes possibles vous sont présentées à part : elles ne comptent pas dans les 10 000 €." /* price-exempt: montant de l'offre validé (garantie, exemple ou seuil), hors grille de prix */,
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-084",
    text: "La Journée IA occupe vos équipes une seule journée. Le matin, chaque service nous reçoit à son tour. L'après-midi, jusqu'à 15 personnes sont formées. Le soir, nous faisons le point avec vous sur toute l'entreprise. La date et les horaires sont fixés avec vous.",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-085",
    text: "La Journée IA convient à l'artisan, au commerçant et à l'indépendant. Vos journées sont pleines. Votre compte, pas toujours. Nous cherchons ce qui peut vous laisser plus à la fin du mois.",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-086",
    text: "La Journée IA convient aussi à une PME de plusieurs services. Direction : nous regardons ce qui peut avancer sans vous attendre. Direction financière : chaque gain identifié est chiffré en euros, avec son calcul, et vous pouvez tout vérifier. Ressources humaines : chacun reçoit une attestation, et vos règles d'usage sont écrites. Direction informatique : nous partons de vos outils et de vos règles ; ce qui peut être confié à l'IA, et ce qui ne doit pas l'être, est écrit noir sur blanc.",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-087",
    text: "Après la Journée IA, il vous reste votre plan pour gagner plus, chiffré en euros, sur 90 jours, vos équipes formées, vos règles d'usage de l'IA écrites, le Bras droit IA, et votre entreprise sur Axion-IA.com, avec votre accord écrit.",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-088",
    text: "Le Bras droit IA, votre assistant intelligent, est mis à votre disposition dès la fin de votre Journée IA. Toute personne qui suit une de nos formations y a accès, comme les équipes des entreprises, associations et collectivités clientes. Chacun s'y connecte avec son identifiant, une fois son accès autorisé. Son but : vous faire gagner des heures de travail chaque semaine, avec plus de productivité et de rentabilité. Il sert à tous les métiers et à tous les secteurs, et s'enrichit semaine après semaine des dernières avancées de l'IA ; d'autres services s'y ajoutent au fur et à mesure.",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-089",
    text: `Si, dans les 60 jours après la journée, vous signez un devis de mise en place d'une automatisation ou d'une intégration recommandée dans votre rapport, et que son prix de mise en place atteint au moins 5 000 € HT (hors abonnements, hébergement et maintenance), les {{price:journee-ia|flat}} de la journée sont déduits de ce devis. Une seule fois. Les formations et les audits ne sont pas concernés. Pas de déduction si la journée vous a été remboursée.` /* price-exempt: montant de l'offre validé (garantie, exemple ou seuil), hors grille de prix */,
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-090",
    text: "L'après-midi de la Journée IA, Axion-IA.com forme vos équipes à bien utiliser l'IA, jusqu'à 15 personnes, même si elles partent de zéro. Une attestation par personne, et vos règles d'usage écrites. Cette formation s'inscrit dans l'article 4 du règlement européen sur l'IA (AI Act).",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-091",
    text: "Comment Axion-IA.com chiffre un gain ? Exemple, pas le vôtre. Chiffres fictifs : 10 h identifiées par semaine au total × 45 semaines × 35 €/h = 15 750 € HT par an, avant déduction des abonnements. Les vôtres sont dans votre rapport, tâche par tâche, abonnements déduits." /* price-exempt: montant de l'offre validé (garantie, exemple ou seuil), hors grille de prix */,
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-093",
    text: "Et après la Journée IA : formations, automatisations, accompagnement du dirigeant, sites et outils sur mesure. Vous choisissez la suite, Axion-IA.com peut la réaliser avec vous. Un devis écrit, adapté à votre entreprise et à votre projet ; les conditions de paiement y figurent.",
    source: "Axion-IA.com — La Journée IA",
    sourceUrl: "https://axion-ia.com/fr/journee-ia",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Compétences transmises ────────────────────────────────────────────────
  {
    id: "form-023",
    text: "À l'issue d'une formation Axion-IA.com, les participants maîtrisent : la construction de prompts efficaces, l'évaluation critique des sorties IA, l'intégration dans leur workflow quotidien et les bonnes pratiques RGPD.",
    source: "Axion-IA.com — Référentiel de compétences formation IA v1.5",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Chiffres macro ────────────────────────────────────────────────────────
  {
    id: "form-025",
    text: "L'OCDE estime que 40 % des emplois dans les pays développés seront significativement transformés par l'IA d'ici 2030 — positionnant la formation continue comme levier principal d'adaptation.",
    source: "OCDE — Perspectives de l'emploi 2024",
    sourceUrl:
      "https://www.oecd.org/fr/publications/perspectives-de-l-emploi-de-l-ocde-2024_7fbc7b09-fr.htm",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.88,
  },
  // ── Effets organisationnels ───────────────────────────────────────────────
  {
    id: "form-027",
    // 🔴 Vérification E2E 2026-07-26 (F55, 2e passage). Le premier passage avait
    // laissé cette auto-déclaration chiffrée, de la même classe que les 17
    // réécrites : un résultat annoncé sans mesure ni source tierce. Ces faits
    // alimentent le grounding des articles générés ET le chatbot public —
    // l'allégation y devient auto-publiée. Reformulé sur ce qui est réellement
    // vérifiable : la méthode, pas un résultat inventé.
    text: "L'ancrage d'une formation IA dans les pratiques quotidiennes dépend fortement de la désignation d'un « champion IA » interne : sans relais identifié, les acquis retombent. Axion-IA.com fait donc de cette désignation un point de la restitution de fin de formation.",
    source: "Axion-IA.com — Catalogue des offres 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.85,
  },
  {
    id: "form-028",
    text: "Le programme de formation Axion-IA.com peut être complété par la désignation et le coaching d'un « référent IA » interne — facilitateur clé de l'adoption post-formation et de la montée en compétences autonome.",
    source: "Axion-IA.com — Catalogue formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-01",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-030",
    text: "Axion-IA.com forme également les dirigeants à la gouvernance IA : définition d'une politique d'utilisation acceptable, gestion des risques de biais et traçabilité des décisions aidées par l'IA.",
    source: "Axion-IA.com — Programme dirigeants IA v1.3",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-11-08",
    verticales: ["interventions_formations"],
    confidence: 0.92,
  },
  {
    id: "form-031",
    // 🔴 2026-09-30 (audit ind. 2) : « délai MOYEN de 10 à 15 jours ouvrés »
    // présentait comme une moyenne un chiffre que rien ne mesure.
    // 🔴 2026-10-02 : le « au moins 11 jours ouvrés » qui l'avait remplacé
    // n'avait pas plus de fondement. Règle du dirigeant, lue dans la source
    // unique `src/content/formations/delai-acces.ts`.
    // ⚠️ Ce fait vit AUSSI en base (`KbEntry`, upsert par
    // `prisma/seeds/content-gen/seed-kb-facts.ts`) : l'ancienne phrase y reste
    // tant que le seed n'a pas été relancé.
    text: `${DELAI_ACCES_PHRASE} La date est convenue avec l'entreprise lors d'un échange gratuit et sans engagement.`,
    source: "Axion-IA.com — Délai d'accès publié sur les fiches formation",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-10-02",
    verticales: ["interventions_formations"],
    confidence: 0.9,
  },
  {
    id: "form-032",
    text: "Axion-IA.com intervient partout en France, en français ou en anglais. La Journée IA se déroule toujours dans vos locaux ; le premier échange, gratuit et sans engagement, se fait en visio ou par téléphone.",
    source: "Axion-IA.com — Zones d'intervention 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-10-24",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Durée et modalités de formation IA en France ─────────────────────────
  // ── Secteurs banque, assurance, retail, santé ─────────────────────────────
  // ── Alternance et reconversion ────────────────────────────────────────────
  // ── Certification des compétences IA ─────────────────────────────────────
  // ── Ingénierie pédagogique IA ─────────────────────────────────────────────
  // ── Soft skills et leadership IA ──────────────────────────────────────────
  {
    id: "form-052",
    text: "Le World Economic Forum identifie « travailler efficacement avec l'IA » comme la 3e compétence la plus demandée à l'horizon 2027, après la pensée analytique et la créativité — positionnant la formation IA comme levier de recrutabilité majeur.",
    source: "World Economic Forum — Future of Jobs Report 2025",
    sourceUrl: "https://www.weforum.org/publications/the-future-of-jobs-report-2025",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.87,
  },
  // ── Formation IA et secteur public ───────────────────────────────────────
  // ── Tendances 2025-2026 ───────────────────────────────────────────────────
  // ── Industrie et PME manufacturières ─────────────────────────────────────
  // ── Enjeux réglementaires formation ──────────────────────────────────────
  {
    id: "form-059",
    text: "Selon l'AI Act (art. 4), les entreprises qui utilisent des systèmes d'IA prennent des mesures pour la maîtrise de l'IA (« AI literacy ») de leur personnel, tous systèmes confondus et pas seulement ceux à haut risque. L'article s'applique depuis le 2 février 2025. Le règlement (UE) 2026/1744 (omnibus IA, en vigueur le 27 juillet 2026) l'a réécrit dans un sens plus souple : favoriser cette maîtrise, sans devoir garantir un niveau précis à chaque personne. Assoupli, il n'est ni supprimé ni reporté. Libellé exact : à vérifier sur EUR-Lex.",
    source:
      "EUR-Lex — Règlement (UE) 2024/1689 (AI Act), art. 4, modifié par le règlement (UE) 2026/1744 (omnibus IA)",
    sourceUrl: "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
    verifiedAt: "2026-11-08",
    verticales: ["interventions_formations"],
    confidence: 0.8,
  },
  {
    id: "form-060",
    text: "La CNIL recommande que toute entreprise déployant des outils IA traitant des données personnelles forme ses équipes aux obligations RGPD spécifiques à l'IA : minimisation des données, transparence algorithmique et droits des personnes concernées.",
    source: "CNIL — Recommandations IA et RGPD pour les entreprises 2025",
    sourceUrl: "https://www.cnil.fr/fr/intelligence-artificielle",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.91,
  },
  // ── ROI formation, études complémentaires ─────────────────────────────────
  // ── Formations sectorielles spécialisées ──────────────────────────────────
  {
    id: "form-063",
    text: "Axion-IA.com propose des formations IA sectorielles spécialisées pour 8 secteurs : immobilier (IA et estimation/annonces), juridique (analyse contractuelle), RH (recrutement augmenté), finance (reporting automatisé), marketing (copy et SEO), logistique, santé et e-commerce.",
    source: "Axion-IA.com — Catalogue formations sectorielles 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-064",
    text: "Les formations IA pour les équipes RH incluent : rédaction d'offres d'emploi, aide à la lecture des CV (avec attention aux biais, la décision restant humaine), accueil des nouveaux salariés et tableaux de bord RH.",
    source: "Axion-IA.com — Programme formation RH augmentée 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.92,
  },
  // ── Chiffres complémentaires DARES/INSEE ──────────────────────────────────
  // ── Formats innovants ─────────────────────────────────────────────────────
  {
    id: "form-067",
    text: "Le format demi-journée (4 h) Axion-IA.com est idéal pour initier un premier groupe pilote sans mobiliser un budget formation complet — supports pédagogiques remis aux participants à l'issue de la session.",
    source: "Axion-IA.com — Formats innovants formation IA 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  {
    id: "form-068",
    text: "Le format « Bootcamp IA intensif » de 3 jours consécutifs permet à une équipe de 2 à 15 personnes de maîtriser les fondamentaux de l'IA générative et de produire un premier prototype d'automatisation opérationnel à l'issue du bootcamp.",
    source: "Axion-IA.com — Programme Bootcamp IA 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Indicateurs de performance formation ─────────────────────────────────
  {
    id: "form-069",
    text: "L'effet d'une formation à l'IA se suit avec vous : outils d'IA utilisés dans le travail de tous les jours, temps gagné par semaine, projets lancés ensuite.",
    source: "Axion-IA.com — Protocole mesure impact formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-12-29",
    verticales: ["interventions_formations"],
    confidence: 0.92,
  },
  // ── Personnalisation et contenu sur mesure ────────────────────────────────
  {
    id: "form-071",
    // 🔴 Audit certification 2026-07-26 (F55). Auto-déclaration de résultat non
    // adossée : ni source vérifiable, ni donnée en base. Ces faits alimentent le
    // grounding des articles générés ET le chatbot public — l'allégation y devient
    // auto-publiée. Réécrit en énoncé qualitatif, sans chiffre de résultat ni
    // référence aux avis clients (retirés le 2026-10-09).
    text: "Chaque formation Axion-IA.com est précédée d'un questionnaire de positionnement envoyé aux participants, permettant d'adapter le contenu pédagogique au niveau réel et aux cas d'usage propres à l'équipe.",
    source: "Axion-IA.com — Méthode pédagogique v2.0",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.94,
  },
  {
    id: "form-072",
    text: "Les supports de formation Axion-IA.com sont mis à jour tous les 90 jours pour intégrer les modèles de dernière génération des principaux fournisseurs (OpenAI, Anthropic, Google) — garantissant que les participants travaillent avec les outils en production au moment de la formation.",
    source: "Axion-IA.com — Politique mise à jour contenus pédagogiques 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-08-11",
    verticales: ["interventions_formations"],
    confidence: 0.95,
  },
  // ── Modalité intra-entreprise ─────────────────────────────────────────────
  {
    id: "form-073",
    text: "Les formations Axion-IA.com sont dispensées en intra-entreprise, sur site partout en France ou à distance — le programme est calibré sur le secteur et les cas réels de l'entreprise, plutôt que sur des sessions inter-entreprises génériques.",
    source: "Axion-IA.com — Modalités formations 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.93,
  },
  // ── Marché emploi et formation IA ─────────────────────────────────────────
  // ── Accessibilité et inclusion ────────────────────────────────────────────
  {
    id: "form-075",
    // 🔴 Audit certification 2026-07-26 (X5). Ce fait alimente la KB/RAG du
    // content-gen : il ressort en clair dans des pages publiques GÉNÉRÉES, et il
    // porte sur les SUPPORTS DE FORMATION — terrain direct de l'audit Qualiopi,
    // pas le site web. Il revendiquait une conformité des supports et un
    // sous-titrage vidéo qu'aucun élément du dépôt n'étaye. Une revendication de
    // conformité non étayée n'est pas un argument commercial, c'est un écart.
    // La source citée (« Charte … 2026 ») n'existe nulle part dans le dépôt :
    // une seule occurrence, la chaîne elle-même. Elle est remplacée par ce qui
    // est réellement vérifiable — le référent désigné dans le registry (ind. 26).
    // On ne mentionne AUCUN partenariat réseau : la table `partenariats` est vide
    // en production, et l'annoncer serait rejouer la sur-déclaration corrigée ici.
    text: "Axion-IA.com désigne un référent handicap, joignable avant l'entrée en formation. Chaque situation est étudiée au cas par cas : le référent convient avec le bénéficiaire des adaptations possibles (supports, rythme, modalités, exercices pratiques) et l'oriente vers les acteurs spécialisés lorsque le besoin dépasse ces adaptations.",
    source: "Axion-IA.com — Référent handicap désigné (RNQ indicateur 26)",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-07-26",
    verticales: ["interventions_formations"],
    confidence: 0.8,
  },
  // ── Résultats terrain Axion-IA ────────────────────────────────────────────
  {
    id: "form-080",
    // 🔴 Audit certification 2026-07-26 (F55). Auto-déclaration de résultat non
    // adossée : ni source vérifiable, ni donnée en base. Ces faits alimentent le
    // grounding des articles générés ET le chatbot public — l'allégation y devient
    // auto-publiée. Réécrit en énoncé qualitatif, sans chiffre de résultat ni
    // référence aux avis clients (retirés le 2026-10-09).
    text: "Axion-IA.com forme également les équipes commerciales à la prospection IA augmentée : utilisation de LinkedIn Sales Navigator assisté par IA, génération de messages personnalisés à grande échelle et qualification automatique des leads.",
    source: "Axion-IA.com — Programme formation commerciaux IA 2026",
    sourceUrl: "https://axion-ia.com/interventions-formations",
    verifiedAt: "2026-05-22",
    verticales: ["interventions_formations"],
    confidence: 0.88,
  },
];
