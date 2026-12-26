/**
 * Doutes remis à la personne qui relit (module pur). Dès qu'un texte existe, la chaîne ne le perd
 * plus : ce qu'elle n'a pas pu corriger ou vérifier est listé, avec la phrase visée, un motif en
 * français simple et le code du critère (B01…B17) que la console sait lire.
 */

import { phrasesDe } from "./reparation-fond";
import type { Correction } from "./roles/commun";
import type { ArticleRedige } from "./roles/redacteur";

// Utilitaires HTML recopiés : ce module sert aussi au dépôt de secours et ne dépend d'aucun rôle.
const sansBalises = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const segmenter = (html: string): string[] => html.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
const sectionsDe = (html: string): string[] =>
  html.split(/(?=<h2[\s>])/i).filter((s) => /^<h2/i.test(s));

/** Sous ce nombre de mots (réponse directe, corps et FAQ), un article est dit incomplet. */
export const MOTS_MIN_COMPLET = 250;

/** Code du problème → critère de la porte le plus proche ; à défaut B16 (relecture adverse). */
const CRITERE_DU_CODE: Readonly<Record<string, string>> = {
  chiffre_hors_dossier: "B02",
  chiffre_sans_source: "B02",
  chiffre_retire: "B02",
  fait_non_source: "B02",
  "affirmation non confirmée": "B02",
  affirmation_a_nuancer: "B02",
  phrase_non_examinee: "B02",
  lien_mort: "B09",
  "lien mort ou détourné": "B09",
  lien_non_autorise: "B09",
  regle_de_marque: "B01",
  doctrine: "B01",
  conseil_faire_seul: "B01",
  etiquette_diagnostic: "B01",
  prix_contraire_pricing: "B03",
  plagiat: "B06",
  texte_cache: "B15",
  html_interdit: "B15",
  html_coupe: "B11",
  texte_incomplet: "B11",
  faq_question_inventee: "B16",
  relu_sans_relecture: "B14",
};

const codeDe = (probleme: string): string => (probleme.split(/\s*:\s*/)[0] ?? probleme).trim();

export function critereDe(c: Pick<Correction, "probleme" | "attendu">): string {
  const code = codeDe(c.probleme);
  if (/^B\d{2}[a-z]?$/.test(code)) return code;
  if (code === "regle_de_marque" && /prix/.test(c.attendu)) return "B03";
  return CRITERE_DU_CODE[code] ?? "B16";
}

const MOTIF_DU_CODE: Readonly<Record<string, string>> = {
  chiffre_hors_dossier: "Chiffre absent des sources du dossier",
  chiffre_sans_source: "Chiffre sans sa source à côté",
  "affirmation non confirmée": "Affirmation que les sources ne confirment pas",
  affirmation_a_nuancer: "Affirmation à nuancer",
  phrase_non_examinee: "Phrase que la vérification n'a pas examinée",
  "lien mort ou détourné": "Lien mort",
  lien_non_autorise: "Lien non prévu",
  regle_de_marque: "Règle de marque non respectée",
  texte_cache: "Texte caché",
  html_interdit: "Code HTML interdit",
  html_coupe: "Texte coupé",
};

export function motifDe(c: Pick<Correction, "probleme" | "attendu">): string {
  const code = codeDe(c.probleme);
  const base = MOTIF_DU_CODE[code];
  if (base !== undefined) return `${base}. ${c.attendu}`.trim();
  const reste = c.probleme.slice(c.probleme.indexOf(":") + 1).trim();
  return `${reste || c.probleme}. ${c.attendu}`.trim();
}

/** Texte d'une section de l'article (« global » : tout l'article). */
function htmlDeSection(a: ArticleRedige, section: Correction["section"]): string[] {
  const faq = a.faq.map((f) => `<p>${f.question}</p><p>${f.answer}</p>`);
  if (section === "directAnswer") return [`<p>${a.directAnswer}</p>`];
  if (section === "faq") return faq;
  if (typeof section === "number") return [sectionsDe(a.bodyHtml)[section] ?? ""];
  return [`<p>${a.directAnswer}</p>`, a.bodyHtml, ...faq];
}

/**
 * Phrase EXACTE visée : celle que la correction cite, sinon la première de sa section que `vise`
 * reconnaît. `undefined` quand le défaut porte sur toute la section.
 */
export function phraseDe(
  c: Correction,
  a: ArticleRedige,
  vise?: (phrase: string) => boolean,
): string | undefined {
  if (c.verification?.affirmation) return c.verification.affirmation;
  const citee = /«\s*([\s\S]+?)\s*»\s*$/.exec(c.probleme)?.[1];
  if (citee !== undefined) return citee;
  if (vise === undefined) return undefined;
  for (const html of htmlDeSection(a, c.section)) {
    for (const seg of segmenter(html)) {
      for (const p of phrasesDe(seg)) {
        const texte = sansBalises(p);
        if (texte !== "" && vise(texte)) return texte;
      }
    }
  }
  return undefined;
}

/** Texte tronqué, très court ou sans fin : motif en français, sinon `null`. */
export function motifIncomplet(a: ArticleRedige): string | null {
  const mots = [a.directAnswer, a.bodyHtml, ...a.faq.map((f) => `${f.question} ${f.answer}`)]
    .map(sansBalises)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  if (mots < MOTS_MIN_COMPLET) return `Texte incomplet : très court (${mots} mots)`;
  const corps = a.bodyHtml.replace(/<!--[\s\S]*?-->/g, "").trim();
  const fin = /<\/(p|ul|ol|table|div|blockquote)>$/i.exec(corps)?.[1]?.toLowerCase();
  if (fin === undefined) return "Texte incomplet : le corps ne finit pas par un bloc fermé";
  if (fin === "p") {
    const dernier = sansBalises(corps.slice(corps.toLowerCase().lastIndexOf("<p")));
    if (!/[.!?…»")\]]$/.test(dernier)) return "Texte incomplet : la dernière phrase est coupée";
  }
  return null;
}
