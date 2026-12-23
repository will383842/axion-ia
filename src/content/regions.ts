// Phase Frontend Final pSEO Villes/Régions — Sprint 14.9 (2026-05-08).
// 13 régions métropole France listées ici pour les pages SEO dédiées
// (`/implantations/[region]`). Données INSEE. Slugs FR canoniques.
//
// Couverture réelle Axion-IA.com (Will 2026-05-26, MAJ décision DROM) :
//   - 13 régions métropolitaines (Corse comprise) : pages dédiées ci-dessous
//   - 5 DROM (Guadeloupe, Martinique, Guyane, La Réunion, Mayotte) : couverts
//     mais pas de page dédiée V1 → accessibles via /contact
//   - Entreprises francophones à l'étranger (Belgique, Suisse, Luxembourg,
//     Monaco, Maghreb, Afrique francophone, Québec) : sur devis via /contact
//
// Architecture pSEO (cf. axionia/docs/adr/0006-pseo-villes.md) :
//   /implantations/[region]            → page région (top villes + maillage)
//   /implantations/[region]/[ville]    → page ville (template unique SSG)
//
// Anti-doorway HCU 2024 : pages régions = data différenciée (PIB, secteurs,
// villes principales, écosystème). Pages villes = data ville-spécifique
// (population, distances, FAQ géolocalisée, cas concrets proches Haversine).

export interface Region {
  /** FR-canonical slug (kebab-case ASCII, jamais accentué). */
  slug: string;
  nameFr: string;
  nameEn: string;
  /** Préfecture / chef-lieu. */
  prefecture: string;
  /** Code INSEE région (2 ou 3 chiffres). */
  inseeCode: string;
  /** Codes département inclus dans la région (numériques ou alphanum Corse 2A/2B). */
  departements: ReadonlyArray<string>;
  /** Population municipale INSEE de référence 2023 ; Mayotte : au 1er janvier 2026. */
  population: number;
  /** Coordonnées du chef-lieu (lat/lon WGS84). */
  geo: { lat: number; lon: number };
  /**
   * Type juridique. Seul `metropole` est utilisé V1 (DROM exclus 2026-05-08).
   * L'union conserve `drom` pour faciliter une éventuelle ré-extension future.
   */
  type: "metropole" | "drom";
  /** PIB régional (Md€, Eurostat 2023). Optionnel — métropoles surtout. */
  pibBillionsEur?: number;
  /** Phase de publication (1 = top 50 + métropoles, 2 = +200, 3 = exhaustif). */
  publicationPhase: 1 | 2 | 3;
  /** Si true, page existe physiquement mais `noindex` actif (gating SEO). */
  noindex: boolean;
  /** Pitch région 30-50 mots FR (sera affiché en hero région). */
  pitchFr: string;
  /** Pitch région 30-50 mots EN. */
  pitchEn: string;
  /** Meta title FR hand-crafted ~70-84 chars (Will 2026-05-26).
   *  Format : « {Region} · Audit, Formation, Coaching, SaaS »
   *  Anti-duplicate-content cross-régions. */
  metaTitleFr: string;
  /** Meta title EN miroir. Optionnel (EN locale désactivé 2026-05-16, voir AGENTS.md). */
  metaTitleEn?: string;
  /** Meta description FR hand-crafted ~140-160 chars (Will 2026-05-26).
   *  Mentionne positionnement architecte + 5 services + ville/région. */
  metaDescFr: string;
  /** Meta description EN miroir. Optionnel. */
  metaDescEn?: string;
  /** Paragraphe « Nous accompagnons toutes les tailles » FR — contexte économique
   *  local, exemples concrets de tissus B2B. ~250-400 chars.
   *  Affiché sous le H2 de la section audience régionalisée. */
  audienceLocalFr: string;
  /** Miroir EN. Optionnel. */
  audienceLocalEn?: string;
  /** Section logistique DROM hand-crafted (Will 2026-05-26) — affichée
   *  uniquement si region.type === "drom" pour épaissir les pages DROM
   *  (qui n'ont pas de villes INSEE >5000 hab listées). Décrit la
   *  logistique d'intervention, les délais typiques, les modalités
   *  spécifiques au DROM. ~400-600 chars hand-crafted, anti-duplicate. */
  dromLogisticsFr?: string;
  /** Cas concret local hand-crafted (Will 2026-05-26 perfection 2026) —
   *  H3 « Cas concret local » ajouté en 5e card de RegionAudienceSection.
   *  Différenciation anti-duplicate cross-régions, signal AEO local fort.
   *  Mention typique : secteur + objectif + gain mesurable. ~200-300 chars. */
  audienceCaseStudyFr?: {
    /** Titre court H4 — ex « Distillerie de rhum AOC » (~40 chars). */
    titleFr: string;
    /** Lead italique terracotta sous le H4 — ex « Traçabilité export automatisée » (~60 chars). */
    leadFr: string;
    /** Détail prose ~150-200 chars : contexte secteur + gain concret. */
    detailFr: string;
  };
}

