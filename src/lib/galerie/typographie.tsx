import type { ReactNode } from "react";

/**
 * Finitions d'AFFICHAGE des textes de la galerie (rien n'est écrit en base).
 */

/** Espace insécable avant « ? ! : ; » et dans les guillemets : jamais un signe seul en début de ligne. */
export function insecables(texte: string): string {
  return texte.replace(/ (?=[?!:;»])/g, "\u00a0").replace(/« /g, "«\u00a0");
}

/** « Axion-IA » ou « Axion IA » sans « .com ». La raison sociale « Axion IA SAS » (charte § 0) n'est jamais touchée. */
const MARQUE_SEULE = /Axion[ -]IA(?![\w-]|\s?\.com|\s+SAS\b)/g;
/** Suffixe de gabarit (« … | Axion-IA ») : retiré ailleurs (`cleanImageTitle`), donc laissé tel quel ici. */
const SUFFIXE = /\s(?:\||—|–|-|·)\s*Axion-IA\s*$/;

/**
 * Règle d'or de la charte (§ 0) : « Axion-IA.com », jamais « Axion-IA » seul. Exception : un texte qui décrit un logo
 * « sans .com » dit alors exactement ce que l'on voit.
 */
export function marqueEntiere(texte: string): string {
  if (SUFFIXE.test(texte) || /sans\s+(?:le\s+)?(?:«\s?)?\.com/i.test(texte)) return texte;
  return texte.replace(MARQUE_SEULE, "Axion-IA.com");
}

interface TextesMarques {
  title: string;
  alt: string;
  caption: string | null;
  description: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  aiSummary?: string | null;
}

/** Un titre est coupé à 60 signes plus loin : on ne l'allonge que s'il tient encore entier. */
const TITRE_MAX = 60;

/** Fiche dont tous les textes affichés portent la marque entière. Le texte lu DANS l'image n'est pas touché. */
export function ficheMarquee<T extends TextesMarques>(fiche: T): T {
  const v = <V extends string | null | undefined>(t: V) => (t ? marqueEntiere(t) : t) as V;
  const titre = <V extends string | null>(t: V) => {
    const long = v(t);
    return long && long.length > TITRE_MAX ? t : long;
  };
  return {
    ...fiche,
    title: titre(fiche.title),
    metaTitle: titre(fiche.metaTitle),
    ogTitle: titre(fiche.ogTitle),
    alt: v(fiche.alt),
    caption: v(fiche.caption),
    description: v(fiche.description),
    metaDescription: v(fiche.metaDescription),
    ogDescription: v(fiche.ogDescription),
    ...(fiche.aiSummary ? { aiSummary: v(fiche.aiSummary) } : {}),
  };
}

/** Texte aux espaces insécables, coupé là où un morceau (nom de la marque, « start-up », « rendez-vous ») ne doit jamais l'être.
 * Le morceau emporte le signe qui le suit (« : ; ? ! » avec son espace insécable) : en `inline-block` (vignettes), le
 * navigateur peut couper juste après lui, et le signe commencerait la ligne. */
export function decouperInsecables(texte: string): Array<{ texte: string; insecable: boolean }> {
  return insecables(texte)
    .split(/((?:Axion-IA(?:\.com)?[,.)]?|start-up|[Rr]endez-vous)(?:\u00a0[:;?!»])?)/)
    .map((m, i) => ({ texte: m, insecable: i % 2 === 1 }));
}

/** Texte prêt à afficher : espaces insécables, et nom de la marque (ou « start-up », « rendez-vous ») jamais coupé en fin de ligne (charte § 0). */
export function texteFini(texte: string): ReactNode {
  return decouperInsecables(texte).map((m, i) =>
    m.insecable ? (
      <span className="nw" key={i}>
        {m.texte}
      </span>
    ) : (
      m.texte
    ),
  );
}

/**
 * Titre coupé en deux pour le mot d'accent (charte § 7 : un mot par titre, en italique) : le dernier mot, sans sa
 * ponctuation. Pas d'accent sur la marque, un sigle, un chiffre ou un titre de deux mots.
 */
export function motAccent(titre: string): { avant: string; accent: string; apres: string } {
  const m = /^(.*\s(?:[dlnsj]['’])?)([\p{L}-]{3,})(\s?[?!.…»]*)$/u.exec(titre.trim());
  const accent = m?.[2] ?? "";
  if (
    !m ||
    !m[1]!.trim().includes(" ") ||
    /^Axion/i.test(accent) ||
    accent === accent.toUpperCase()
  )
    return { avant: titre, accent: "", apres: "" };
  return { avant: m[1]!, accent, apres: m[3]! };
}
