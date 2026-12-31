/**
 * C44 : gestes mécaniques de forme posés par le code, sans appel modèle et sans ajouter ni fait, ni
 * chiffre, ni nom. Fonction pure. Chaque geste rend sa trace (nom court) ; ce qui n'est pas réparable
 * reste tel quel et finit en avertissement.
 *
 *  - méta-description au-dessus de 160 caractères : coupée proprement (fin de phrase, sinon fin de mot) ;
 *  - H1 resté dans le corps : retiré (le titre de la page est posé ailleurs) ;
 *  - résidus markdown dans le corps HTML (`**gras**`, `## titre` en tête de ligne) : retirés ;
 *  - plus de 8 H2 : les H2 au-delà du huitième deviennent des H3 (aucun contenu coupé) ;
 *  - phrase de coulisses (« Notre dossier n'en cite pas… ») sans nombre ni lien : retirée ;
 *  - même lien interne deux fois dans le corps : le premier reste, les suivants deviennent du texte
 *    (jamais un lien d'appel à l'action).
 */

import { phrasesDe } from "../reparation-fond";
import { estLienAppelAction } from "../roles/commun";
import { normaliserLienInterne } from "../roles/pages-reelles";
import type { ArticleRedige } from "../roles/redacteur";

export const META_DESCRIPTION_MAX = 160;
export const H2_MAX = 8;

export function couperMetaDescription(meta: string, max = META_DESCRIPTION_MAX): string {
  const m = meta.trim();
  if (m.length <= max) return m;
  const fenetre = m.slice(0, max);
  // Dernière fin de phrase dans la seconde moitié de la fenêtre, sinon dernier mot entier.
  const phrase = Math.max(
    fenetre.lastIndexOf(". "),
    fenetre.lastIndexOf("! "),
    fenetre.lastIndexOf("? "),
  );
  if (phrase >= max / 2) return fenetre.slice(0, phrase + 1).trim();
  if (/[.!?]$/.test(fenetre)) return fenetre.trim();
  const mot = fenetre.lastIndexOf(" ");
  const coupe = (mot > max / 2 ? fenetre.slice(0, mot) : fenetre).replace(/[\s,;:(–—-]+$/, "");
  return `${coupe}…`.length <= max ? `${coupe}…` : coupe;
}

export interface EntreeMecanique {
  readonly article: ArticleRedige;
  readonly metaDescription: string;
}
export interface SortieMecanique extends EntreeMecanique {
  readonly reparations: string[];
}

/**
 * « Notre dossier » ou « dossier de preuves / de sources » … « ne cite, ne donne ou ne dit pas » : le
 * lecteur n'en sait rien. « Le dossier » seul, ou le dossier d'autre chose, peut être le sien.
 */
const COULISSES =
  /(?<![\p{L}])(?:notre\s+dossier(?!\s+(?:de\s|du\s|des\s|d['’])(?!\s*(?:preuves?|sources?)(?![\p{L}])))|dossier\s+des?\s+(?:preuves?|sources?))(?![\p{L}])[^.!?]*?(?<![\p{L}])n(?:e\s+|['’])[^.!?]{0,20}?(?<![\p{L}])(?:cite|donne|dit)(?![\p{L}])/iu;
const NOUS = /(?<![\p{L}])(?:nous|notre|nos)(?![\p{L}])/iu;

function estPhraseInterne(phrase: string): boolean {
  const t = phrase.replace(/&nbsp;/g, " ");
  const ouvrantes = t.match(/<(?!\/)[a-z][^<>]*(?<!\/)>/gi)?.length ?? 0;
  const fermantes = t.match(/<\/[a-z][^<>]*>/gi)?.length ?? 0;
  return (
    // Balises équilibrées : retirer la phrase ne casse pas le HTML.
    ouvrantes === fermantes &&
    !/<a[\s>]|https?:|\p{N}/iu.test(t) &&
    COULISSES.test(t) &&
    NOUS.test(t)
  );
}

/** Le texte sans ses phrases de coulisses ; inchangé s'il n'en resterait rien. */
function sansPhrasesInternes(texte: string): string {
  const toutes = phrasesDe(texte);
  const gardees = toutes.filter((p) => !estPhraseInterne(p));
  return gardees.length === 0 || gardees.length === toutes.length ? texte : gardees.join(" ");
}

const ANCRE = /<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi;

/** La même adresse interne une seule fois en lien ; son texte reste partout. */
function sansLiensRepetes(corps: string): string {
  const vus = new Set<string>();
  return corps.replace(ANCRE, (tout, _guillemet: string, href: string, texte: string) => {
    const chemin = normaliserLienInterne(href);
    if (chemin === null || estLienAppelAction(chemin)) return tout;
    // Deux ancres différentes d'une page sont deux adresses.
    const adresse = chemin + (/#.*$/.exec(href)?.[0] ?? "");
    if (vus.has(adresse)) return texte;
    vus.add(adresse);
    return tout;
  });
}

export function reparerMecaniquement(entree: EntreeMecanique): SortieMecanique {
  const reparations: string[] = [];
  let corps = entree.article.bodyHtml;
  let meta = entree.metaDescription;

  if (meta.length > META_DESCRIPTION_MAX) {
    meta = couperMetaDescription(meta);
    reparations.push("meta_description_coupee");
  }
  if (/<h1[\s>]/i.test(corps)) {
    corps = corps.replace(/<h1\b[^>]*>[\s\S]*?<\/h1\s*>/gi, "");
    reparations.push("h1_dans_le_corps_retire");
  }
  if (/\*\*[^*\n<]+\*\*|^\s*#{1,6}\s+\S/m.test(corps)) {
    corps = corps.replace(/\*\*([^*\n<]+)\*\*/g, "$1").replace(/^[ \t]*#{1,6}[ \t]+(?=\S)/gm, "");
    reparations.push("residus_markdown_retires");
  }
  let n = 0;
  let trop = false;
  corps = corps.replace(/<(\/?)h2\b([^>]*)>/gi, (tout, fermant: string, attrs: string) => {
    if (fermant === "") n += 1;
    if (n <= H2_MAX) return tout;
    trop = true;
    return `<${fermant}h3${fermant ? "" : attrs}>`;
  });
  if (trop) reparations.push("h2_en_trop_passes_en_h3");

  const uniques = sansLiensRepetes(corps);
  if (uniques !== corps) {
    corps = uniques;
    reparations.push("lien_interne_repete_retire");
  }

  const avantCoulisses = corps;
  corps = corps.replace(
    /(<(p|li)(?=[\s>])[^>]*>)([\s\S]*?)(<\/\2>)/gi,
    (_, ouvre: string, _nom, dedans: string, ferme: string) =>
      `${ouvre}${sansPhrasesInternes(dedans)}${ferme}`,
  );
  const directAnswer = sansPhrasesInternes(entree.article.directAnswer);
  const faq = entree.article.faq.map((f) => ({ ...f, answer: sansPhrasesInternes(f.answer) }));
  if (
    corps !== avantCoulisses ||
    directAnswer !== entree.article.directAnswer ||
    faq.some((f, i) => f.answer !== entree.article.faq[i]!.answer)
  ) {
    reparations.push("phrase_interne_retiree");
  }

  if (reparations.length === 0) return { ...entree, reparations };
  return {
    article: { ...entree.article, directAnswer, bodyHtml: corps, faq },
    metaDescription: meta,
    reparations,
  };
}