// Phase 1 = chefs-lieux indexable immédiatement après dépôt sitemap.
// Phase 2/3 = restent `noindex: true` jusqu'à lever flag dans cette table
// (1 commit config + build 60s, cf. mémoire monitoring).
export const REGIONS: ReadonlyArray<Region> = [
  // === Métropole (13) ===
  {
    slug: "ile-de-france",
    nameFr: "Île-de-France",
    nameEn: "Île-de-France",
    prefecture: "Paris",
    inseeCode: "11",
    departements: ["75", "77", "78", "91", "92", "93", "94", "95"],
    population: 12463067,
    geo: { lat: 48.8566, lon: 2.3522 },
    type: "metropole",
    pibBillionsEur: 838,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "Première région économique européenne (838 Md€ PIB), berceau de l'écosystème IA français — Mistral, Hugging Face, Station F. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "Europe's leading economic region (€838 B GDP), home to the French AI ecosystem — Mistral, Hugging Face, Station F. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Île-de-France · Audit, Formation, Coaching, SaaS",
    metaTitleEn: "Île-de-France · Audit, Training, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Île-de-France, pour entreprises, associations et collectivités. Paris, La Défense.",
    metaDescEn:
      "AI audit in Île-de-France. 5 services for SMBs in the Paris region: AI audit, training, implementation, 1-to-1 executive coaching, AI web platforms/SaaS. Multi-site organisations also covered. Paris, La Défense.",
    audienceLocalFr:
      "L'Île-de-France concentre un tissu dense d’entreprises — artisans dans tous les arrondissements parisiens, commerçants de la petite couronne, PME tech à Boulogne-Billancourt et Saint-Denis, professions libérales du 16ᵉ et du 8ᵉ. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    audienceLocalEn:
      "Île-de-France concentrates a dense fabric of businesses — craftsmen in every Paris arrondissement, retailers in the inner suburbs, tech SMBs in Boulogne-Billancourt and Saint-Denis, professional services in the 16th and 8th. The AI Day takes place at your company’s premises, whatever your sector.",
  },
  {
    slug: "auvergne-rhone-alpes",
    nameFr: "Auvergne-Rhône-Alpes",
    nameEn: "Auvergne-Rhône-Alpes",
    prefecture: "Lyon",
    inseeCode: "84",
    departements: ["01", "03", "07", "15", "26", "38", "42", "43", "63", "69", "73", "74"],
    population: 8205557,
    geo: { lat: 45.764, lon: 4.8357 },
    type: "metropole",
    pibBillionsEur: 274,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "2e région française par le PIB (274 Md€), dense en industrie, tech et conseil — Lyon, Clermont-Ferrand, Annecy. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "France's 2nd region by GDP (€274 B), dense in industry, tech and consulting — Lyon, Clermont-Ferrand, Annecy. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Auvergne-Rhône-Alpes · Audit, Formation, Coaching, SaaS",
    metaTitleEn: "Auvergne-Rhône-Alpes · Audit, Training, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Auvergne-Rhône-Alpes, pour entreprises, associations et collectivités. Lyon, Annecy.",
    metaDescEn:
      "AI audit in Auvergne-Rhône-Alpes. 5 services for SMBs: AI audit, corporate training, implementation, 1-to-1 coaching, AI web platforms/SaaS. Deep-tech companies also covered. Lyon, Annecy, Clermont.",
    audienceLocalFr:
      "L'Auvergne-Rhône-Alpes compte un tissu dense d’entreprises, du Pays roannais aux vallées alpines. Restaurateurs et hôteliers à Annecy et Chamonix, artisans bouchers à Lyon Confluence, PME mécaniques de la Loire et de la plasturgie d'Oyonnax, cabinets de conseil sur Part-Dieu, e-commerces de Lyon et d’Annecy. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    audienceLocalEn:
      "Auvergne-Rhône-Alpes has a dense fabric of businesses, from the Roanne area to the Alpine valleys. Restaurateurs and hoteliers in Annecy and Chamonix, butchers in Lyon Confluence, mechanical SMBs in the Loire and Oyonnax plastics cluster, consulting firms on Part-Dieu, Lyon and Annecy e-commerces. The AI Day takes place at your company’s premises, whatever your sector.",
  },
  {
    slug: "provence-alpes-cote-d-azur",
    nameFr: "Provence-Alpes-Côte d'Azur",
    nameEn: "Provence-Alpes-Côte d'Azur",
    prefecture: "Marseille",
    inseeCode: "93",
    departements: ["04", "05", "06", "13", "83", "84"],
    population: 5218960,
    geo: { lat: 43.2965, lon: 5.3698 },
    type: "metropole",
    pibBillionsEur: 173,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 173 Md€, écosystème PME diversifié — tourisme, maritime, aérospatial, tech (Sophia-Antipolis). La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €173 B, diversified SME ecosystem — tourism, maritime, aerospace, tech (Sophia-Antipolis). The AI Day takes place at your company’s premises.",
    metaTitleFr: "PACA · Audit, Formation, Coaching, SaaS",
    metaTitleEn: "PACA · Audit, Training · Axion-IA.com",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Provence-Alpes-Côte d'Azur, pour entreprises, associations et collectivités. Marseille, Aix.",
    metaDescEn:
      "AI audit in Provence-Alpes-Côte d'Azur. 5 services for SMBs: AI audit, training, implementation, 1-to-1 coaching, AI web platforms/SaaS. Tech companies also covered. Marseille, Aix, Nice, Toulon, Cannes.",
    audienceLocalFr:
      "Provence-Alpes-Côte d'Azur abrite un tissu dense d’entreprises ancrées dans le territoire — hôteliers et restaurateurs azuréens, viticulteurs varois, négociants marseillais, cabinets d'avocats à Aix, agences immobilières cannoises, artisans du Var et des Alpes. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    audienceLocalEn:
      "Provence-Alpes-Côte d'Azur hosts a dense fabric of businesses rooted in the local area — Riviera hoteliers and restaurateurs, Var winemakers, Marseille traders, Aix law firms, Cannes real-estate agencies, Var and Alpine craftsmen. The AI Day takes place at your company’s premises, whatever your sector.",
  },
  {
    slug: "occitanie",
    nameFr: "Occitanie",
    nameEn: "Occitanie",
    prefecture: "Toulouse",
    inseeCode: "76",
    departements: ["09", "11", "12", "30", "31", "32", "34", "46", "48", "65", "66", "81", "82"],
    population: 6124653,
    geo: { lat: 43.6047, lon: 1.4442 },
    type: "metropole",
    pibBillionsEur: 178,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 178 Md€, capitale aéronautique européenne (Airbus, ATR), filière santé (Montpellier), agro-alimentaire dense. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €178 B, European aerospace capital (Airbus, ATR), health sector (Montpellier), dense agri-food. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Occitanie · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Occitanie, pour entreprises, associations et collectivités. Toulouse.",
    audienceLocalFr:
      "L'Occitanie compte un tissu dense d’entreprises — vignerons du Languedoc, restaurateurs et hôteliers de la Méditerranée, artisans toulousains, PME viticoles (Corbières, Minervois), cabinets médicaux à Montpellier, cabinets d'experts-comptables, agences de tourisme. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "nouvelle-aquitaine",
    nameFr: "Nouvelle-Aquitaine",
    nameEn: "Nouvelle-Aquitaine",
    prefecture: "Bordeaux",
    inseeCode: "75",
    departements: ["16", "17", "19", "23", "24", "33", "40", "47", "64", "79", "86", "87"],
    population: 6150451,
    geo: { lat: 44.8378, lon: -0.5792 },
    type: "metropole",
    pibBillionsEur: 178,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 178 Md€, plus grande région française par superficie. Vins (Bordeaux), aéronautique, agro-tourisme, énergie. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €178 B, France's largest region by area. Wines (Bordeaux), aerospace, agri-tourism, energy. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Nouvelle-Aquitaine · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Nouvelle-Aquitaine, pour entreprises, associations et collectivités. Bordeaux, Pau.",
    audienceLocalFr:
      "La Nouvelle-Aquitaine, plus grande région française, fédère un tissu dense d’entreprises. Domaines viticoles familiaux de Saint-Émilion à Médoc, restaurateurs et hôteliers du Bassin d'Arcachon, ostréiculteurs de Marennes, artisans bordelais, PME tech de Bordeaux Métropole, ETP du bois landais. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "hauts-de-france",
    nameFr: "Hauts-de-France",
    nameEn: "Hauts-de-France",
    prefecture: "Lille",
    inseeCode: "32",
    departements: ["02", "59", "60", "62", "80"],
    population: 5992194,
    geo: { lat: 50.6292, lon: 3.0573 },
    type: "metropole",
    pibBillionsEur: 167,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 167 Md€, hub logistique européen (port de Dunkerque, Eurotunnel), industrie automobile, distribution. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €167 B, European logistics hub (Dunkirk port, Eurotunnel), automotive industry, retail. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Hauts-de-France · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Hauts-de-France, pour entreprises, associations et collectivités. Lille.",
    audienceLocalFr:
      "Les Hauts-de-France comptent un tissu dense d’entreprises. Estaminets et brasseries lilloises, artisans textiles roubaisiens, PME logistiques de Dunkerque et Calais, négoces agro-alimentaires de la Somme, cabinets dentaires d'Amiens, agences de voyages, fleuristes, traiteurs. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "grand-est",
    nameFr: "Grand Est",
    nameEn: "Grand Est",
    prefecture: "Strasbourg",
    inseeCode: "44",
    departements: ["08", "10", "51", "52", "54", "55", "57", "67", "68", "88"],
    population: 5563378,
    geo: { lat: 48.5734, lon: 7.7521 },
    type: "metropole",
    pibBillionsEur: 165,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 165 Md€, frontière Allemagne–Suisse–Belgique–Luxembourg. Champagne, automobile (Peugeot, Smart), pharma. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €165 B, German–Swiss–Belgian–Luxembourg border. Champagne, automotive (Peugeot, Smart), pharma. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Grand Est · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Grand Est, pour entreprises, associations et collectivités. Strasbourg, Reims.",
    audienceLocalFr:
      "Le Grand Est rassemble un tissu dense d’entreprises entre la Champagne et les frontières germaniques. Viticulteurs et caves de champagne (Reims, Épernay), winstubs alsaciennes, artisans strasbourgeois, restaurateurs lorrains, PME industrielles de Mulhouse, négoces transfrontaliers, professions libérales messines. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "pays-de-la-loire",
    nameFr: "Pays de la Loire",
    nameEn: "Pays de la Loire",
    prefecture: "Nantes",
    inseeCode: "52",
    departements: ["44", "49", "53", "72", "85"],
    population: 3907156,
    geo: { lat: 47.2184, lon: -1.5536 },
    type: "metropole",
    pibBillionsEur: 122,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 122 Md€, industries familiales (Le Mans, Cholet, Vendée), naval (STX Saint-Nazaire), agro-alimentaire. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €122 B, family-run industry (Le Mans, Cholet, Vendée), naval (STX Saint-Nazaire), agri-food. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Pays de la Loire · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Pays de la Loire, pour entreprises, associations et collectivités. Nantes.",
    audienceLocalFr:
      "Les Pays de la Loire abritent un tissu artisanal dense d’entreprises. Boulangers angevins, restaurateurs nantais, hôteliers de l'île de Ré et de la côte vendéenne, artisans choletais, PME agro de la Sarthe, ostréiculteurs de la Vendée maritime, cabinets de notaires. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "bretagne",
    nameFr: "Bretagne",
    nameEn: "Brittany",
    prefecture: "Rennes",
    inseeCode: "53",
    departements: ["22", "29", "35", "56"],
    population: 3449370,
    geo: { lat: 48.1173, lon: -1.6778 },
    type: "metropole",
    pibBillionsEur: 102,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 102 Md€, agro-alimentaire (1ère région de France), tech (Rennes), maritime. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €102 B, agri-food (France's #1 region), tech (Rennes), maritime. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Bretagne · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Bretagne, pour entreprises, associations et collectivités. Rennes, Brest, Quimper.",
    audienceLocalFr:
      "La Bretagne compte un tissu dense d’entreprises ancrées dans le terroir. Crêperies et restaurateurs de la côte d'Émeraude, ostréiculteurs de Cancale, artisans cidriers, négoces de poissons et fruits de mer, PME maritimes brestoises, cabinets vétérinaires, hôteliers du Morbihan, agriculteurs et coopératives. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "normandie",
    nameFr: "Normandie",
    nameEn: "Normandy",
    prefecture: "Rouen",
    inseeCode: "28",
    departements: ["14", "27", "50", "61", "76"],
    population: 3345842,
    geo: { lat: 49.4432, lon: 1.0993 },
    type: "metropole",
    pibBillionsEur: 95,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 95 Md€, Le Havre (1er port français en valeur), pétrochimie, automobile, élevage. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €95 B, Le Havre (France's #1 port by value), petrochemical, automotive, livestock. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Normandie · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Normandie, pour entreprises, associations et collectivités. Rouen, Caen.",
    audienceLocalFr:
      "La Normandie fédère un tissu dense d’entreprises. Restaurateurs et hôteliers de la côte fleurie (Deauville, Honfleur), artisans rouennais, négoces du port du Havre, cabinets dentaires de Caen, éleveurs et producteurs cidricoles, fromagers (Camembert, Livarot, Pont-l'Évêque), agences immobilières. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "bourgogne-franche-comte",
    nameFr: "Bourgogne-Franche-Comté",
    nameEn: "Bourgogne-Franche-Comté",
    prefecture: "Dijon",
    inseeCode: "27",
    departements: ["21", "25", "39", "58", "70", "71", "89", "90"],
    population: 2802670,
    geo: { lat: 47.322, lon: 5.0415 },
    type: "metropole",
    pibBillionsEur: 81,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 81 Md€, vins (Bourgogne), automobile (PSA Sochaux, Alstom Belfort), microtechnique. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €81 B, wines (Burgundy), automotive (PSA Sochaux, Alstom Belfort), microtechnology. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Bourgogne-Franche-Comté · Audit, Formation, Coaching",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Bourgogne-Franche-Comté, pour entreprises, associations et collectivités. Dijon.",
    audienceLocalFr:
      "Bourgogne-Franche-Comté abrite un tissu dense d’entreprises. Domaines viticoles familiaux (Côte d'Or, Mâconnais), restaurateurs étoilés bourguignons, artisans dijonnais, PME de la microtechnique du Doubs, négoces de fromages (Comté, Époisses), cabinets de comptables, hôteliers de Beaune. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "centre-val-de-loire",
    nameFr: "Centre-Val de Loire",
    nameEn: "Centre-Val de Loire",
    prefecture: "Orléans",
    inseeCode: "24",
    departements: ["18", "28", "36", "37", "41", "45"],
    population: 2587031,
    geo: { lat: 47.9027, lon: 1.9094 },
    type: "metropole",
    pibBillionsEur: 76,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 76 Md€, cosmétique (vallée des parfums), pharma (Tours), logistique (Orléans, plateforme nord-Loire). La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €76 B, cosmetics (perfume valley), pharma (Tours), logistics (Orléans, north-Loire hub). The AI Day takes place at your company’s premises.",
    metaTitleFr: "Centre-Val de Loire · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Centre-Val de Loire, pour entreprises, associations et collectivités. Orléans.",
    audienceLocalFr:
      "Le Centre-Val de Loire compte un tissu dense d’entreprises. Viticulteurs du Val de Loire (Sancerre, Vouvray, Chinon), restaurateurs tourangeaux, hôteliers des châteaux, artisans orléanais, PME logistiques, négoces de produits du terroir, fromagers (Sainte-Maure), cabinets vétérinaires ruraux. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },
  {
    slug: "corse",
    nameFr: "Corse",
    nameEn: "Corsica",
    prefecture: "Ajaccio",
    inseeCode: "94",
    departements: ["2A", "2B"],
    population: 355486,
    geo: { lat: 41.9192, lon: 8.7386 },
    type: "metropole",
    pibBillionsEur: 10,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 10 Md€, tourisme, vins, agro-alimentaire (clémentines, charcuterie). La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "GDP €10 B, tourism, wines, agri-food (clementines, charcuterie). The AI Day takes place at your company’s premises.",
    metaTitleFr: "Corse · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Corse, pour entreprises, associations et collectivités. Ajaccio, Bastia, Porto-Vecchio, Calvi.",
    audienceLocalFr:
      "La Corse compte un tissu dense d’entreprises insulaires, artisanal et touristique. Hôteliers et restaurateurs d'Ajaccio, Bonifacio, Porto-Vecchio, Calvi, viticulteurs des AOC corses (Patrimonio, Ajaccio, Sartène), charcutiers de Niolu, agences immobilières, négociants en clémentines, artisans bastiais. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
  },

  // === 5 DROM (Will 2026-05-26 — pages SEO dédiées) ===
  // Décision Will MAJ : Axion-IA.com COUVRE Guadeloupe / Martinique / Guyane /
  // La Réunion / Mayotte avec pages SEO dédiées et contenu hand-crafted
  // niveau perfection (parité avec les 13 régions métropolitaines).
  // Entreprises francophones à l'étranger (Belgique, Suisse, Luxembourg,
  // Monaco, Maghreb, Afrique francophone, Québec) : sur devis via /contact
  // (pas de page SEO dédiée V1).
  {
    slug: "guadeloupe",
    nameFr: "Guadeloupe",
    nameEn: "Guadeloupe",
    prefecture: "Basse-Terre",
    inseeCode: "01",
    departements: ["971"],
    population: 384160,
    geo: { lat: 16.265, lon: -61.551 },
    type: "drom",
    pibBillionsEur: 9,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 9 Md€, archipel des Caraïbes — tourisme, banane d'export, rhum agricole AOC, services. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "PIB 9 Md€, archipel des Caraïbes — tourisme, banane d'export, rhum agricole AOC, services. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Guadeloupe · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Guadeloupe, pour entreprises, associations et collectivités. Basse-Terre, Pointe-à-Pitre.",
    audienceLocalFr:
      "La Guadeloupe abrite un tissu dense d’entreprises insulaires. Hôteliers et restaurateurs de Sainte-Anne et Saint-François, distillateurs de rhum agricole, exportateurs de banane et de melon, négociants en café et cacao, agences de tourisme caribéen, artisans pointois et basse-terriens, cabinets médicaux. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    dromLogisticsFr:
      "Intervenir en Guadeloupe se cadre autour de l'aéroport Pôle Caraïbes (Pointe-à-Pitre) ; la Basse-Terre s'atteint par la côte sous-le-vent ou la traversée centrale, et les Saintes, Marie-Galante et La Désirade par ferry. La Journée IA se tient dans vos locaux, à la date fixée avec vous.",
  },
  {
    slug: "martinique",
    nameFr: "Martinique",
    nameEn: "Martinique",
    prefecture: "Fort-de-France",
    inseeCode: "02",
    departements: ["972"],
    population: 360630,
    geo: { lat: 14.6415, lon: -61.0242 },
    type: "drom",
    pibBillionsEur: 9,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 9 Md€, Petites Antilles françaises — tourisme, banane, rhum agricole AOC, distribution. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "PIB 9 Md€, Petites Antilles françaises — tourisme, banane, rhum agricole AOC, distribution. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Martinique · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Martinique, pour entreprises, associations et collectivités. Fort-de-France, Lamentin, Schœlcher.",
    audienceLocalFr:
      "La Martinique compte un tissu dense d’entreprises ancrées dans le tissu créole. Hôteliers et restaurateurs des Trois-Îlets et de Sainte-Anne, distillateurs de rhum agricole AOC, exportateurs de banane et fruits tropicaux, négociants foyalais, cabinets médicaux, agences immobilières, artisans pêcheurs du François. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    dromLogisticsFr:
      "Intervenir en Martinique se cadre autour de l'aéroport Aimé-Césaire (Le Lamentin) et de l'agglomération foyalaise. Distance utile : Fort-de-France → Sainte-Marie 35 min, → Trois-Îlets 20 min de ferry. La Journée IA se tient dans vos locaux, à la date fixée avec vous.",
  },
  {
    slug: "guyane",
    nameFr: "Guyane",
    nameEn: "French Guiana",
    prefecture: "Cayenne",
    inseeCode: "03",
    departements: ["973"],
    population: 293996,
    geo: { lat: 4.9333, lon: -52.3333 },
    type: "drom",
    pibBillionsEur: 4,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 4 Md€, Amazonie française — aérospatial (Centre spatial guyanais, Arianespace), or, bois précieux, agriculture tropicale. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "PIB 4 Md€, Amazonie française — aérospatial (Centre spatial guyanais, Arianespace), or, bois précieux, agriculture tropicale. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Guyane · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching en Guyane, pour entreprises, associations et collectivités. Cayenne, Kourou, Saint-Laurent-du-Maroni.",
    audienceLocalFr:
      "La Guyane fédère un tissu dense d’entreprises amazoniennes. Restaurateurs et hôteliers de Cayenne et Rémire-Montjoly, sous-traitants aérospatiaux du Centre spatial guyanais à Kourou (logistique, ingénierie, maintenance), entreprises forestières et exploitants aurifères, négociants en bois précieux, artisans amérindiens, cabinets médicaux. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    dromLogisticsFr:
      "Intervenir en Guyane se cadre autour de l'aéroport Félix-Eboué (Cayenne) et de l'axe Cayenne → Kourou (60 km, 45 min). Saint-Laurent-du-Maroni est accessible par la RN1 (250 km). La Journée IA se tient dans vos locaux, à la date fixée avec vous.",
  },
  {
    slug: "la-reunion",
    nameFr: "La Réunion",
    nameEn: "Réunion",
    prefecture: "Saint-Denis",
    inseeCode: "04",
    departements: ["974"],
    population: 889679,
    geo: { lat: -21.1151, lon: 55.5364 },
    type: "drom",
    pibBillionsEur: 21,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 21 Md€, océan Indien — tourisme volcanique, canne à sucre, géranium, vanille Bourbon, tertiaire dynamique. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "PIB 21 Md€, océan Indien — tourisme volcanique, canne à sucre, géranium, vanille Bourbon, tertiaire dynamique. The AI Day takes place at your company’s premises.",
    metaTitleFr: "La Réunion · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching à La Réunion, pour entreprises, associations et collectivités. Saint-Denis, Saint-Paul, Saint-Pierre.",
    audienceLocalFr:
      "La Réunion compte un tissu dense d’entreprises insulaires. Hôteliers et restaurateurs des cirques (Cilaos, Salazie, Mafate) et de la côte ouest, planteurs et industriels de la canne à sucre, exportateurs de vanille Bourbon et de géranium rosat, PME tech de Saint-Denis et Sainte-Marie, agences de voyage volcanique (piton de la Fournaise), artisans dionysiens, cabinets médicaux. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    dromLogisticsFr:
      "Intervenir à La Réunion se cadre autour de l'aéroport Roland-Garros (Saint-Denis) ou Pierrefonds (Saint-Pierre). Axe Nord-Sud : Saint-Denis → Saint-Pierre 1h30 (route des Tamarins). La Journée IA se tient dans vos locaux, à la date fixée avec vous.",
  },
  {
    slug: "mayotte",
    nameFr: "Mayotte",
    nameEn: "Mayotte",
    prefecture: "Mamoudzou",
    inseeCode: "06",
    departements: ["976"],
    population: 323153,
    geo: { lat: -12.7864, lon: 45.275 },
    type: "drom",
    pibBillionsEur: 2.7,
    publicationPhase: 1,
    noindex: false,
    pitchFr:
      "PIB 2,7 Md€, océan Indien (101ᵉ département depuis 2011) — agriculture tropicale (vanille, ylang-ylang), pêche, jeune économie en structuration. La Journée IA s’y tient dans les locaux de votre entreprise.",
    pitchEn:
      "PIB 2,7 Md€, océan Indien (101ᵉ département depuis 2011) — agriculture tropicale (vanille, ylang-ylang), pêche, jeune économie en structuration. The AI Day takes place at your company’s premises.",
    metaTitleFr: "Mayotte · Audit, Formation, Coaching, SaaS",
    metaDescFr:
      "Audit IA, formation, implémentation, coaching à Mayotte, pour entreprises, associations et collectivités. Mamoudzou, Dzaoudzi, Koungou, Sada.",
    audienceLocalFr:
      "Mayotte fédère un tissu dense d’entreprises mahoraises au sein du plus jeune département français (101ᵉ depuis 2011). Producteurs de vanille Bourbon et d'ylang-ylang, pêcheurs artisanaux du lagon, commerçants mamoudziens et de Koungou, restaurateurs créoles et comoriens, cabinets médicaux du Centre hospitalier de Mayotte, négociants en produits tropicaux, artisans. La Journée IA se tient dans les locaux de votre entreprise, quel que soit votre secteur : l’audit part de vos tâches réelles.",
    dromLogisticsFr:
      "Intervenir à Mayotte se cadre autour de l'aéroport de Dzaoudzi-Pamandzi (Petite-Terre), accessible depuis Mamoudzou via la barge maritime (~30 min). La Journée IA se tient dans vos locaux, à la date fixée avec vous.",
  },
];

const SLUG_INDEX = new Map(REGIONS.map((r) => [r.slug, r] as const));

export function getRegion(slug: string): Region | undefined {
  return SLUG_INDEX.get(slug);
}

export function getAllRegionSlugs(): ReadonlyArray<string> {
  return REGIONS.map((r) => r.slug);
}

/** Régions visibles dans les sitemaps (phase active + noindex=false). */
export function getIndexableRegions(): ReadonlyArray<Region> {
  return REGIONS.filter((r) => !r.noindex);
}

/** Pour Header mega-menu / Footer 5e zone : top 6 régions par PIB. */
export function getTopRegionsByPib(n: number): ReadonlyArray<Region> {
  return [...REGIONS]
    .filter((r) => typeof r.pibBillionsEur === "number")
    .sort((a, b) => (b.pibBillionsEur ?? 0) - (a.pibBillionsEur ?? 0))
    .slice(0, n);
}
