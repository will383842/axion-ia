/**
 * SSOT — Secteurs CLIENT (industrie du client : santé / BTP / juridique…).
 *
 * ⚠️ NE PAS confondre avec les 5 ACTIVITÉS Axion-IA (`ServiceSector` /
 * `Verticale` : audits / interventions_formations / implementations / un_a_un /
 * sites_web_augmentes — cf. `src/content/knowledge/services.ts`).
 *
 * Ce module est la source de vérité unique pour l'axe « secteur client » des
 * campagnes content-gen multi-axes. Les slugs sont alignés 1:1 sur l'enum
 * `Secteur` de la pain-matrix (`src/server/content-gen/kb/sector-pain-matrix.ts`)
 * car ce sont les SEULS secteurs qui produisent du contenu différencié : pour un
 * secteur sans entrée pain-matrix sur la verticale visée, l'augmentation de
 * prompt est un no-op (cf. `getSectorPainContext` → undefined).
 *
 * Fichier PUR (pas de "use server", pas d'I/O) → importable client ET serveur.
 * Un test (`sectors.spec.ts`) garantit l'absence de dérive avec la pain-matrix,
 * `BlogSector` et `KB_SECTOR_TAGS`.
 */

/** Slug canonique d'un secteur client (= enum `Secteur` pain-matrix). */
export type ClientSectorSlug =
  | "comptabilite_finance"
  | "btp_immobilier"
  | "restauration_hotellerie"
  | "sante_medecine"
  | "juridique"
  | "commerce_retail"
  | "industrie_logistique"
  | "artisanat_services"
  | "rh_recrutement"
  | "collectivites_public";

export interface ClientSector {
  /** Slug canonique (= pain-matrix `Secteur`). */
  readonly slug: ClientSectorSlug;
  /** Libellé court pour les cartes/sliders du wizard. */
  readonly labelFr: string;
  /** Libellé long (mentions du secteur dans la prose). */
  readonly fullFr: string;
  /** Emoji d'agrément pour l'UI admin. */
  readonly emoji: string;
  /** Correspondance vers `BlogSector` (`src/content/blog/types.ts`). */
  readonly blogSector: string;
  /** Tags KB correspondants (`src/content/knowledge/sector-tags.ts`). */
  readonly kbSectorTags: readonly string[];
  /** SEO (V5b, FR) — optionnels : la page retombe sur son gabarit sans eux. */
  readonly titreMeta?: string;
  readonly descriptionMeta?: string;
  readonly h1?: string;
  readonly reponseDirecte?: string;
}

/**
 * Les 10 secteurs canoniques, dans l'ordre d'affichage du wizard.
 * Ordre = du plus transversal/volumineux au plus spécialisé.
 */
