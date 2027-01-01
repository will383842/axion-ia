/**
 * Contrôle SEO/GEO d'un article rédigé (lot 10). Module PUR : aucune entrée-sortie.
 *
 * Seul le mot-clé absent de la réponse directe est une CORRECTION (réécriture ciblée de la
 * section). Tout le reste est un AVERTISSEMENT : il va au journal, il ne coûte jamais une
 * réécriture et ne fait jamais abandonner le contenu. Aucune correction « global ».
 */
import { texteAffiche } from "./commun";
import { motsSignificatifs, normaliserTitre } from "./structure-hn";
import type { Correction } from "./commun";

export type NiveauSeo = "corriger" | "avertir";

export type CodeSeo =
  | "mot_cle_absent_reponse_directe"
  | "mot_cle_absent_h2"
  | "mot_cle_bourrage"
  | "secondaires_insuffisants"
  | "chiffre_sans_annee"
  | "h2_peu_de_questions"
  | "ni_liste_ni_tableau"
  | "liens_internes_insuffisants"
  | "marque_incomplete"
  | "mot_cle_trop_long";

export interface ConstatSeo {
  readonly code: CodeSeo;
  readonly niveau: NiveauSeo;
  readonly section: number | "directAnswer" | "faq" | null;
  readonly detail: string;
}

export interface EntreeSeo {
  readonly article: {
    readonly directAnswer: string;
    readonly bodyHtml: string;
    readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
  };
  readonly motCle: string;
  readonly requetesSecondaires: ReadonlyArray<string>;
  /** Intitulés des H2 du plan (repli quand le corps n'a pas encore de H2). */
  readonly planH2: ReadonlyArray<string>;
  readonly faits: ReadonlyArray<{ readonly url: string }>;
  /** Seuil de liens internes ; 0 ou absent = contrôle inactif. */
  readonly liensInternesMin?: number;
}

const MOTS_CLE_MAX = 6;
const SECONDAIRES_MIN = 3;
const BOURRAGE_PAR_100_MOTS = 1;
const BOURRAGE_TOTAL_MIN = 6;
const PART_QUESTIONS_MIN = 0.5;

const sansBalises = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Phrase normalisée incluse, OU tous les mots significatifs du mot-clé présents. */
export function presenceMotCle(texte: string, motCle: string): boolean {
  const phrase = normaliserTitre(motCle);
  if (phrase === "") return false;
  const norme = normaliserTitre(texte);
  if ((" " + norme + " ").includes(" " + phrase + " ")) return true;
  const cle = new Set(motsSignificatifs(motCle));
  if (cle.size === 0) return false;
  const presents = new Set(motsSignificatifs(texte));
  return [...cle].every((m) => presents.has(m));
}

/** Occurrences de la phrase exacte (normalisée, mots entiers, sans chevauchement). */
export function occurrencesExactes(texte: string, motCle: string): number {
  const phrase = normaliserTitre(motCle);
  if (phrase === "") return 0;
  const norme = " " + normaliserTitre(texte) + " ";
  const cible = " " + phrase + " ";
  let n = 0;
  let i = norme.indexOf(cible);
  while (i !== -1) {
    n += 1;
    i = norme.indexOf(cible, i + cible.length - 1);
  }
  return n;
}

function h2Du(html: string): string[] {
  return [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => sansBalises(m[1] ?? ""));
}

/** Index de section (0 = premier H2) de chaque paragraphe du corps. */
function paragraphes(html: string): Array<{ section: number | null; html: string }> {
  const out: Array<{ section: number | null; html: string }> = [];
  const re = /<h2\b|<p\b[^>]*>[\s\S]*?<\/p>/gi;
  let section = -1;
  for (const m of html.matchAll(re)) {
    if (m[0].toLowerCase().startsWith("<h2")) section += 1;
    else out.push({ section: section >= 0 ? section : null, html: m[0] });
  }
  return out;
}

