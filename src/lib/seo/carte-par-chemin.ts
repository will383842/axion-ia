/**
 * Carte d'aperçu par défaut d'une page : le rôle et le titre sont résolus CÔTÉ SERVEUR depuis le
 * chemin de la page (sans locale), jamais lus dans l'URL. L'URL `/api/og/carte/page/<chemin>?v=…`
 * est donc déterministe : aucune clé secrète au build (les pages pré-rendues la portent telle
 * quelle), aucune signature, et aucun moyen de faire écrire un texte libre sous le logo.
 *
 * Les titres viennent du site : nom de la ville de `getVilleCore(slug).nameFr` (jamais fabriqué
 * depuis le slug : « Saint-Étienne », pas « Saint etienne »), titre générique de la rubrique sinon.
 * Aucun prix, aucun mot « réseau ». Module serveur : appelé par la route, pas par `seo.ts`.
 */
import { getVilleCore } from "@/content/villes/core";
import type { Rubrique } from "@/lib/images/charte";
import { SCHEMAS, type DonneesEntree, type Motif, type Role } from "@/lib/images/regles";

interface Regle {
  prefixes: readonly string[];
  role: Role;
  rubrique: Rubrique;
  /** Titre de la carte (≤ 8 mots), tiré du H1 ou de la méta de la page. */
  titre?: string;
  /** Un mot du titre, coloré et souligné. */
  accent?: string;
  /** Sous-titre de la carte, quand celui du rôle ne convient pas à la page. */
  sousTitre?: string;
  /**
   * Motif choisi à la main : deux pages voisines n'ont jamais le même (charte § 10). Seulement pour
   * les rôles dont le gabarit le respecte : « hub-equipe » et « rejoindre » l'ignorent.
   */
  motif?: Motif;
  /** Mot de l'objet incliné des cartes « offre » (« Devis », « Simulateur »…). */
  objet?: string;
}

/**
 * Premier préfixe (segment entier) qui correspond gagne ; `"/"` seul vaut l'accueil.
 *
 * Une page de premier niveau a SA règle (titre unique) : aucune ne retombe sur la carte « marque »
 * de l'accueil. Les sous-pages d'un préfixe reprennent la carte de leur rubrique. Verrouillé par
 * `src/app/__tests__/cartes-par-page-uniques.spec.ts`.
 */
