/**
 * « Corriger un passage » à la main : remplace ou retire un texte exact d'un article à relire, sans
 * modèle. Le passage est cherché dans le texte visible d'UN nœud (jamais à cheval sur une balise),
 * dans un champ (titre, adresse, description, FAQ…) ou dans la description d'une image du texte. La
 * saisie est toujours traitée comme du texte. Les éléments cachés (commentaires, blocs masqués) ne
 * se recopient pas : ils se retirent d'un coup.
 */
import { slugify } from "@/lib/slug";
import {
  evaluerB15,
  MARQUEUR_APPORT,
} from "@/server/content-gen/porte-qualite/criteres/texte-cache";
import { echapper, texteDe } from "@/server/content-gen/porte-qualite/html";
import { porteEtiquetteExemple } from "@/server/content-gen/porte-qualite/criteres/doctrine";
import { contenuDepuisSortie } from "@/server/content-gen/porte-qualite/observation";
import { countWords } from "../shared/meta-length";
import { texteDuCorps } from "../shared/sources-et-chapo";
import { CLE_ADRESSE_CORRIGEE } from "./adresse-finale";

export const ENDROITS = {
  corps: "Texte de l'article",
  title: "Titre",
  slug: "Adresse de la page (slug)",
  alt: "Description d'une image ou d'un lien du texte",
  metaTitle: "Titre pour Google",
  metaTitleRejet: "Titre pour Google écarté",
  metaDescription: "Description",
  directAnswer: "Réponse rapide",
  keyTakeaway: "À retenir",
  faq: "Questions fréquentes",
  expertQuote: "Citation",
  tags: "Mots-clés",
  heroImageAlt: "Description de l'image",
} as const;

export type Endroit = keyof typeof ENDROITS;

export interface OptionsCorrection {
  /** Corrige toutes les occurrences du passage, au lieu d'en exiger une seule. */
  readonly toutes?: boolean;
  /** Retire les commentaires, blocs masqués et attributs cachés du corps ; aucun passage à recopier. */
  readonly retirerCaches?: boolean;
}

export type ResultatCorrection =
  | { ok: true; sortie: Record<string, unknown>; endroit: Endroit; retires?: readonly string[] }
  | { ok: false; message: string };

const plat = (t: string): string => t.replace(/\s+/g, " ").trim();
const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const occurrences = (t: string, cherche: string): number => t.split(cherche).length - 1;

/** Balises, commentaires, script et style : jamais modifiés ni cherchés. Le reste est du texte. */
const HORS_TEXTE = /(<(?:script|style)\b[\s\S]*?<\/(?:script|style)\s*>|<!--[\s\S]*?-->|<[^>]*>)/i;

interface Champ {
  readonly endroit: Endroit;
  readonly texte: string;
  readonly ecrire: (nouveau: string) => void;
}

const faqDeGuide = (s: Record<string, unknown>): Record<string, unknown>[] => {
  const g = s["faqJson"];
  return objet(g) && Array.isArray(g["faq"]) ? g["faq"].filter(objet) : [];
};

/** Les champs hors corps, tels que les contrôles les lisent. `s` est une copie. */
function champsDe(s: Record<string, unknown>): Champ[] {
  const out: Champ[] = [];
  const poser = (endroit: Endroit, porteur: Record<string, unknown>, cle: string) => {
    const v = porteur[cle];
    if (typeof v !== "string") return;
    out.push({ endroit, texte: v, ecrire: (n) => void (porteur[cle] = n) });
  };
  for (const cle of [
    "title",
    "slug",
    "metaTitle",
    "metaTitleRejet",
    "metaDescription",
    "directAnswer",
    "keyTakeaway",
    "heroImageAlt",
  ] as const) {
    poser(cle, s, cle);
  }
  const faq = Array.isArray(s["faq"]) ? s["faq"] : s["faqJson"];
  if (Array.isArray(faq)) {
    for (const item of faq.filter(objet)) {
      poser("faq", item, "question");
      poser("faq", item, "answer");
    }
  } else {
    for (const item of faqDeGuide(s)) {
      poser("faq", item, "q");
      poser("faq", item, "a");
    }
  }
  if (objet(s["expertQuote"])) poser("expertQuote", s["expertQuote"], "text");
  const tags = s["tags"];
  if (Array.isArray(tags)) {
    tags.forEach((t, i) => {
      if (typeof t === "string") {
        out.push({ endroit: "tags", texte: t, ecrire: (n) => void (tags[i] = n) });
      }
    });
  }
  return out;
}

