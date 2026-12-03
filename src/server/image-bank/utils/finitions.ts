// G9-9 — finitions d'affichage d'une fiche de la galerie. Certains textes ont été
// coupés en base à une longueur fixe (160, 90 ou 500 signes), au milieu d'un mot.
// Ils sont finis À LA LECTURE publique : rien n'est écrit en base.

import { cleanImageTitle, retirerFinOrpheline } from "./title";

/** Auteur inscrit dans les métadonnées des fichiers image (décision de Will). */
export const AUTEUR_FICHIERS = "Axion IA SAS";

/** À partir de ces longueurs, un texte sans ponctuation finale est tenu pour coupé. */
const COUPE_META_DESCRIPTION = 145;
const COUPE_OG_DESCRIPTION = 198;
const COUPE_DESCRIPTION = 495;
const COUPE_OG_TITRE = 90;

/** En dessous, la phrase complète conservée serait trop pauvre. */
const PHRASE_UTILE_MIN = 40;

const FINIT_UNE_PHRASE = /[.!?…](?:\s?[»"”)\]])*$/u;
const FINS_DE_PHRASE = /[.!?…](?:\s?[»"”)\]])*(?=\s)/gu;

/**
 * Texte qui finit sur une phrase complète :
 *   - déjà ponctué : rendu tel quel ;
 *   - court et sans point : le point est ajouté ;
 *   - coupé (longueur ≥ `seuilCoupe`) : la phrase inachevée est retirée ; à
 *     défaut de phrase complète, on s'arrête à la dernière ponctuation faible,
 *     sinon au dernier mot entier.
 */
export function finirSurPhrase(texte: string, seuilCoupe: number = Infinity): string {
  const net = texte.trim();
  if (!net || FINIT_UNE_PHRASE.test(net)) return net;
  if (net.length < seuilCoupe) return `${retirerFinOrpheline(net)}.`;

  const derniere = [...net.matchAll(FINS_DE_PHRASE)].at(-1);
  if (derniere) {
    const complet = net.slice(0, derniere.index + derniere[0].length);
    if (complet.length >= PHRASE_UTILE_MIN) return complet;
  }
  const faible = Math.max(...[", ", "; ", " : ", " — ", " – "].map((s) => net.lastIndexOf(s)));
  const garde = faible >= PHRASE_UTILE_MIN ? faible : net.lastIndexOf(" ");
  return `${retirerFinOrpheline(garde > 0 ? net.slice(0, garde) : net)}.`;
}

interface TextesDeFiche {
  title: string;
  alt: string;
  caption: string | null;
  description: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
}

/**
 * Fiche dont le titre social et les descriptions sont finis. Les balises meta,
 * Open Graph, Twitter, le JSON-LD et le texte visible lisent tous cette copie.
 * Une description absente reprend la légende, sinon l'alt.
 */
export function ficheFinie<T extends TextesDeFiche>(fiche: T): T {
  const repli = finirSurPhrase(fiche.caption || fiche.alt || "");
  const ogTitleEntier = fiche.ogTitle && fiche.ogTitle.length < COUPE_OG_TITRE;
  return {
    ...fiche,
    ogTitle: ogTitleEntier
      ? fiche.ogTitle
      : cleanImageTitle((fiche.ogTitle && fiche.metaTitle) || fiche.title),
    metaDescription: fiche.metaDescription
      ? finirSurPhrase(fiche.metaDescription, COUPE_META_DESCRIPTION)
      : repli,
    ogDescription: fiche.ogDescription
      ? finirSurPhrase(fiche.ogDescription, COUPE_OG_DESCRIPTION)
      : repli,
    description: fiche.description
      ? finirSurPhrase(fiche.description, COUPE_DESCRIPTION)
      : fiche.description,
  };
}