export const CLIENT_SECTORS: readonly ClientSector[] = [
  {
    slug: "comptabilite_finance",
    labelFr: "Comptabilité & finance",
    fullFr: "cabinets comptables, experts-comptables et directions financières",
    emoji: "📊",
    blogSector: "comptabilite",
    kbSectorTags: ["conseil-affaires", "banque-finance"],
    titreMeta: "IA pour experts-comptables : moins de saisie · Axion-IA",
    descriptionMeta:
      "Vos collaborateurs valident au lieu de ressaisir. Pièces, rapprochements, relances : l’IA prépare, vous contrôlez. Pour experts-comptables et DAF.",
    h1: "L’IA pour les experts-comptables : moins de saisie, plus de conseil",
    reponseDirecte:
      "Chez un expert-comptable, beaucoup de temps part à ressaisir des données entre Excel, le logiciel comptable et les mails des clients. L’IA prend en charge l’extraction des pièces, le rapprochement bancaire et les relances : vos collaborateurs valident au lieu de saisir, et passent plus de temps à conseiller.",
  },
  {
    slug: "btp_immobilier",
    labelFr: "BTP & immobilier",
    fullFr: "entreprises du bâtiment, travaux publics et acteurs de l'immobilier",
    emoji: "🏗️",
    blogSector: "immobilier",
    kbSectorTags: ["construction-btp", "immobilier-pro"],
    titreMeta: "IA pour le BTP : des devis qui partent plus vite · Axion-IA",
    descriptionMeta:
      "Vous décrivez le chantier, l’IA prépare la structure du devis, vous relisez et vous envoyez. Devis, avenants, comptes rendus : moins de paperasse le soir.",
    h1: "L’IA pour le BTP et l’immobilier : des devis qui partent plus vite",
    reponseDirecte:
      "Dans le bâtiment et l’immobilier, les devis, les avenants et les informations de chantier changent sans cesse. L’IA prépare la structure du devis à partir de votre description du chantier ; vous la relisez, l’ajustez et l’envoyez. Moins de temps sur les documents, plus de temps sur le terrain avec vos équipes.",
  },
  {
    slug: "restauration_hotellerie",
    labelFr: "Restauration & hôtellerie",
    fullFr: "restaurants, hôtels et acteurs du tourisme",
    emoji: "🍽️",
    blogSector: "tourisme",
    kbSectorTags: ["tourisme-affaires"],
    titreMeta: "IA pour hôtels et restaurants : plannings, avis · Axion-IA",
    descriptionMeta:
      "Les plannings du dimanche soir et les avis Google en attente prennent du temps. L’IA prépare, vous validez d’un clic. Pour hôtels et restaurants.",
    h1: "L’IA pour les hôtels et restaurants : plannings et avis sans le dimanche soir",
    reponseDirecte:
      "Dans un restaurant ou un hôtel, le planning de la semaine et les réponses aux avis en ligne se préparent souvent le soir, à la fin du service. L’IA aide à préparer le planning et rédige une réponse à chaque avis ; vous relisez et validez d’un clic. Vous gardez la main sur ce qui part.",
  },
  {
    slug: "sante_medecine",
    labelFr: "Santé & médecine",
    fullFr: "professionnels de santé, cliniques et acteurs du médical",
    emoji: "🩺",
    blogSector: "sante",
    kbSectorTags: ["sante-biotech", "dispositifs-medicaux"],
    titreMeta: "IA pour la santé : moins d’administratif · Axion-IA",
    descriptionMeta:
      "Comptes rendus, courriers aux confrères : l’IA rédige et met en forme, le praticien relit et valide. Moins d’administratif, plus de temps pour les patients.",
    h1: "L’IA pour les professionnels de santé : moins d’administratif",
    reponseDirecte:
      "Les praticiens passent presque autant de temps sur l’administratif que sur leurs patients. L’IA transcrit un compte rendu dicté et le met au bon format ; le praticien le relit, le corrige et le valide. Vous gardez la main sur chaque document, du premier mot à l’envoi.",
  },
  {
    slug: "juridique",
    labelFr: "Juridique",
    fullFr: "cabinets d'avocats, notaires et directions juridiques",
    emoji: "⚖️",
    blogSector: "juridique",
    kbSectorTags: ["juridique"],
    titreMeta: "IA pour avocats et notaires : moins de répétition · Axion-IA",
    descriptionMeta:
      "Retrouver le bon modèle d’acte, le pré-remplir, chercher de la jurisprudence : l’IA prépare, vous révisez. Plus de temps pour conseiller vos clients.",
    h1: "L’IA pour les avocats, notaires et juristes : moins de répétition",
    reponseDirecte:
      "Dans un office ou une direction juridique, les actes types sont dispersés et les recherches de jurisprudence prennent des heures. L’IA retrouve le modèle valide, le pré-remplit avec les données du dossier et l’affiche pour révision ; vous restez l’auteur de l’acte et vous gardez le temps de conseiller vos clients.",
  },
  {
    slug: "commerce_retail",
    labelFr: "Commerce & retail",
    fullFr: "commerces, enseignes de distribution et e-commerçants",
    emoji: "🛍️",
    blogSector: "retail",
    kbSectorTags: ["retail-e-commerce", "distribution-grande-conso"],
    titreMeta: "IA pour le commerce : réassort et fiches produit · Axion-IA",
    descriptionMeta:
      "Vous pilotez le réassort à l’instinct ? L’IA lit vos ventes et propose les quantités à recommander ; vous validez. Pour commerçants et e-commerçants.",
    h1: "L’IA pour les commerçants : un réassort et des fiches produit mieux tenus",
    reponseDirecte:
      "En magasin comme en ligne, on tombe en rupture sur les best-sellers et on garde du stock sur ce qui ne tourne pas. L’IA lit vos ventes, votre saisonnalité et vos délais fournisseurs, puis propose les quantités à recommander ; votre responsable achats valide ou ajuste en quelques clics.",
  },
  {
    slug: "industrie_logistique",
    labelFr: "Industrie & logistique",
    fullFr: "industriels, sites de production et acteurs de la supply chain",
    emoji: "🏭",
    blogSector: "industrie",
    kbSectorTags: ["industrie-manufacturiere", "logistique-supply-chain"],
    titreMeta: "IA pour l’industrie : moins de ressaisie · Axion-IA",
    descriptionMeta:
      "Bons de commande en tous formats, historiques de pannes introuvables : l’IA extrait et retrouve, vos équipes contrôlent. Pour industriels et logisticiens.",
    h1: "L’IA pour l’industrie et la logistique : moins de ressaisie, des pannes retrouvées vite",
    reponseDirecte:
      "Dans l’industrie, les bons de commande arrivent dans tous les formats et l’équipe les ressaisit à la main, pendant que la maintenance cherche l’historique des pannes. L’IA extrait les données et les injecte dans votre ERP, ou retrouve les pannes similaires déjà traitées ; vos équipes valident les anomalies.",
  },
  {
    slug: "artisanat_services",
    labelFr: "Artisanat & services",
    fullFr: "artisans, TPE de services et professions indépendantes",
    emoji: "🔧",
    blogSector: "conseil",
    kbSectorTags: ["conseil-affaires"],
    titreMeta: "IA pour artisans : des devis qui partent vite · Axion-IA",
    descriptionMeta:
      "Vos devis partent vite, vos factures se relancent sans que vous y pensiez. L’IA prend l’administratif ; vous restez sur vos chantiers et avec vos clients.",
    h1: "L’IA pour les artisans et TPE de services : des devis qui partent vite",
    reponseDirecte:
      "Un artisan perd des contrats quand ses devis arrivent trop tard, et de la trésorerie quand ses relances partent au hasard. L’IA aide à préparer le devis et suit chaque facture envoyée, avec une relance courtoise puis ferme ; elle vous prévient seulement quand un client ne répond plus. Moins d’administratif le soir.",
  },
  {
    slug: "rh_recrutement",
    labelFr: "RH & recrutement",
    fullFr: "cabinets de recrutement, directions RH et acteurs de l'emploi",
    emoji: "👥",
    blogSector: "conseil",
    kbSectorTags: ["conseil-affaires"],
    titreMeta: "IA pour le recrutement : moins d’administratif · Axion-IA",
    descriptionMeta:
      "Annonces, pré-tri des candidatures, refus, questions d’entretien : l’IA prépare, vous décidez. Les recruteurs passent plus de temps à recruter.",
    h1: "L’IA pour le recrutement et les RH : moins d’administratif, plus de recrutement",
    reponseDirecte:
      "Dans un service RH ou une société de recrutement, une grande part du temps part sur des tâches administratives : annonces, tri des candidatures, courriers de refus, questions d’entretien. L’IA prépare chacune de ces tâches ; le recruteur relit et décide. Les équipes retrouvent du temps pour les candidats et les salariés.",
  },
  {
    slug: "collectivites_public",
    labelFr: "Collectivités & secteur public",
    fullFr: "collectivités territoriales, administrations et acteurs publics",
    emoji: "🏛️",
    blogSector: "autre",
    kbSectorTags: ["administration-publique", "enseignement-recherche"],
    titreMeta: "IA pour les collectivités : moins de saisie · Axion-IA",
    descriptionMeta:
      "État civil, urbanisme, questions des administrés : l’IA contrôle les pièces et pré-remplit les dossiers, l’agent décide. Sans dégrader le service rendu.",
    h1: "L’IA pour les collectivités : des dossiers instruits avec moins de saisie",
    reponseDirecte:
      "Dans une collectivité, les agents recopient les mêmes informations d’un formulaire à l’autre et répondent aux mêmes questions des administrés. L’IA extrait les données du dossier déposé, contrôle les pièces obligatoires, signale les manques et pré-remplit les champs métier. L’agent vérifie et décide ; le service rendu n’est pas dégradé.",
  },
] as const;

/** Tous les slugs de secteur client (ordre wizard). */
export const CLIENT_SECTOR_SLUGS: readonly ClientSectorSlug[] = CLIENT_SECTORS.map((s) => s.slug);

const BY_SLUG: ReadonlyMap<string, ClientSector> = new Map(CLIENT_SECTORS.map((s) => [s.slug, s]));

/** Récupère un secteur client par slug (undefined si inconnu). */
export function getClientSector(slug: string): ClientSector | undefined {
  return BY_SLUG.get(slug);
}

/** True si `slug` est un secteur client canonique. */
export function isClientSectorSlug(slug: string): slug is ClientSectorSlug {
  return BY_SLUG.has(slug);
}

/** Libellé FR court d'un secteur (slug brut en repli). */
export function clientSectorLabel(slug: string): string {
  return BY_SLUG.get(slug)?.labelFr ?? slug;
}
