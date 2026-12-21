/**
 * C44 : gestes mécaniques de forme posés par le code, sans appel modèle et sans ajouter ni fait, ni
 * chiffre, ni nom. Fonction pure. Chaque geste rend sa trace (nom court) ; ce qui n'est pas réparable
 * reste tel quel et finit en avertissement.
 *
 *  - méta-description au-dessus de 160 caractères : coupée proprement (fin de phrase, sinon fin de mot) ;
 *  - H1 resté dans le corps : retiré (le titre de la page est posé ailleurs) ;
 *  - résidus markdown dans le corps HTML (`**gras**`, `## titre` en tête de ligne) : retirés ;
 *  - plus de 8 H2 : les H2 au-delà du huitième deviennent des H3 (aucun contenu coupé).
 */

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
    corps = corps
      .replace(/\*\*([^*\n<]+)\*\*/g, "$1")
      .replace(/^[ \t]*#{1,6}[ \t]+(?=\S)/gm, "");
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

  if (reparations.length === 0) return { ...entree, reparations };
  return {
    article: { ...entree.article, bodyHtml: corps },
    metaDescription: meta,
    reparations,
  };
}