const REGLES_RUBRIQUES: readonly Regle[] = [
  { prefixes: ["/"], role: "marque", rubrique: "audit" },

  // ── Offres et services ──────────────────────────────────────────────────────────────────────
  {
    prefixes: ["/audit"],
    role: "service",
    rubrique: "audit",
    titre: "L'audit IA de votre entreprise",
    accent: "audit",
    motif: "arches",
  },
  {
    prefixes: ["/cartographie"],
    role: "service",
    rubrique: "metiers",
    titre: "Cartographier l'IA dans votre entreprise",
    accent: "Cartographier",
    motif: "galets",
  },
  {
    prefixes: ["/interventions"],
    role: "service",
    rubrique: "automatisation",
    titre: "L'IA mise en place dans votre entreprise",
    accent: "entreprise",
    motif: "vagues",
  },
  {
    prefixes: ["/implementation"],
    role: "service",
    rubrique: "automatisation",
    titre: "Mise en place de l'IA, sur devis",
    accent: "devis",
    motif: "galets",
  },
  {
    prefixes: ["/formations"],
    role: "service",
    rubrique: "formation",
    titre: "Formations IA pour vos équipes",
    accent: "équipes",
    motif: "soleil",
  },
  {
    prefixes: ["/catalogue"],
    role: "service",
    rubrique: "formation",
    titre: "Le catalogue de nos formations IA",
    accent: "catalogue",
    motif: "galets",
  },
  {
    prefixes: ["/certification-qualiopi"],
    role: "service",
    rubrique: "conseil",
    titre: "La qualité de nos formations IA",
    accent: "qualité",
    motif: "arches",
  },
  {
    prefixes: ["/un-a-un"],
    role: "service",
    rubrique: "conseil",
    titre: "Un coaching IA individuel pour dirigeants",
    accent: "coaching",
    motif: "vagues",
  },
  {
    prefixes: ["/sites-web-augmentes"],
    role: "service",
    rubrique: "automatisation",
    titre: "Des sites web augmentés par l'IA",
    accent: "augmentés",
    motif: "arches",
  },
  {
    prefixes: ["/journee-ia"],
    role: "service",
    rubrique: "conseil",
    titre: "Une journée IA pour démarrer",
    accent: "journée",
    motif: "soleil",
  },
  {
    prefixes: ["/visibilite-entreprise"],
    role: "service",
    rubrique: "formation",
    titre: "Présentez votre entreprise sur Axion-IA.com",
    accent: "entreprise",
    motif: "vagues",
  },
  {
    prefixes: ["/diagnostic"],
    role: "service",
    rubrique: "audit",
    titre: "Mesurez la maturité IA de votre entreprise",
    accent: "maturité",
    motif: "soleil",
  },

  // ── Offres commerciales (rôle « offre ») ────────────────────────────────────────────────────
  {
    prefixes: ["/tarifs"],
    role: "offre",
    rubrique: "generale",
    titre: "Les offres d'accompagnement IA",
    accent: "offres",
    motif: "soleil",
    objet: "Offres",
  },
  {
    prefixes: ["/prix-audit-ia"],
    role: "offre",
    rubrique: "audit",
    titre: "Combien coûte un audit IA ?",
    accent: "coûte",
    motif: "arches",
    objet: "Audit IA",
  },
  {
    prefixes: ["/demande-devis"],
    role: "offre",
    rubrique: "conseil",
    titre: "Demandez un devis sur mesure",
    accent: "devis",
    motif: "galets",
    objet: "Devis",
  },
  {
    prefixes: ["/roi"],
    role: "offre",
    rubrique: "metiers",
    titre: "Calculez ce que l'IA vous rapporte",
    accent: "rapporte",
    motif: "vagues",
    objet: "Calcul",
  },
  {
    prefixes: ["/simulateur"],
    role: "offre",
    rubrique: "automatisation",
    titre: "Simulez votre projet IA",
    accent: "Simulez",
    motif: "galets",
    objet: "Simulateur",
  },

  // ── Contenus et ressources ──────────────────────────────────────────────────────────────────
  {
    prefixes: ["/blog"],
    role: "article",
    rubrique: "ressources",
    titre: "Le blog de l'IA en entreprise",
    accent: "blog",
    motif: "arches",
  },
  {
    prefixes: ["/actualites"],
    role: "article",
    rubrique: "actualite",
    titre: "L'actualité de l'IA décryptée",
    accent: "actualité",
    motif: "vagues",
  },
  {
    prefixes: ["/connaissances"],
    role: "article",
    rubrique: "ressources",
    titre: "Comprendre l'IA, fiche après fiche",
    accent: "fiche",
    motif: "galets",
  },
  {
    prefixes: ["/guides"],
    role: "article",
    rubrique: "formation",
    titre: "Des guides pour réussir avec l'IA",
    accent: "guides",
    motif: "soleil",
  },
  {
    prefixes: ["/guide-ia"],
    role: "article",
    rubrique: "metiers",
    titre: "Le guide de l'IA pour dirigeants",
    accent: "guide",
    motif: "arches",
  },
  {
    prefixes: ["/faq"],
    role: "article",
    rubrique: "conseil",
    titre: "Vos questions sur l'IA, nos réponses",
    accent: "réponses",
    motif: "vagues",
  },
  {
    prefixes: ["/centre-aide"],
    role: "article",
    rubrique: "generale",
    titre: "Le centre d'aide Axion-IA.com",
    accent: "aide",
    motif: "galets",
  },
  {
    prefixes: ["/glossaire"],
    role: "article",
    rubrique: "ressources",
    titre: "Le glossaire de l'IA en clair",
    accent: "glossaire",
    motif: "soleil",
  },
  {
    prefixes: ["/comparaisons"],
    role: "article",
    rubrique: "audit",
    titre: "Comparatifs IA, sans jargon",
    accent: "Comparatifs",
    motif: "galets",
  },
  {
    prefixes: ["/stack-ia"],
    role: "article",
    rubrique: "automatisation",
    titre: "Quels outils IA choisir en entreprise ?",
    accent: "outils",
    motif: "arches",
  },
  {
    prefixes: ["/ressources"],
    role: "article",
    rubrique: "formation",
    titre: "Ressources IA à télécharger",
    accent: "télécharger",
    motif: "vagues",
  },
  {
    prefixes: ["/cas-concrets"],
    role: "article",
    rubrique: "metiers",
    titre: "Des cas concrets d'IA en entreprise",
    accent: "concrets",
    motif: "soleil",
  },
  {
    prefixes: ["/observatoire-ia"],
    role: "article",
    rubrique: "actualite",
    titre: "L'observatoire de l'IA en entreprise",
    accent: "observatoire",
    motif: "galets",
  },
  {
    prefixes: ["/podcast"],
    role: "article",
    rubrique: "ressources",
    titre: "Le podcast Axion-IA.com",
    accent: "podcast",
    motif: "vagues",
  },
  {
    prefixes: ["/methodologie"],
    role: "article",
    rubrique: "conseil",
    titre: "Notre méthode en quatre temps",
    accent: "méthode",
    motif: "arches",
  },
  {
    prefixes: ["/livres"],
    role: "article",
    rubrique: "ressources",
    titre: "Nos livres sur l'IA en entreprise",
    accent: "livres",
    motif: "soleil",
  },
  {
    prefixes: ["/galerie"],
    role: "article",
    rubrique: "ressources",
    titre: "La banque d'images sur l'IA",
    accent: "images",
    motif: "vagues",
  },
  {
    prefixes: ["/presse"],
    role: "article",
    rubrique: "actualite",
    titre: "L'espace presse Axion-IA.com",
    accent: "presse",
    motif: "arches",
  },
  { prefixes: ["/implantations"], role: "ville", rubrique: "generale" },

  // ── Secteurs : une règle par pilier (avant le hub, qui sert de repli aux sous-pages) ───────────
  {
    prefixes: ["/secteurs/comptabilite_finance"],
    role: "service",
    rubrique: "metiers",
    titre: "L'IA pour les cabinets comptables",
    accent: "comptables",
    motif: "arches",
  },
  {
    prefixes: ["/secteurs/btp_immobilier"],
    role: "service",
    rubrique: "automatisation",
    titre: "L'IA pour le BTP et l'immobilier",
    accent: "immobilier",
    motif: "galets",
  },
  {
    prefixes: ["/secteurs/restauration_hotellerie"],
    role: "service",
    rubrique: "automatisation",
    titre: "L'IA pour restaurants et hôtels",
    accent: "hôtels",
    motif: "vagues",
  },
  {
    prefixes: ["/secteurs/sante_medecine"],
    role: "service",
    rubrique: "formation",
    titre: "L'IA pour les professionnels de santé",
    accent: "santé",
    motif: "soleil",
  },
  {
    prefixes: ["/secteurs/juridique"],
    role: "service",
    rubrique: "conseil",
    titre: "L'IA pour les métiers du droit",
    accent: "droit",
    motif: "arches",
  },
  {
    prefixes: ["/secteurs/commerce_retail"],
    role: "service",
    rubrique: "ressources",
    titre: "L'IA pour les commerçants",
    accent: "commerçants",
    motif: "galets",
  },
  {
    prefixes: ["/secteurs/industrie_logistique"],
    role: "service",
    rubrique: "audit",
    titre: "L'IA pour l'industrie et la logistique",
    accent: "logistique",
    motif: "vagues",
  },
  {
    prefixes: ["/secteurs/artisanat_services"],
    role: "service",
    rubrique: "generale",
    titre: "L'IA pour artisans et prestataires",
    accent: "prestataires",
    motif: "soleil",
  },
  {
    prefixes: ["/secteurs/rh_recrutement"],
    role: "service",
    rubrique: "actualite",
    titre: "L'IA pour les ressources humaines",
    accent: "humaines",
    motif: "arches",
  },
  {
    prefixes: ["/secteurs/collectivites_public"],
    role: "service",
    rubrique: "generale",
    titre: "L'IA pour les collectivités",
    accent: "collectivités",
    motif: "galets",
  },
  {
    prefixes: ["/secteurs"],
    role: "service",
    rubrique: "metiers",
    titre: "L'IA pour chaque secteur d'activité",
    accent: "secteur",
    motif: "soleil",
  },

  // ── Pages « L'IA pour <public> » : un titre par public ───────────────────────────────────────
  {
    prefixes: ["/pour/tpe"],
    role: "service",
    rubrique: "formation",
    titre: "L'IA pour les très petites entreprises",
    accent: "petites",
    motif: "galets",
  },
  {
    prefixes: ["/pour/pme"],
    role: "service",
    rubrique: "conseil",
    titre: "L'IA pour les petites et moyennes entreprises",
    accent: "moyennes",
    motif: "soleil",
  },
  {
    prefixes: ["/pour/associations"],
    role: "service",
    rubrique: "ressources",
    titre: "L'IA pour les associations",
    accent: "associations",
    motif: "arches",
  },
  {
    prefixes: ["/pour/administrations"],
    role: "service",
    rubrique: "audit",
    titre: "L'IA pour les administrations",
    accent: "administrations",
    motif: "vagues",
  },
  {
    prefixes: ["/pour/federations"],
    role: "service",
    rubrique: "actualite",
    titre: "L'IA pour les fédérations professionnelles",
    accent: "fédérations",
    motif: "galets",
  },

  // ── Équipe, recrutement, contact ────────────────────────────────────────────────────────────
  { prefixes: ["/equipe"], role: "hub-equipe", rubrique: "formation" },
  {
    prefixes: ["/carrieres"],
    role: "rejoindre",
    rubrique: "formation",
    sousTitre: "Rejoignez l'équipe Axion-IA.com.",
  },
  {
    prefixes: ["/devenir-commercial-ia", "/apporteur-affaires"],
    role: "rejoindre",
    rubrique: "conseil",
    titre: "Devenez collaborateur Axion-IA.com",
    accent: "collaborateur",
  },
  {
    prefixes: ["/a-propos"],
    role: "service",
    rubrique: "generale",
    titre: "Une équipe française qui transforme les entreprises",
    accent: "française",
    motif: "vagues",
  },
  {
    prefixes: ["/contact"],
    role: "service",
    rubrique: "conseil",
    titre: "Écrivez à l'équipe Axion-IA.com",
    accent: "Écrivez",
    motif: "soleil",
  },
  {
    prefixes: ["/appel"],
    role: "service",
    rubrique: "conseil",
    titre: "Réservez un échange avec l'équipe",
    accent: "échange",
    motif: "arches",
  },
  {
    prefixes: ["/avis"],
    role: "service",
    rubrique: "actualite",
    titre: "Nos engagements envers nos clients",
    accent: "engagements",
    motif: "soleil",
  },
  {
    prefixes: ["/affiches-ia"],
    role: "service",
    rubrique: "actualite",
    titre: "Nos affiches et flyers sur l'IA en entreprise",
    accent: "affiches",
    motif: "soleil",
  },
  {
    prefixes: ["/retrouvez"],
    role: "service",
    rubrique: "actualite",
    titre: "Retrouvez Axion-IA.com sur le web",
    accent: "Retrouvez",
    motif: "vagues",
  },

  // ── Confiance, transparence et pages légales ────────────────────────────────────────────────
  {
    prefixes: ["/transparence"],
    role: "service",
    rubrique: "actualite",
    titre: "Notre transparence sur l'usage de l'IA",
    accent: "transparence",
    motif: "arches",
  },
  {
    prefixes: ["/charte-editoriale"],
    role: "service",
    rubrique: "ressources",
    titre: "Notre charte éditoriale",
    accent: "charte",
    motif: "soleil",
  },
  {
    prefixes: ["/corrections"],
    role: "service",
    rubrique: "conseil",
    titre: "Signalez une erreur, nous corrigeons",
    accent: "corrigeons",
    motif: "galets",
  },
  {
    prefixes: ["/plan-du-site"],
    role: "service",
    rubrique: "generale",
    titre: "Le plan du site Axion-IA.com",
    accent: "plan",
    motif: "arches",
  },
  {
    prefixes: ["/sous-processeurs"],
    role: "service",
    rubrique: "audit",
    titre: "Où vont vos données ?",
    accent: "données",
    motif: "galets",
  },
  {
    prefixes: ["/accessibilite"],
    role: "service",
    rubrique: "formation",
    titre: "L'accessibilité du site",
    accent: "accessibilité",
    motif: "arches",
  },
  {
    prefixes: ["/mentions-legales"],
    role: "service",
    rubrique: "generale",
    titre: "Les mentions légales du site",
    accent: "légales",
    motif: "soleil",
  },
  {
    prefixes: ["/conditions-generales"],
    role: "service",
    rubrique: "audit",
    titre: "Les conditions générales",
    accent: "générales",
    motif: "vagues",
  },
  {
    prefixes: ["/politique-confidentialite"],
    role: "service",
    rubrique: "metiers",
    titre: "Notre politique de confidentialité",
    accent: "confidentialité",
    motif: "vagues",
  },
  {
    prefixes: ["/cookies"],
    role: "service",
    rubrique: "metiers",
    titre: "Vos choix sur les cookies",
    accent: "cookies",
    motif: "arches",
  },
  {
    prefixes: ["/rgpd"],
    role: "service",
    rubrique: "ressources",
    titre: "Vos droits sur vos données",
    accent: "droits",
    motif: "galets",
  },
  {
    prefixes: ["/politique-deplacement"],
    role: "service",
    rubrique: "generale",
    titre: "Notre politique de déplacement",
    accent: "déplacement",
    motif: "vagues",
  },
  {
    prefixes: ["/reclamations"],
    role: "service",
    rubrique: "actualite",
    titre: "Déposer une réclamation",
    accent: "réclamation",
    motif: "galets",
  },
  {
    prefixes: ["/reglement-interieur"],
    role: "service",
    rubrique: "ressources",
    titre: "Le règlement intérieur",
    accent: "règlement",
    motif: "arches",
  },
];

