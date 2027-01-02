/**
 * Les dessins porteurs d'information de `/fr/catalogue` : SOURCE UNIQUE de la page, de ses données structurées et du
 * plan des images. Données seules. Deux fichiers par dessin, même nom : le `.svg` que le navigateur affiche
 * (`<picture>`), le `.jpg` de 1600 px que lisent Google Images, Bing et les partages (`<img src>`, jamais téléchargé
 * par un navigateur). JPEG fabriqués et crédités (XMP) par le dépôt des plans (`67-edition-web/dessins-catalogue`).
 * Le dessin de décor (`questions.svg`) n'est pas ici : `alt=""`, ni plan des images ni données structurées.
 */
export const DOSSIER_DESSINS = "/refonte/pages/catalogue";
export const LARGEUR_JPEG_DESSIN = 1600;

export interface DessinCatalogue {
  /** Nom de fichier sans extension. */
  readonly fichier: string;
  /** Dimensions du dessin (viewBox du SVG). */
  readonly largeur: number;
  readonly hauteur: number;
  readonly titre: string;
  /** Les mots du dessin, en une phrase de 125 caractères au plus. */
  readonly alt: string;
}

/** Espaces insécables avant la ponctuation double et dans les guillemets. */
const typo = (texte: string): string =>
  texte
    .replace(/ ([:»])/g, "\u00a0$1")
    .replace(/ ([;?!])/g, "\u202f$1")
    .replace(/« /g, "«\u00a0");

const d = (
  fichier: string,
  largeur: number,
  hauteur: number,
  titre: string,
  alt: string,
): DessinCatalogue => ({
  fichier: `${fichier}-axion-ia`,
  largeur,
  hauteur,
  titre: typo(titre),
  alt: typo(alt),
});

export const DESSINS_CATALOGUE = {
  couverture: d(
    "entreprise-vue-en-coupe-marge-charges-heures",
    960,
    636,
    "Votre entreprise vue en coupe",
    "Entreprise vue en coupe : équipes au travail, tableaux « Marge », « Charges » et « Heures », camions devant le bâtiment",
  ),
  secteurs: d(
    "tous-les-secteurs-rue-des-metiers-france",
    1200,
    750,
    "Tous les secteurs : la rue des métiers",
    "Une rue avec un chantier, une pharmacie, des commerces, un bâtiment public et un atelier : tous les secteurs",
  ),
  journee: d(
    "la-journee-ia-loupe-charges-heures-achats",
    864,
    390,
    "La Journée IA : la loupe sur l’entreprise",
    "Une loupe sur l’entreprise montre les charges, les heures et les achats, avec des repères en euros",
  ),
  plan: d(
    "votre-plan-trois-actions-journee-ia",
    322,
    276,
    "Votre plan en trois actions",
    "« Votre plan » : trois actions numérotées de 1 à 3, avec le signe euro",
  ),
  formations: d(
    "formations-ia-equipes-e-mail-rapport-note",
    770,
    412,
    "Formations IA : des équipes devant un écran",
    "Des équipes devant un écran : un e-mail délicat, un rapport à résumer, une note à clarifier",
  ),
  automatisations: d(
    "automatisations-ia-planning-relance-facture-devis",
    812,
    334,
    "Automatisations : planning, relance, facture et devis",
    "Planning, relance, facture et devis passent par l’IA, sortent prêts, et une personne appuie sur « Valider »",
  ),
  audit: d(
    "audit-ia-approfondi-services-plan-chiffre",
    864,
    484,
    "Audit IA approfondi : service par service",
    "Meuble à tiroirs : accueil, ventes, achats, production, comptabilité, stocks ; à côté, un plan chiffré en heures et en euros",
  ),
  miseEnPlace: d(
    "mise-en-place-ia-outils-reponse-client-devis",
    850,
    478,
    "Mise en place de l’IA sur vos outils",
    "Messages, factures, planning et dossiers reliés à l’IA : réponse client et devis prêts à relire, puis à valider",
  ),
  dirigeant: d(
    "dirigeant-reperer-mettre-en-place-faire-durer",
    928,
    354,
    "Aux côtés du dirigeant : trois marches",
    "Trois marches : 1, repérer ; 2, mettre en place ; 3, faire durer",
  ),
  tresorerie: d(
    "tresorerie-travail-fait-compte-vide",
    770,
    514,
    "Trésorerie : du travail, pas d’argent sur le compte",
    "Des colis « Livré », « Posé », « Réparé », « Monté », « Fini », et un coffre « Votre compte » resté vide",
  ),
  ventes: d(
    "chiffre-affaires-ventes-en-baisse",
    770,
    522,
    "Chiffre d’affaires : vos ventes baissent",
    "Un tableau « Vos ventes » : les barres baissent, une flèche rouge descend",
  ),
  marges: d(
    "marges-entreprise-vendre-plus-gagner-moins",
    770,
    530,
    "Marges : vendre plus, gagner moins",
    "Le prix de vente en tranches : achats, sous-traitance, frais, remises, et une mince tranche « Votre marge »",
  ),
  recrutement: d(
    "recrutement-commandes-a-livrer-places-vides",
    770,
    522,
    "Recrutement : des commandes, pas assez de bras",
    "Six commandes « À livrer », deux personnes au travail et deux places vides avec un point d’interrogation",
  ),
  organisation: d(
    "organisation-tout-passe-par-le-dirigeant",
    770,
    522,
    "Organisation : tout passe par vous",
    "Une personne à un bureau « En attente » ; ses collègues demandent : le planning, le devis, l’achat, les congés",
  ),
  productivite: d(
    "productivite-meme-facture-saisie-trois-fois",
    770,
    522,
    "Productivité : la même facture saisie trois fois",
    "La même facture saisie trois fois : tableur, logiciel, comptabilité",
  ),
  reste: d(
    "travailler-plus-sans-gagner-plus-ce-qui-reste",
    980,
    376,
    "Travailler plus sans gagner plus : ce qui reste",
    "Des pièces en piles : « Ce qui rentre » et « Ce qui sort » sont hautes, « Ce qui reste » est très bas",
  ),
} as const satisfies Record<string, DessinCatalogue>;

export const srcSvgDessin = (x: Pick<DessinCatalogue, "fichier">): string =>
  `${DOSSIER_DESSINS}/${x.fichier}.svg`;
/** Adresse officielle (JPEG) : celle de `<img src>`, du plan des images et des données structurées. */
export const srcJpegDessin = (x: Pick<DessinCatalogue, "fichier">): string =>
  `${DOSSIER_DESSINS}/${x.fichier}.jpg`;
export const hauteurJpegDessin = (x: Pick<DessinCatalogue, "largeur" | "hauteur">): number =>
  Math.round((LARGEUR_JPEG_DESSIN * x.hauteur) / x.largeur);
