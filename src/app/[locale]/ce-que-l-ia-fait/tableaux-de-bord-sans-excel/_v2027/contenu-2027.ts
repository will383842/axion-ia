/**
 * Cas « Vos chiffres à jour, sans recopier Excel », version 2027 : textes de référence (métadonnées, titre, « En bref », questions).
 * Source : maquette `44-cas-usage/maquette-cas-tableau-de-bord.html` (dépôt des plans) et sa fiche SEO. Le corps (`Corps.tsx`) reprend le HTML de la maquette ;
 * ce fichier porte ce que les tests et le JSON-LD relisent : la FAQ visible est la MÊME liste que le FAQPage.
 * Les faits sont LUS du code (prix : `pricing.ts`, règle : `journee-ia-commun.ts`), jamais retapés.
 */
import { PRIX_HT } from "../../_v2027/commun";

export const CHEMIN = "/ce-que-l-ia-fait/tableaux-de-bord-sans-excel";
export const TITRE_META = "Tableau de bord sans Excel, chiffres à jour · Axion-IA.com";
export const TITRE_PARTAGE = "Tableau de bord sans Excel, chiffres à jour";
export const DESCRIPTION_META =
  "Un tableau de bord relie vos fichiers Excel et vos logiciels, avec un commentaire en langage courant sous les chiffres. Vos fichiers restent en place.";
export const H1 = "Vos chiffres à jour, sans recopier Excel";
export const EN_BREF =
  "Pour les entreprises, partout en France, Axion-IA.com relie vos fichiers Excel et affiche vos chiffres à jour sur une page. Vous validez au départ les règles de calcul et le modèle de commentaire ; ensuite, la page est mise à jour depuis vos fichiers.";
export const IMAGE_PARTAGE = {
  url: "/images/cas/tableaux-de-bord-sans-excel-1200x630.png",
  type: "image/png",
  largeur: 1200,
  hauteur: 630,
  alt: "Schéma : plusieurs fichiers de tableur sont reliés à une page unique qui affiche des courbes, des barres, un anneau et un commentaire.",
} as const;

/** Questions visibles (texte du `<details>`) = questions du FAQPage. */
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Excel est-il remplacé par le tableau ?",
    r: `Non, le tableau ne remplace pas Excel : vos fichiers restent la source et il les lit sans les modifier. Vous continuez à saisir vos chiffres dans vos tableurs. Le tableau relie ces fichiers et affiche les indicateurs choisis sur une page à jour.`,
  },
  {
    q: "Qui voit mes chiffres ?",
    r: `Les personnes que vous désignez voient vos chiffres dans le tableau, chacune avec son propre compte ; l’étendue des droits se décide avec vous. Un chiffre sensible, comme la paie, peut rester hors du tableau. Les accès sont décidés avec vous au départ, notés dans la liste des accès écrite au devis, puis modifiables à tout moment.`,
  },
  {
    q: "Le commentaire écrit par l’IA est-il fiable ?",
    r: `Le commentaire décrit ce que vos fichiers Excel montrent, sans deviner les causes. Vous validez au départ les règles de calcul et le modèle de commentaire ; ensuite, la page est mise à jour à partir de vos fichiers. Si une donnée manque, il le dit au lieu de combler le vide. Il peut se tromper, et vous gardez le dernier mot.`,
  },
  {
    q: "Combien coûte ce tableau de bord ?",
    r: `Un tableau de bord se met en place sur devis écrit, après la Journée IA à ${PRIX_HT}. Cette journée sert à repérer vos gains ; sa règle de remboursement et sa condition figurent dans le bloc des prix de cette page. Le devis est remis avant de commencer : le seul prix public est celui de la Journée IA.`,
  },
];
