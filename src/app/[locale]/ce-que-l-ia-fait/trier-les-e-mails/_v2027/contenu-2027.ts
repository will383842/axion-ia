/**
 * Cas « Vos e-mails triés par l’IA, vos réponses préparées », version 2027 : textes de référence (métadonnées, titre, « En bref », questions).
 * Source : maquette `44-cas-usage/maquette-cas-tri-emails.html` (dépôt des plans) et sa fiche SEO. Le corps (`Corps.tsx`) reprend le HTML de la maquette ;
 * ce fichier porte ce que les tests et le JSON-LD relisent : la FAQ visible est la MÊME liste que le FAQPage.
 * Les faits sont LUS du code (prix : `pricing.ts`, règle : `journee-ia-commun.ts`), jamais retapés.
 */
import { PRIX_HT } from "../../_v2027/commun";

export const CHEMIN = "/ce-que-l-ia-fait/trier-les-e-mails";
export const TITRE_META = "Trier vos e-mails professionnels avec l’IA · Axion-IA.com";
export const TITRE_PARTAGE = "Trier vos e-mails avec l’IA";
export const DESCRIPTION_META =
  "L’IA classe vos e-mails par sujet et par urgence, puis prépare des brouillons de réponse. Vous relisez et envoyez. Exemple type, sur données fictives.";
export const H1 = "Vos e-mails triés par l’IA, vos réponses préparées";
export const EN_BREF =
  "Pour les entreprises, partout en France, Axion-IA.com classe vos e-mails par sujet et par urgence, puis prépare des brouillons de réponse. Vous relisez chaque brouillon et vous validez avant tout envoi : rien ne part sans vous.";
export const IMAGE_PARTAGE = {
  url: "/images/cas/trier-les-e-mails-1200x630.png",
  type: "image/png",
  largeur: 1200,
  hauteur: 630,
  alt: "Schéma : des e-mails en désordre passent par l’IA et ressortent classés en trois groupes, dont un groupe de brouillons à relire.",
} as const;

/** Questions visibles (texte du `<details>`) = questions du FAQPage. */
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "L’IA envoie-t-elle un e-mail sans mon accord ?",
    r: `Non, l’IA n’envoie aucun e-mail sans votre accord. Elle prépare des brouillons de réponse, rangés à part, et vous relisez chaque brouillon avant tout envoi. Seul votre envoi fait partir un message : rien n’est envoyé, et rien n’est supprimé, sans que vous l’ayez validé dans votre messagerie, Outlook ou Gmail.`,
  },
  {
    q: "Où vont mes e-mails quand l’IA les trie ?",
    r: `Vos e-mails sont des données personnelles : avant tout branchement, nous précisons par écrit quelles boîtes sont lues, quels services traitent les messages et ce qui est conservé. La liste des sous-traitants est publique. Les dossiers ou adresses à ne pas lire se décident avec vous avant la mise en place, et vous gardez la main sur ce qui est lu.`,
  },
  {
    q: "Comment l’IA traite-t-elle un message délicat ?",
    r: `Un message délicat est signalé « à voir par vous » plutôt que classé au hasard. Réclamations, litiges et sujets sensibles restent sans brouillon si vous le demandez. Vous fixez avec nous la liste des sujets réservés, écrite dans un document de règles partagé. Elle reste modifiable à tout moment, et vous restez juge de la réponse à donner.`,
  },
  {
    q: "Combien coûte le tri des e-mails par l’IA ?",
    r: `La Journée IA coûte ${PRIX_HT} et sert à repérer vos gains ; sa règle de remboursement et sa condition figurent dans le bloc des prix de cette page. La mise en place du tri se fait ensuite sur devis écrit, remis avant de commencer : le seul prix public est celui de la Journée IA.`,
  },
];
