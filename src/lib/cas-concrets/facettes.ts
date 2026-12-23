/**
 * Facettes du hub des cas concrets : gain, secteur, fonction, taille.
 *
 * Le catalogue écrit les secteurs (769 valeurs) et les fonctions (126 valeurs) en mots libres. Pour filtrer, on les
 * RANGE dans des familles par mots-clés ; le texte du cas n'est jamais modifié et s'affiche tel quel sur sa page.
 * Module pur (aucune donnée du catalogue ici) : utilisable par les tests et par les pages.
 */
import { GAINS, type CasConcret, type Gain, type Taille } from "./types";

export interface Facette<C extends string = string> {
  /** Valeur interne. */
  cle: C;
  /** Segment d'adresse (minuscules, tirets). */
  url: string;
  /** Libellé affiché. */
  nom: string;
}

/** Libellés des gains : les mots du dirigeant, dans l'ordre du positionnement. */
export const FACETTES_GAIN: ReadonlyArray<Facette<Gain> & { accroche: string }> = [
  { cle: "marges", url: "marges", nom: "Marges", accroche: "Mieux gagner sur chaque vente" },
  {
    cle: "charges_de_personnel",
    url: "charges-de-personnel",
    nom: "Charges de personnel",
    accroche: "Plus d'activité avec la même équipe",
  },
  {
    cle: "chiffre_d_affaires",
    url: "chiffre-d-affaires",
    nom: "Chiffre d'affaires",
    accroche: "Vendre plus, perdre moins de clients",
  },
  {
    cle: "productivite",
    url: "productivite",
    nom: "Productivité",
    accroche: "Faire plus dans la même journée",
  },
  {
    cle: "rentabilite",
    url: "rentabilite",
    nom: "Rentabilité",
    accroche: "Savoir ce qui rapporte vraiment",
  },
];

export const NOM_GAIN: Readonly<Record<Gain, string>> = Object.fromEntries(
  FACETTES_GAIN.map((f) => [f.cle, f.nom]),
) as Record<Gain, string>;

export type TailleFiltrable = Exclude<Taille, "toutes">;

export const FACETTES_TAILLE: ReadonlyArray<Facette<TailleFiltrable>> = [
  { cle: "personne_seule", url: "dirigeant-seul", nom: "Dirigeant seul" },
  { cle: "couple", url: "a-deux", nom: "Entreprise tenue à deux" },
  { cle: "2_a_10", url: "2-a-10", nom: "2 à 10 personnes" },
  { cle: "11_a_50", url: "11-a-50", nom: "11 à 50 personnes" },
  { cle: "51_a_250", url: "51-a-250", nom: "51 à 250 personnes" },
];

/** Minuscules sans accents, pour comparer des mots libres. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .toLowerCase();
}

interface Famille extends Facette {
  /** Motif cherché dans la valeur normalisée du catalogue. */
  motif: RegExp;
}

/**
 * Familles de secteurs. Un cas peut entrer dans plusieurs familles. Un cas « toutes » activités entre dans toutes.
 * L'ordre est celui de l'affichage.
 */
