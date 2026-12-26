/**
 * « Corriger un passage » à la main : remplace ou retire un texte exact d'un article à relire, sans
 * modèle. Le passage est cherché dans le texte visible d'UN nœud (jamais à cheval sur une balise) ou
 * dans un champ (titre, description, FAQ…). La saisie est toujours traitée comme du texte.
 */
import { echapper, texteDe } from "@/server/content-gen/porte-qualite/html";
import { countWords } from "../shared/meta-length";
import { texteDuCorps } from "../shared/sources-et-chapo";

export const ENDROITS = {
  corps: "Texte de l'article",
  title: "Titre",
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

export type ResultatCorrection =
  { ok: true; sortie: Record<string, unknown>; endroit: Endroit } | { ok: false; message: string };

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

/** Les champs hors corps, tels que les contrôles les lisent. `s` est une copie. */
function champsDe(s: Record<string, unknown>): Champ[] {
  const out: Champ[] = [];
  const poser = (endroit: Endroit, porteur: Record<string, unknown>, cle: string) => {
    const v = porteur[cle];
    if (typeof v !== "string") return;
    out.push({ endroit, texte: plat(v), ecrire: (n) => void (porteur[cle] = n) });
  };
  for (const cle of [
    "title",
    "metaTitle",
    "metaTitleRejet",
    "metaDescription",
    "directAnswer",
    "keyTakeaway",
    "heroImageAlt",
  ] as const) {
    poser(cle, s, cle);
  }
  for (const item of Array.isArray(s["faq"] ?? s["faqJson"])
    ? ((s["faq"] ?? s["faqJson"]) as unknown[])
    : []) {
    if (!objet(item)) continue;
    poser("faq", item, "question");
    poser("faq", item, "answer");
  }
  if (objet(s["expertQuote"])) poser("expertQuote", s["expertQuote"], "text");
  const tags = s["tags"];
  if (Array.isArray(tags)) {
    tags.forEach((t, i) => {
      if (typeof t === "string") {
        out.push({ endroit: "tags", texte: plat(t), ecrire: (n) => void (tags[i] = n) });
      }
    });
  }
  return out;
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
): ResultatCorrection {
  if (!objet(sortie) || typeof sortie["bodyHtml"] !== "string") {
    return { ok: false, message: "Cet article n'a pas de texte à corriger." };
  }
  const cherche = plat(ancien);
  if (!cherche) return { ok: false, message: "Recopiez le passage à corriger." };
  const remplacement = plat(nouveau);
  const s = structuredClone(sortie);
  const morceaux = (s["bodyHtml"] as string).split(HORS_TEXTE);
  // Indices pairs = texte ; impairs = balises (séparateurs capturés).
  const noeuds = morceaux.flatMap((m, i) => {
    if (i % 2 !== 0) return [];
    const texte = texteDe(m);
    return texte.includes(cherche) ? [{ i, texte, n: occurrences(texte, cherche) }] : [];
  });
  const champs = champsDe(s).filter((c) => c.texte.includes(cherche));
  const trouves = new Map<Endroit, number>();
  for (const n of noeuds) trouves.set("corps", (trouves.get("corps") ?? 0) + n.n);
  for (const c of champs) {
    trouves.set(c.endroit, (trouves.get(c.endroit) ?? 0) + occurrences(c.texte, cherche));
  }

  if (trouves.size === 0) {
    const visible = plat(texteDe((s["bodyHtml"] as string).replace(/<\/?[a-z][^>]*>/gi, "")));
    return {
      ok: false,
      message: visible.includes(cherche)
        ? "Ce passage est coupé par une mise en forme (gras, lien…) : corrigez-le morceau par morceau. Rien n'a été modifié."
        : "Passage introuvable : recopiez-le exactement tel qu'il est écrit. Rien n'a été modifié.",
    };
  }
  const choisis = [...trouves].filter(([e]) => !endroit || e === endroit);
  if (choisis.length === 0) {
    return { ok: false, message: "Ce passage n'est pas à cet endroit. Rien n'a été modifié." };
  }
  if (choisis.length > 1) {
    const noms = choisis.map(([e]) => ENDROITS[e]).join(", ");
    return {
      ok: false,
      message: `Ce passage est présent à plusieurs endroits (${noms}). Choisissez l'endroit. Rien n'a été modifié.`,
    };
  }
  const [cible, combien] = choisis[0]!;
  if (combien > 1) {
    return {
      ok: false,
      message: `Ce passage est présent ${combien} fois : recopiez un passage plus long. Rien n'a été modifié.`,
    };
  }
  const remplacer = (texte: string): string => plat(texte.replace(cherche, () => remplacement));

  if (cible !== "corps") {
    const champ = champs.find((c) => c.endroit === cible)!;
    const neuf = remplacer(champ.texte);
    if (cible === "title" && !neuf) {
      return { ok: false, message: "Le titre ne peut pas être vide. Rien n'a été modifié." };
    }
    champ.ecrire(neuf);
    // Le worker publie `faqJson` avant `faq` : les deux copies restent identiques.
    if (cible === "faq" && s["faq"] !== undefined && s["faqJson"] !== undefined) {
      s["faqJson"] = structuredClone(s["faq"]);
    }
  } else {
    const { i, texte } = noeuds[0]!;
    const brut = morceaux[i]!;
    const neuf = texte.replace(cherche, () => remplacement).trim();
    const debut = /^\s*/.exec(brut)![0];
    const fin = /\s*$/.exec(brut)![0];
    morceaux[i] = neuf ? `${debut}${echapper(neuf)}${fin}` : "";
    const corps = neuf ? morceaux.join("") : sansElementsVides(morceaux.join(""));
    const brutTexte = texteDuCorps(corps);
    const mots = countWords(brutTexte);
    s["bodyHtml"] = corps;
    s["bodyText"] = brutTexte;
    s["wordCount"] = mots;
    s["readingTimeMinutes"] = Math.max(1, Math.round(mots / 200));
  }
  return { ok: true, sortie: s, endroit: cible };
}
