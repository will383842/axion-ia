/**
 * Du champ `decor` d'un cas (le lieu de travail à illustrer, en mots libres) à une SCÈNE dessinée.
 * Treize scènes d'entreprise ; jamais de maison, de salon ni de jardin. Module pur.
 */
import { normaliser } from "./facettes";

export const SCENES = [
  "sante",
  "cuisine",
  "chantier",
  "vehicule",
  "entrepot",
  "atelier",
  "ferme",
  "commerce",
  "formation",
  "collectif",
  "accueil",
  "reunion",
  "bureau",
] as const;
export type Scene = (typeof SCENES)[number];

/** Ordre de lecture : la première scène dont le motif est trouvé l'emporte ; « bureau » par défaut. */
const MOTIFS: ReadonlyArray<readonly [Scene, RegExp]> = [
  [
    "sante",
    /\bsante|\bsoins|medic|dentaire|clinique|pharmac|infirm|\bkine|veterinaire|laboratoire d'analyses|paillasse|patient|ehpad|optique|opticien|imagerie|radiolog|orthophon|sterilisation/,
  ],
  [
    "cuisine",
    /cuisine d'un|cuisine professionnelle|restaurant|fournil|boulanger|patisser|traiteur|brasserie|chambre froide|\bcafe\b|cantine|chocolat|biscuiterie/,
  ],
  ["chantier", /chantier|echafaud|toiture|terrassement|\bgrue/],
  [
    "vehicule",
    /vehicule|camion|voiture|fourgon|utilitaire|parking|tournee|autocar|\btaxi|ambulance|bateau|\bport\b|garage|carrosserie|station-service|transporteur/,
  ],
  [
    "entrepot",
    /entrepot|\bquai|\bdepot|reserve\b|\bstock|expedition|colis|logisti|palette|rayonnage|magasinier/,
  ],
  [
    "atelier",
    /atelier|usine|machine|etabli|scierie|imprimerie|fabrication|menuiserie|usinage|chaudronnerie/,
  ],
  [
    "ferme",
    /(?:de|la|une) ferme\b|exploitation agricole|\bchai\b|vigne|\bserre\b|\bchamp\b|elevage|agricole|verger|rucher|pepiniere/,
  ],
  [
    "commerce",
    /boutique|magasin|comptoir|commerce|\brayon\b|caisse|vitrine|salon de coiffure|institut|showroom|librairie|jardinerie|salle de sport|supermarche|superette/,
  ],
  ["formation", /formation|\bclasse\b|ecole|salle de cours|auto-ecole/],
  [
    "collectif",
    /mairie|association|federation|collectivit|centre social|\bsiege|copropriete|guichet|\bclub|communaute|office de tourisme|cooperative|syndicat/,
  ],
  ["accueil", /accueil|reception d'un|standard|\bhall|secretariat|hotel|camping|\bgite/],
  ["reunion", /reunion|salle de conseil|salle du conseil|plateau|equipe|tableau blanc|comite/],
];

export function sceneDuDecor(decor: string): Scene {
  const n = normaliser(decor);
  for (const [scene, motif] of MOTIFS) if (motif.test(n)) return scene;
  return "bureau";
}

/** Texte alternatif d'une scène : ce qu'on voit, avec les mots du cas. */
const NOM_SCENE: Readonly<Record<Scene, string>> = {
  sante: "un établissement de santé",
  cuisine: "une cuisine professionnelle",
  chantier: "un chantier",
  vehicule: "un véhicule de société",
  entrepot: "un entrepôt",
  atelier: "un atelier",
  ferme: "une exploitation agricole",
  commerce: "un commerce",
  formation: "une salle de formation",
  collectif: "le local d'une organisation",
  accueil: "un poste d'accueil",
  reunion: "une salle de réunion",
  bureau: "un bureau d'entreprise",
};

/** Un décor qui évoque un logement (maison, salon, jardin, table de cuisine) n'est jamais repris tel quel. */
export function decorDeParticulier(decor: string): boolean {
  const n = normaliser(decor);
  return (
    /\bmaison\b(?! de sante| d'edition| des | de retraite| de la presse)/.test(n) ||
    /\bsalon\b(?! de coiffure)/.test(n) ||
    /\bjardin\b/.test(n) ||
    /table de cuisine/.test(n)
  );
}

/** Texte alternatif d'une scène : ce qu'on voit, avec les mots du cas (ou le nom de la scène si le décor est à revoir). */
export function altScene(decor: string): string {
  if (decorDeParticulier(decor)) return `Illustration : ${NOM_SCENE[sceneDuDecor(decor)]}`;
  const d = decor.trim();
  return `Illustration : ${d.charAt(0).toLowerCase()}${d.slice(1)}`;
}