export const FAMILLES_SECTEUR: ReadonlyArray<Famille> = [
  {
    cle: "batiment",
    url: "batiment-et-travaux",
    nom: "Bâtiment et travaux",
    motif:
      /btp|batiment|travaux|artisan|macon|menuis|charpent|couvr|plomb|chauffag|electric|peint|renovation|constructeur|construction|gros oeuvre|second oeuvre|carrel|platr|etanch|fenetre|storiste|poseur|serrurier|vitrier|ravalement|terrassement|demolition|isolation|paysag|espaces verts|piscin|elagueur|metall|ferronn|climatisation|frigoriste|antenniste|alarme|ascens|cuisiniste|maitre d'oeuvre|lotissement|depanneur|installat/,
  },
  {
    cle: "industrie",
    url: "industrie-et-ateliers",
    nom: "Industrie et ateliers",
    motif:
      /industri|fabric|atelier|usinage|plasturgie|mecanique|chaudronn|tolerie|imprim|sous-trait|scierie|emballage|confection|maintenance|chantier naval|machines|equipements|signaletique|enseignes|carri|sabliere|recycl|dechets|depollution|blanchisserie|luthier|ebeniste|tapissier|ceramiste|cosmetique|laboratoire de controle|prothesiste|orthoprothesiste|laboratoire d'optique|mobilier|meubles/,
  },
  {
    cle: "commerce",
    url: "commerce-et-vente-en-ligne",
    nom: "Commerce et vente en ligne",
    motif:
      /commerc|vente en ligne|boutique|magasin|jardinerie|bricolage|pharmacie|parapharmacie|optic|optique|caviste|cave|fleurist|librairie|papeterie|presse|kiosque|tabac|bijout|horloger|antiquaire|numismate|disquaire|animalerie|superette|supermarche|franchis|mode|pret-a-porter|chaussures|maroquin|parfumerie|electromenager|equipement de la maison|marque vendant|createur|primeur|poissonnerie|boucherie|fromager|epicerie|quincaillerie|concession|marchand|station-service|galerie|audioprothese|institut de beaute|coiff|esthetic|toiletteur|tatoueur|cordonnier|retouch|pressing|garage|carross|controle technique|centre de lavage|motoculture/,
  },
  {
    cle: "negoce",
    url: "negoce-et-distribution",
    nom: "Négoce et distribution",
    motif:
      /negoc|grossiste|commerce de gros|distribut|importation|fournisseur|mareyeur|loueur|location de materiel|vente de materiel/,
  },
  {
    cle: "restauration",
    url: "hotellerie-et-restauration",
    nom: "Hôtellerie, restauration et tourisme",
    motif:
      /hotel|restaur|traiteur|boulang|patiss|brasserie|camping|gite|chambre d'hotes|tourisme|location saisonniere|cantine|snack|glacier|rotisseur|camion-restaurant|salle de reception|centre de congres|agence de voyages|residence de tourisme|metiers de bouche|commerces de bouche|conciergerie|chocolaterie|biscuiterie|office de tourisme/,
  },
  {
    cle: "sante",
    url: "sante-et-medico-social",
    nom: "Santé et médico-social",
    motif:
      /sante|clinique|medic|dent|orthodon|orthophon|kinesi|infirm|soins|ehpad|hospitalisation|imagerie|radiologie|laboratoire d'analyses|biologie|psycholog|psychomotric|ergotherap|osteopath|dietetique|sophrologie|podologie|veterinaire|maisons? de retraite|residence autonomie|aide a domicile|specialistes|consultations|therapeute|centre social|mutuelle|prevoyance/,
  },
  {
    cle: "droit-chiffre",
    url: "droit-chiffre-et-conseil",
    nom: "Droit, chiffre et conseil",
    motif:
      /cabinet|avocat|notaire|expert-comptable|comptab|commissaire|juridi|juriste|conseil|consultant|mandataire judiciaire|administrateur judiciaire|propriete industrielle|paie|gestion de patrimoine|courtage|courtier|assurance|expert|geometre|profession|coach|investissement|traducteur/,
  },
  {
    cle: "immobilier",
    url: "immobilier",
    nom: "Immobilier",
    motif:
      /immobili|syndic|copropriete|gestion locative|gestionnaire|bailleur|promot|fonciere|marchand de biens|chasseur de biens|residence|logement|diagnostic immobilier|proprietaire/,
  },
  {
    cle: "transport",
    url: "transport-et-logistique",
    nom: "Transport et logistique",
    motif:
      /transport|logisti|demenag|coursier|livreur|taxi|vtc|ambulance|autocariste|manutention|location de vehicules|bateaux/,
  },
  {
    cle: "agriculture",
    url: "agriculture-et-alimentaire",
    nom: "Agriculture et alimentaire",
    motif:
      /agri|viticult|maraich|arboricult|elev|apicult|exploitation|producteur|agroalimentaire|alimentaire|laiterie|fromagerie|conserverie|huilerie|cereales|sucrerie|boissons|pepiniere|horticult|forest|piscicult|bois/,
  },
  {
    cle: "services",
    url: "services-et-agences",
    nom: "Services, agences et numérique",
    motif:
      /agence|services|nettoyage|proprete|menage|securite|gardiennage|telesurveillance|evenement|communication|publicite|referencement|web|informatique|logiciel|studio|graphiste|photograph|videaste|illustrateur|redacteur|developpeur|audiovisuel|edition|editeur|media|radio|television|recrutement|pompes funebres|garde d'enfants|creche|halte-garderie|periscolaire|jardinage|entretien|portage|temps partage|bureau d'etudes|bureaux d'etudes|architect|etudes|bureau de controle|controleur|decorateur|artiste|auteur|compositeur/,
  },
  {
    cle: "formation",
    url: "formation-et-enseignement",
    nom: "Formation et enseignement",
    motif:
      /formation|formateur|ecole|enseignement|apprenti|auto-ecole|cours|soutien scolaire|conservatoire|professeur|bilan de competences/,
  },
  {
    cle: "associations",
    url: "associations-et-reseaux",
    nom: "Associations, fédérations et réseaux",
    motif:
      /associat|fondation|federation|confederation|syndicat|organisations? professionnelle|ordre professionnel|chambre syndicale|cooperat|groupement|reseau|interprofession|union|club|comite|amicale|caisse de solidarite|humanitaire|culturelle|de quartier|solidaire|ressourcerie|mission locale|collectif|sport|loisirs|festival|spectacle|theatre|musee|cinema|musique|troupe|ensemble musical|salle de sport|centre aquatique|jeux|tourneur/,
  },
  {
    cle: "collectivites",
    url: "collectivites-et-administrations",
    nom: "Collectivités et administrations",
    motif:
      /collectivit|mairie|commune|intercommunal|centre communal|administration|eau|assainissement|reseau de chaleur|energie/,
  },
];