/**
 * Pages de second niveau du plan du site : chacune a SON titre (aucune ne reprend la carte de sa
 * rubrique). Rôle, rubrique et motif viennent de la règle du premier niveau (le motif tourne d'une
 * page à l'autre). Placées AVANT les règles de rubrique : la première qui correspond gagne.
 */
const SOUS_PAGES: ReadonlyArray<
  readonly [parent: string, chemin: string, titre: string, accent: string]
> = [
  [
    "/ce-que-l-ia-fait",
    "/ce-que-l-ia-fait/trier-les-e-mails",
    "Trier vos e-mails avec l'IA",
    "e-mails",
  ],
  [
    "/ce-que-l-ia-fait",
    "/ce-que-l-ia-fait/veille-appels-d-offres",
    "Veiller sur les appels d'offres",
    "appels",
  ],
  [
    "/ce-que-l-ia-fait",
    "/ce-que-l-ia-fait/tableaux-de-bord-sans-excel",
    "Des chiffres à jour, sans Excel",
    "Excel",
  ],
  // Le hub après ses cas : un préfixe couvre ses sous-pages et la première règle gagne.
  ["/ce-que-l-ia-fait", "/ce-que-l-ia-fait", "Ce que l'IA fait pour vous", "vous"],
  ["/formations", "/formations/metiers", "Formations IA selon votre métier", "métier"],
  ["/formations", "/formations/secteurs", "Formations IA selon votre secteur", "secteur"],
  ["/interventions", "/interventions/demande", "Demandez une intervention IA", "intervention"],
  ["/interventions", "/interventions/coaching-decouverte", "Découvrez le coaching IA", "coaching"],
  ["/implementation", "/implementation/ia-custom", "Une IA conçue sur mesure", "mesure"],
  ["/implementation", "/implementation/chatbot", "Un chatbot IA pour vos clients", "chatbot"],
  ["/implementation", "/implementation/processus", "Des processus accélérés par l'IA", "processus"],
  [
    "/implementation",
    "/implementation/structuration",
    "Structurer vos données pour l'IA",
    "données",
  ],
  ["/implementation", "/implementation/crm-erp", "L'IA dans votre CRM et votre ERP", "ERP"],
  ["/implementation", "/implementation/documents", "L'IA qui lit vos documents", "documents"],
  ["/implementation", "/implementation/agents", "Des agents IA au travail", "agents"],
  ["/implementation", "/implementation/integrations", "L'IA intégrée à vos outils", "outils"],
  [
    "/implementation",
    "/implementation/no-code",
    "L'IA en no-code, sans développeur",
    "développeur",
  ],
  ["/implementation", "/implementation/par-fonction", "L'IA fonction par fonction", "fonction"],
  ["/implementation", "/implementation/par-techno", "L'IA selon votre pile technique", "technique"],
  ["/audit", "/audit/cible", "Un audit IA ciblé sur un besoin", "ciblé"],
  ["/audit", "/audit/strategique-pme", "Un audit IA stratégique pour PME", "stratégique"],
  ["/audit", "/audit/demande", "Demandez votre audit IA", "audit"],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/chatbot-rag",
    "Un chatbot qui connaît votre site",
    "chatbot",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/recherche-semantique",
    "Une recherche qui comprend vos visiteurs",
    "recherche",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/sans-refonte",
    "Ajouter l'IA sans refaire le site",
    "site",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/plateforme-native",
    "Une plateforme web pensée avec l'IA",
    "plateforme",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/recommandation",
    "Des recommandations IA pour vos visiteurs",
    "recommandations",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/wordpress",
    "L'IA sur votre site WordPress",
    "WordPress",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/creer-saas-ia",
    "Créer votre produit SaaS avec l'IA",
    "SaaS",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/shopify",
    "L'IA sur votre boutique Shopify",
    "Shopify",
  ],
  [
    "/sites-web-augmentes",
    "/sites-web-augmentes/personnalisation",
    "Un site qui s'adapte à chaque visiteur",
    "visiteur",
  ],
  ["/blog", "/blog/categorie", "Les catégories du blog IA", "catégories"],
  [
    "/ressources",
    "/ressources/barometre-ia-tpe-pme-2027",
    "Le baromètre de l'IA en entreprise",
    "baromètre",
  ],
  ["/avis", "/avis/deposer", "Déposez votre avis", "avis"],
  ["/avis", "/avis/charte", "Comment nous contrôlons les avis", "contrôlons"],
];