export function controlerSeo(e: EntreeSeo): ConstatSeo[] {
  const { article } = e;
  const motsCle = motsSignificatifs(e.motCle);
  if (motsCle.length > MOTS_CLE_MAX) {
    return [
      {
        code: "mot_cle_trop_long",
        niveau: "avertir",
        section: null,
        detail: `${motsCle.length} mots significatifs (> ${MOTS_CLE_MAX}) : contrôle SEO du mot-clé ignoré`,
      },
    ];
  }
  const constats: ConstatSeo[] = [];
  const corpsTexte = sansBalises(article.bodyHtml);
  const faqTexte = article.faq.map((f) => `${f.question} ${f.answer}`).join(" ");
  const toutTexte = `${texteAffiche(article.directAnswer)} ${corpsTexte} ${texteAffiche(faqTexte)}`;

  if (!presenceMotCle(sansBalises(article.directAnswer), e.motCle)) {
    constats.push({
      code: "mot_cle_absent_reponse_directe",
      niveau: "corriger",
      section: "directAnswer",
      detail: `Le mot-clé « ${e.motCle} » doit figurer dans la réponse directe`,
    });
  }

  const h2 = h2Du(article.bodyHtml);
  const titres = h2.length > 0 ? h2 : e.planH2.map((t) => t ?? "");
  if (titres.length > 0 && !titres.some((t) => presenceMotCle(t, e.motCle))) {
    constats.push({
      code: "mot_cle_absent_h2",
      niveau: "avertir",
      section: null,
      detail: `Aucun H2 ne contient le mot-clé « ${e.motCle} »`,
    });
  }

  const total = occurrencesExactes(toutTexte, e.motCle);
  const nbMots = toutTexte.split(/\s+/).filter(Boolean).length;
  if (total > BOURRAGE_TOTAL_MIN && nbMots > 0 && (total / nbMots) * 100 > BOURRAGE_PAR_100_MOTS) {
    constats.push({
      code: "mot_cle_bourrage",
      niveau: "avertir",
      section: null,
      detail: `${total} occurrences exactes du mot-clé pour ${nbMots} mots`,
    });
  }

  if (e.requetesSecondaires.length > 0) {
    const attendu = Math.min(SECONDAIRES_MIN, e.requetesSecondaires.length);
    const presentes = e.requetesSecondaires.filter((q) => presenceMotCle(toutTexte, q)).length;
    if (presentes < attendu) {
      constats.push({
        code: "secondaires_insuffisants",
        niveau: "avertir",
        section: null,
        detail: `${presentes} requête(s) secondaire(s) présente(s) sur ${attendu} attendues`,
      });
    }
  }

  // GEO : avertissements seulement.
  const urlsFaits = e.faits.map((f) => f.url).filter((u) => u !== "");
  for (const p of paragraphes(article.bodyHtml)) {
    const cite = urlsFaits.some((u) => p.html.includes(u));
    if (cite && /\d/.test(sansBalises(p.html)) && !/\b20\d{2}\b/.test(sansBalises(p.html))) {
      constats.push({
        code: "chiffre_sans_annee",
        niveau: "avertir",
        section: p.section,
        detail: "Paragraphe chiffré citant une source, sans année (20xx)",
      });
    }
  }

  if (h2.length > 0) {
    const questions = h2.filter((t) => t.trim().endsWith("?")).length;
    if (questions / h2.length < PART_QUESTIONS_MIN) {
      constats.push({
        code: "h2_peu_de_questions",
        niveau: "avertir",
        section: null,
        detail: `${questions} H2 en question sur ${h2.length} (< 50 %)`,
      });
    }
  }

  if (!/<(ul|ol|table)\b/i.test(article.bodyHtml)) {
    constats.push({
      code: "ni_liste_ni_tableau",
      niveau: "avertir",
      section: null,
      detail: "Ni liste ni tableau dans le corps",
    });
  }

  const min = e.liensInternesMin ?? 0;
  if (min > 0) {
    const liens = [...article.bodyHtml.matchAll(/href\s*=\s*["']?([^"'\s>]+)/gi)].filter((m) =>
      /^\/(?!\/)|^https?:\/\/(www\.)?axion-ia\.com/i.test(m[1] ?? ""),
    ).length;
    if (liens < min) {
      constats.push({
        code: "liens_internes_insuffisants",
        niveau: "avertir",
        section: null,
        detail: `${liens} lien(s) interne(s) pour ${min} attendus`,
      });
    }
  }

  if (
    new RegExp(MARQUE.source, "i").test(
      textesDe(article.directAnswer + " " + article.bodyHtml + " " + faqTexte),
    )
  ) {
    constats.push({
      code: "marque_incomplete",
      niveau: "avertir",
      section: null,
      detail: "Nom de marque sans « .com » (normalisé en Axion-IA.com)",
    });
  }

  return constats;
}

/** Texte hors balises ET hors attributs (un href « axion-ia » n'est pas une faute de marque). */
function textesDe(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((s, i, tous) => ({ s, code: dansCode(tous, i) }))
    .filter(({ s, code }) => !s.startsWith("<") && !code)
    .map(({ s }) => s)
    .join(" ");
}

/** Vrai si le segment d'index `i` est entre <code>/<pre> ouvrants et fermants (exemples de code). */
function dansCode(segments: ReadonlyArray<string>, i: number): boolean {
  let profondeur = 0;
  for (let k = 0; k < i; k++) {
    const m = /^<(\/?)(code|pre)\b/i.exec(segments[k]!);
    if (m === null) continue;
    profondeur += m[1] === "/" ? -1 : 1;
    if (profondeur < 0) profondeur = 0;
  }
  return profondeur > 0;
}

/** Seules les corrections ciblées (section connue) : jamais de « global ». */
export function versCorrections(constats: ReadonlyArray<ConstatSeo>): Correction[] {
  const out: Correction[] = [];
  for (const c of constats) {
    if (c.niveau !== "corriger" || c.section === null) continue;
    out.push({ section: c.section, probleme: c.code, attendu: c.detail });
  }
  return out;
}

/** Ni « .com », ni suite de domaine (« .fr »), ni suffixe (« -pro », « IAx ») : un point final reste une marque. */
const MARQUE = /\bAxion[\s-]?IA\b(?![\w-]|\.\w)/gi;

/** « Axion IA » / « Axion-IA » → « Axion-IA.com » dans les nœuds texte seulement. Idempotent. */
export function normaliserMarque(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((s, i, tous) =>
      s.startsWith("<") || dansCode(tous, i) ? s : s.replace(MARQUE, "Axion-IA.com"),
    )
    .join("");
}