/** Familles de fonctions (qui, dans l'organisation, est concerné). */
export const FAMILLES_FONCTION: ReadonlyArray<Famille> = [
  {
    cle: "direction",
    url: "direction",
    nom: "Direction",
    motif:
      /direction|gouvernance|pilotage|controle de gestion|tous les services|secretariat general|organisation|representation|creation/,
  },
  {
    cle: "ventes",
    url: "ventes",
    nom: "Ventes",
    motif:
      /vente|commercial|devis|prospection|marketing|export|comptoir|adhesions|inscriptions|collecte de dons|financements|commande publique/,
  },
  {
    cle: "accueil",
    url: "accueil-et-relation-client",
    nom: "Accueil et relation client",
    motif:
      /accueil|relation|clientele|apres-vente|regulation|consultation|suivi des eleves|familles|cooperateurs/,
  },
  {
    cle: "production",
    url: "production-et-terrain",
    nom: "Production et terrain",
    motif:
      /production|atelier|exploitation|terrain|chantier|prestations|soins|entretien|services techniques|projet|etudes|planning|livraison|dossiers/,
  },
  {
    cle: "achats",
    url: "achats-et-logistique",
    nom: "Achats et logistique",
    motif: /achat|logisti|stock|revente/,
  },
  {
    cle: "finance",
    url: "comptabilite-et-finance",
    nom: "Comptabilité et finance",
    motif: /comptab|financ|facturation|tresorerie|gestion|paie/,
  },
  {
    cle: "administratif",
    url: "administratif",
    nom: "Administratif",
    motif: /administrati|secretariat/,
  },
  {
    cle: "rh",
    url: "ressources-humaines",
    nom: "Ressources humaines",
    motif: /\brh\b|ressources[ _]humaines|recrutement|benevoles|paie|securite/,
  },
  {
    cle: "communication",
    url: "communication-et-reseau",
    nom: "Communication et vie du réseau",
    motif: /communication|animation|vie du reseau|vie associative|formations et evenements|membres/,
  },
  {
    cle: "juridique-qualite",
    url: "juridique-qualite-et-informatique",
    nom: "Juridique, qualité et informatique",
    motif: /juridique|qualite|conformite|veille|informatique/,
  },
];

function familles(valeurs: ReadonlyArray<string>, liste: ReadonlyArray<Famille>): string[] {
  const trouvees = new Set<string>();
  for (const v of valeurs) {
    const n = normaliser(v);
    for (const f of liste) if (f.motif.test(n)) trouvees.add(f.cle);
  }
  return liste.filter((f) => trouvees.has(f.cle)).map((f) => f.cle);
}

/** Vrai si le cas vaut pour toutes les activités (valeur « toutes » du catalogue). */
export function vautPourToutesActivites(cas: Pick<CasConcret, "secteurs">): boolean {
  return cas.secteurs.some((s) => normaliser(s) === "toutes");
}

/**
 * Familles de secteurs d'un cas. Un cas « toutes » activités les porte toutes. Elles se calculent sur les secteurs
 * du CATALOGUE : les familles sont reconnues par motifs sur ses mots, un texte réécrit pour l'affichage les fausserait.
 */
export function secteursDuCas(
  cas: Pick<CasConcret, "secteurs" | "secteurs_catalogue" | "formes_organisation">,
): ReadonlyArray<string> {
  const secteurs = cas.secteurs_catalogue ?? cas.secteurs;
  if (vautPourToutesActivites({ secteurs })) return FAMILLES_SECTEUR.map((f) => f.cle);
  const cles = new Set(familles(secteurs, FAMILLES_SECTEUR));
  const formes = new Set<string>(cas.formes_organisation);
  if (["association", "federation", "groupement", "cooperative"].some((f) => formes.has(f)))
    cles.add("associations");
  if (formes.has("collectivite") || formes.has("administration")) cles.add("collectivites");
  return FAMILLES_SECTEUR.filter((f) => cles.has(f.cle)).map((f) => f.cle);
}

/** Familles de fonctions d'un cas (au moins une : « direction » par défaut, le cas s'adresse alors au dirigeant). */
export function fonctionsDuCas(cas: Pick<CasConcret, "fonction">): ReadonlyArray<string> {
  const cles = familles([cas.fonction], FAMILLES_FONCTION);
  return cles.length > 0 ? cles : ["direction"];
}

/** Tailles d'un cas, « toutes » développée. */
export function taillesDuCas(cas: Pick<CasConcret, "tailles">): ReadonlyArray<TailleFiltrable> {
  if (cas.tailles.includes("toutes")) return FACETTES_TAILLE.map((f) => f.cle);
  return FACETTES_TAILLE.filter((f) => cas.tailles.includes(f.cle)).map((f) => f.cle);
}

export { GAINS };