const MOTIFS_TOURNANTS: readonly Motif[] = ["arches", "soleil", "galets", "vagues"];

function reglesSousPages(): Regle[] {
  return SOUS_PAGES.map(([parent, chemin, titre, accent], i) => {
    const mere =
      REGLES_RUBRIQUES.find((r) => r.prefixes.includes(parent)) ??
      // « /ce-que-l-ia-fait » n'a pas de règle de rubrique : service, comme les autres offres.
      ({ prefixes: [parent], role: "service", rubrique: "automatisation" } as Regle);
    return {
      prefixes: [chemin],
      role: mere.role,
      rubrique: mere.rubrique,
      titre,
      accent,
      motif: MOTIFS_TOURNANTS[i % MOTIFS_TOURNANTS.length]!,
      ...(mere.objet ? { objet: mere.objet } : {}),
    };
  });
}

export const REGLES_PAR_CHEMIN: readonly Regle[] = [...reglesSousPages(), ...REGLES_RUBRIQUES];

const dansPrefixe = (chemin: string, prefixe: string): boolean =>
  prefixe === "/" ? chemin === "/" : chemin === prefixe || chemin.startsWith(`${prefixe}/`);

export interface CarteResolue {
  role: Role;
  donnees: DonneesEntree<Role>;
  /** Faux si le chemin n'est connu d'aucune règle : carte « marque » neutre, sans cache immuable. */
  reconnu: boolean;
}