/** Descriptions d'image et infobulles (`alt`, `title`) des balises du corps : lues par les contrôles. */
function champsAttributs(morceaux: string[]): Champ[] {
  const out: Champ[] = [];
  const re = /(\s(?:alt|title)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi;
  morceaux.forEach((m, i) => {
    if (i % 2 === 0 || /^<(?:!--|script|style)/i.test(m)) return;
    [...m.matchAll(re)].forEach((trouve, rang) => {
      out.push({
        endroit: "alt",
        texte: texteDe(trouve[2] ?? trouve[3] ?? ""),
        ecrire: (n) => {
          let vu = 0;
          morceaux[i] = morceaux[i]!.replace(re, (tout, avant: string) =>
            vu++ === rang ? `${avant}"${echapper(n).replace(/"/g, "&quot;")}"` : tout,
          );
        },
      });
    });
  });
  return out;
}

/** Le passage, quels que soient les blancs (espaces, retours à la ligne) entre ses mots. */
const motif = (cherche: string): RegExp =>
  new RegExp(cherche.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"), "g");

const enEchec = (html: string): boolean => {
  const c = contenuDepuisSortie("blog_article", { bodyHtml: html });
  return c !== null && evaluerB15(c).statut === "echec";
};
const masquee = (balise: string): boolean => {
  const c = contenuDepuisSortie("blog_article", { bodyHtml: balise });
  return c !== null && (evaluerB15(c).preuves ?? []).some((p) => p.startsWith("texte invisible"));
};

const BALISES_VIDES = /^(?:img|br|hr|input|meta|link|source|area|col|embed|wbr)$/i;

/** Fin (exclue) de l'élément ouvert en `debut` ; sans fermeture trouvée, la balise seule. */
function finElement(html: string, debut: number, ouvrante: string, nom: string): number {
  const apres = debut + ouvrante.length;
  if (BALISES_VIDES.test(nom) || ouvrante.endsWith("/>")) return apres;
  const re = new RegExp(`<(/?)${nom}(?=[\\s/>])[^>]*>`, "gi");
  re.lastIndex = apres;
  let profondeur = 1;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    profondeur += m[1] ? -1 : m[0].endsWith("/>") ? 0 : 1;
    if (profondeur === 0) return m.index + m[0].length;
  }
  return apres;
}

/**
 * Retire du corps ce que le lecteur ne voit pas : commentaires (marqueurs d'apport gardés), blocs
 * masqués avec leur contenu, scripts et attributs portant une consigne aux modèles.
 */
function retirerElementsCaches(corps: string): { corps: string; retires: string[] } {
  const retires: string[] = [];
  const retirer = (fragment: string): string => {
    retires.push(plat(fragment).slice(0, 200));
    return "";
  };
  let html = corps.replace(/<!--[\s\S]*?-->/g, (c) =>
    c.replace(MARQUEUR_APPORT, "") === "" ? c : retirer(c),
  );
  html = html.replace(/<(script|noscript|template|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (bloc) =>
    enEchec(bloc) ? retirer(bloc) : bloc,
  );
  const ouvrantes = /<([a-z][a-z0-9]*)\b[^>]*>/gi;
  for (let m = ouvrantes.exec(html); m; m = ouvrantes.exec(html)) {
    if (!masquee(m[0])) continue;
    const fin = finElement(html, m.index, m[0], m[1]!);
    retirer(html.slice(m.index, fin));
    html = html.slice(0, m.index) + html.slice(fin);
    ouvrantes.lastIndex = m.index;
  }
  // `alt` et `title` se corrigent à la main (endroit « Description d'une image »).
  html = html.replace(/<[a-z][^>]*>/gi, (balise) =>
    balise.replace(/\s(?!(?:alt|title)\s*=)[a-z][\w:-]*\s*=\s*(?:"[^"]*"|'[^']*')/gi, (attribut) =>
      enEchec(`<p${attribut}>x</p>`) ? retirer(attribut) : attribut,
    ),
  );
  return { corps: html, retires };
}

function poserCorps(s: Record<string, unknown>, corps: string): void {
  const brut = texteDuCorps(corps);
  const mots = countWords(brut);
  s["bodyHtml"] = corps;
  s["bodyText"] = brut;
  s["wordCount"] = mots;
  s["readingTimeMinutes"] = Math.max(1, Math.round(mots / 200));
}

/** Retire les éléments vidés par une suppression (un bloc masqué vide resterait refusé). */
function sansElementsVides(html: string): string {
  const vide =
    /<(p|div|span|li|h[2-6]|strong|em|b|i|u|a|small|mark|blockquote|ul|ol|section)\b[^>]*>\s*<\/\1\s*>/gi;
  let avant: string;
  let apres = html;
  do {
    avant = apres;
    apres = avant.replace(vide, "");
  } while (apres !== avant);
  return apres;
}

export function corrigerPassage(
  sortie: unknown,
  ancien: string,
  nouveau: string,
  endroit?: string,
  options: OptionsCorrection = {},
  /** Adresse réellement publiée (`adresseFinale`) : trouvable même si elle vient du mot-clé. */
  adresse?: string | null,
): ResultatCorrection {
  if (!objet(sortie) || typeof sortie["bodyHtml"] !== "string") {
    return { ok: false, message: "Cet article n'a pas de texte à corriger." };
  }
  if (options.retirerCaches) {
    const s = structuredClone(sortie);
    const { corps, retires } = retirerElementsCaches(s["bodyHtml"] as string);
    if (retires.length === 0) {
      return {
        ok: false,
        message: "Aucun élément caché trouvé dans le texte. Rien n'a été modifié.",
      };
    }
    if (!plat(texteDe(corps))) {
      return {
        ok: false,
        message:
          "Tout le texte est dans un bloc masqué : relancez la génération. Rien n'a été modifié.",
      };
    }
    suivreExemples(s, s["bodyHtml"] as string, (bloc) => retirerElementsCaches(bloc).corps);
    poserCorps(s, corps);
    return { ok: true, sortie: s, endroit: "corps", retires };
  }
  const cherche = plat(ancien);
  if (!cherche) return { ok: false, message: "Recopiez le passage à corriger." };
  const remplacement = nouveau.replace(/\r\n?/g, "\n").trim();
  const re = motif(cherche);
  const s = structuredClone(sortie);
  const morceaux = (s["bodyHtml"] as string).split(HORS_TEXTE);
  // Indices pairs = texte ; impairs = balises (séparateurs capturés).
  const noeuds = morceaux.flatMap((m, i) => {
    if (i % 2 !== 0) return [];
    const texte = texteDe(m);
    return texte.includes(cherche) ? [{ i, texte, n: occurrences(texte, cherche) }] : [];
  });
  const publiee: Champ | null =
    adresse && adresse !== s["slug"] && adresse.match(re)
      ? { endroit: "slug", texte: adresse, ecrire: (n) => void (s["slug"] = n) }
      : null;
  const champs = [
    ...(publiee ? [publiee] : []),
    // Une seule adresse à corriger : celle qui sera publiée passe avant `slug`.
    ...champsDe(s).filter((c) => !publiee || c.endroit !== "slug"),
    ...champsAttributs(morceaux),
  ].filter((c) => c.texte.match(re) !== null);
  const trouves = new Map<Endroit, number>();
  for (const n of noeuds) trouves.set("corps", (trouves.get("corps") ?? 0) + n.n);
  for (const c of champs) {
    trouves.set(c.endroit, (trouves.get(c.endroit) ?? 0) + c.texte.match(re)!.length);
  }

  if (trouves.size === 0) {
    const visible = plat(texteDe((s["bodyHtml"] as string).replace(/<\/?[a-z][^>]*>/gi, "")));
    return {
      ok: false,
      message: visible.includes(cherche)
        ? "Ce passage est coupé par une mise en forme (gras, lien…) : corrigez-le morceau par morceau. Rien n'a été modifié."
        : "Passage introuvable : recopiez-le exactement tel qu'il est écrit. S'il n'est pas visible sur la page, cochez « Retirer les éléments cachés ». Rien n'a été modifié.",
    };
  }
  const choisis = [...trouves].filter(([e]) => !endroit || e === endroit);
  if (choisis.length === 0) {
    return { ok: false, message: "Ce passage n'est pas à cet endroit. Rien n'a été modifié." };
  }
  if (!options.toutes) {
    if (choisis.length > 1) {
      const noms = choisis.map(([e]) => ENDROITS[e]).join(", ");
      return {
        ok: false,
        message: `Ce passage est présent à plusieurs endroits (${noms}). Choisissez l'endroit, ou cochez « Corriger toutes les occurrences ». Rien n'a été modifié.`,
      };
    }
    const combien = choisis[0]![1];
    if (combien > 1) {
      return {
        ok: false,
        message: `Ce passage est présent ${combien} fois : cochez « Corriger toutes les occurrences », ou recopiez un passage plus long. Rien n'a été modifié.`,
      };
    }
  }
  const cibles = new Set(choisis.map(([e]) => e));

  for (const champ of champs) {
    if (!cibles.has(champ.endroit)) continue;
    let neuf = champ.texte.replace(re, () => remplacement);
    if (!remplacement) neuf = neuf.replace(/[ \t]{2,}/g, " ");
    neuf = neuf.trim();
    if (champ.endroit === "slug") neuf = slugify(neuf);
    if (champ.endroit === "title" && !neuf) {
      return { ok: false, message: "Le titre ne peut pas être vide. Rien n'a été modifié." };
    }
    if (champ.endroit === "slug" && !neuf) {
      return {
        ok: false,
        message: "L'adresse de la page ne peut pas être vide. Rien n'a été modifié.",
      };
    }
    champ.ecrire(neuf);
    // Seul endroit qui pose la marque : une adresse choisie par une personne l'emporte sur le mot-clé.
    if (champ.endroit === "slug") s[CLE_ADRESSE_CORRIGEE] = neuf;
  }
  if (cibles.has("faq")) synchroniserFaq(s);

  if (cibles.has("corps") || cibles.has("alt")) {
    const vide = cibles.has("corps") && remplacerTexte(morceaux, cherche, re, remplacement);
    suivreExemples(s, s["bodyHtml"] as string, (bloc) => {
      const parts = bloc.split(HORS_TEXTE);
      if (cibles.has("alt")) remplacerAttributs(parts, re, remplacement);
      const retire = cibles.has("corps") && remplacerTexte(parts, cherche, re, remplacement);
      return retire ? sansElementsVides(parts.join("")) : parts.join("");
    });
    const corps = morceaux.join("");
    poserCorps(s, vide ? sansElementsVides(corps) : corps);
  }
  return { ok: true, sortie: s, endroit: choisis[0]![0] };
}

/**
 * La porte ne reconnaît un exemple inventé que si son bloc conservé (`apportsMarques`, type A) se
 * retrouve à l'identique dans le corps : la même retouche est donc appliquée au bloc. Les bornes de
 * l'exemple restent rejugées ensuite par la porte. Seuls les blocs reconnus et étiquetés AVANT la retouche suivent.
 */
function suivreExemples(
  s: Record<string, unknown>,
  corpsAvant: string,
  retoucher: (bloc: string) => string,
): void {
  const apports = s["apportsMarques"];
  if (!Array.isArray(apports)) return;
  for (const a of apports.filter(objet)) {
    const html = a["html"];
    if (a["type"] !== "A" || typeof html !== "string" || !html.trim()) continue;
    // Un bloc sans étiquette ne suit pas : l'écrire à la main n'en ferait pas un exemple admis.
    if (corpsAvant.includes(html) && porteEtiquetteExemple(html)) a["html"] = retoucher(html);
  }
}

/** Remplace le passage dans les nœuds de texte ; `vide` : un nœud a été entièrement retiré. */
function remplacerTexte(
  morceaux: string[],
  cherche: string,
  re: RegExp,
  remplacement: string,
): boolean {
  let vide = false;
  // Indices pairs = texte ; impairs = balises.
  for (let i = 0; i < morceaux.length; i += 2) {
    const brut = morceaux[i]!;
    const texte = texteDe(brut);
    if (!texte.includes(cherche)) continue;
    const neuf = plat(texte.replace(re, () => remplacement));
    const debut = /^\s*/.exec(brut)![0];
    const fin = /\s*$/.exec(brut)![0];
    morceaux[i] = neuf ? `${debut}${echapper(neuf)}${fin}` : "";
    vide ||= !neuf;
  }
  return vide;
}

/** Les descriptions d'image d'un bloc conservé, corrigées comme celles du corps. */
function remplacerAttributs(morceaux: string[], re: RegExp, remplacement: string): void {
  for (const champ of champsAttributs(morceaux)) {
    if (champ.texte.match(re) === null) continue;
    const neuf = champ.texte.replace(re, () => remplacement);
    champ.ecrire((remplacement ? neuf : neuf.replace(/[ \t]{2,}/g, " ")).trim());
  }
}

/** Le worker publie `faqJson` avant `faq` : la copie suit, sans perdre le plan d'un guide. */
function synchroniserFaq(s: Record<string, unknown>): void {
  const faq = s["faq"];
  const copie = s["faqJson"];
  if (!Array.isArray(faq) || copie === undefined) return;
  if (Array.isArray(copie)) {
    s["faqJson"] = structuredClone(faq);
  } else if (objet(copie)) {
    s["faqJson"] = {
      ...copie,
      faq: faq.filter(objet).map((f) => ({ q: f["question"], a: f["answer"] })),
    };
  }
}