const NEUTRE: CarteResolue = { role: "marque", donnees: {}, reconnu: false };

/** Segments sûrs seulement : lettres minuscules, chiffres, tirets et tirets bas (slugs des secteurs) (pas de `..`, pas d'encodage). */
const SEGMENT = /^[a-z0-9][a-z0-9_-]{0,80}$/;

/** Champs communs d'une règle : titre, accent, rubrique et motif (jamais fixés par l'URL). */
function champsDeRegle(regle: Regle): Record<string, unknown> {
  const champs: Record<string, unknown> = { rubrique: regle.rubrique };
  if (regle.titre) champs["titre"] = regle.titre;
  if (regle.accent) champs["accent"] = regle.accent;
  if (regle.sousTitre) champs["sousTitre"] = regle.sousTitre;
  if (regle.motif) champs["visuel"] = { type: "motif", motif: regle.motif };
  if (regle.objet) champs["objet"] = regle.objet;
  return champs;
}

/** Rôle, données et titre de la carte d'une page, depuis son chemin sans locale. */
export function carteDuChemin(segments: readonly string[]): CarteResolue {
  if (segments.length > 6 || !segments.every((s) => SEGMENT.test(s))) return NEUTRE;
  const chemin = `/${segments.join("/")}`;
  const regle = REGLES_PAR_CHEMIN.find((r) => r.prefixes.some((p) => dansPrefixe(chemin, p)));
  if (!regle) return NEUTRE;
  const { role, rubrique } = regle;
  if (role === "marque") return { role, donnees: {}, reconnu: true };
  if (role === "ville") {
    // /implantations/<région>/<ville> : le nom vient des données du site, jamais du slug.
    const ville = segments.length === 3 ? getVilleCore(segments[2]!)?.nameFr : undefined;
    if (!ville) {
      return {
        role: "service",
        donnees: { titre: "Votre contact IA partout en France", accent: "France", rubrique },
        reconnu: true,
      };
    }
    return { role, donnees: { ville, rubrique }, reconnu: true };
  }
  return {
    role,
    donnees: champsDeRegle(regle) as DonneesEntree<Role>,
    reconnu: true,
  };
}

/**
 * Titre affiché sur la carte d'un chemin (valeurs par défaut du rôle comprises), ou le nom de la ville
 * pour une carte « ville ». Sert à vérifier que deux pages n'ont jamais la même carte.
 */
export function titreDeCarte(carte: CarteResolue): string {
  const lu = SCHEMAS[carte.role].safeParse(carte.donnees);
  if (!lu.success) return "";
  const d = lu.data as { titre?: string; ville?: string };
  return d.titre ?? d.ville ?? "";
}
