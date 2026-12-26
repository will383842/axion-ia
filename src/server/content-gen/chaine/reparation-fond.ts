/**
 * C44 : réparation MÉCANIQUE d'un article au plafond de réécritures (module pur, aucun appel de modèle).
 *
 * Elle ne fait que RETIRER : la phrase entière qui porte un chiffre signalé (`chiffre_hors_dossier`,
 * `chiffre_sans_source`), ou la balise d'un lien signalé (`lien_non_autorise`), texte gardé seulement si
 * la phrase ne porte ni chiffre, ni attribution, ni renvoi (sinon la phrase part). Après une phrase
 * retirée, la suivante du même bloc part aussi si elle la reprend (« Ce chiffre », « Cela »…), de proche
 * en proche. Aucun fait, chiffre, source ou lien n'est ajouté ou modifié. Les autres défauts de fond
 * bloquent toujours.
 *
 * Elle renonce (et l'abandon reste celui d'avant) si : un autre défaut de fond est présent ; plus de
 * `PART_MAX_MOTS_RETIRES` des mots partiraient ; une phrase à retirer coupe une balise ; le chiffre est
 * dans un intertitre ou un tableau ; un paragraphe, la réponse directe ou une réponse de FAQ deviendrait
 * vide (une question de FAQ entière peut partir si le minimum reste tenu) ; ou la même analyse
 * (`analyserArticle`) trouve encore un défaut de fond après les retraits.
 */

import { motifsAutorite } from "../fact-check/autorites-sans-source";
import { baliseEquilibree } from "../quality/faits-avant-publication";
import { estCorrectionGrave, hrefsDe, type Correction } from "./roles/commun";
import { marquerBlocsHypotheses, nombresDe } from "./roles/nombres";
import {
  analyserArticle,
  creerControleChiffres,
  creerControleLiens,
  decouperSections,
  sansBalises,
  segmenter,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { compterMotsContenu } from "./roles/structure-hn";

export const PART_MAX_MOTS_RETIRES = 0.2;
/** Minimum de la porte (G2, `SEUILS_GEO.faqMin`) ; gabarit FAQ : `QUESTIONS_FAQ_MIN`. Verrouillés par test. */
export const FAQ_MIN_APRES_RETRAIT = 5;
export const FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ = 6;

export const CODES_REPARABLES: ReadonlySet<string> = new Set([
  "chiffre_hors_dossier",
  "chiffre_sans_source",
  "lien_non_autorise",
]);

export interface Retrait {
  readonly section: Correction["section"];
  readonly motif: string;
  /** `phrase` : texte de la phrase (ou de la question) retirée ; `lien` : adresse de la balise enlevée. */
  readonly nature: "phrase" | "lien";
  readonly texte: string;
}

export type ResultatReparationFond =
  | {
      readonly ok: true;
      readonly article: ArticleRedige;
      readonly retraits: ReadonlyArray<Retrait>;
      /** Résultat de la même analyse sur l'article réparé : plus aucun défaut de fond. */
      readonly problemes: ReadonlyArray<Correction>;
    }
  | { readonly ok: false; readonly raison: string };

class Renoncer extends Error {}

const ABREVIATION = /(?:^|[\s(«"'’>])(?:art|M|MM|Mme|Dr|p|pp|cf|env|n|St|vol|éd|min|max)\.$/u;

/** Phrases d'un fragment (HTML gardé). Une abréviation courante ne termine pas une phrase. */
function phrases(contenu: string): string[] {
  const morceaux = contenu.split(/(?<=[.!?…])\s+(?=(?:<[^>]+>)*[«"(]?\s?[\p{Lu}\p{Nd}])/u);
  const sortie: string[] = [];
  for (const m of morceaux) {
    const avant = sortie[sortie.length - 1];
    if (avant !== undefined && ABREVIATION.test(avant)) sortie[sortie.length - 1] = `${avant} ${m}`;
    else sortie.push(m);
  }
  return sortie;
}

const ATTRIBUTION =
  /(?<![\p{L}])(?:selon|d['’]après|études?|enquêtes?|sondages?|rapports?|baromètres?|publié\p{L}* par|observe\p{L}*|estime\p{L}*|révèle\p{L}*|indique\p{L}*|souligne\p{L}*|montr\p{L}*|confirm\p{L}*|constat\p{L}*|rappel\p{L}*|recommand\p{L}*|instituts?|observatoires?|cabinets?|chercheu(?:rs?|ses?)|expert(?:e|es|s)?|source)(?![\p{L}])/iu;
/** Renvoi vers une page ou une source : sans le lien, la phrase annoncerait ce qui n'est plus là. */
const RENVOI =
  /(?<![\p{L}\p{N}])(?:voir|voyez|consultez|consulter|lisez|lire|découvrez|cliquez|retrouvez|rendez-vous\s+sur|ici|ci-dessous|ci-dessus|ci-contre|ce\s+lien|cette\s+page|ce\s+guide|cet\s+article|cette\s+étude|ce\s+rapport|notre\s+page|notre\s+guide|notre\s+article|en\s+savoir\s+plus)(?![\p{L}\p{N}])/iu;
/** Début de phrase qui reprend la précédente (testé sur le texte sans balises). */
const REPRISE =
  /^[«"“(\s]*(?:ce\s+chiffre|ces\s+chiffres|cette\s+part|cette\s+proportion|ce\s+taux|ce\s+résultat|cet\s+écart|cette\s+hausse|cette\s+baisse|cela|ceci|c(?:['’]|&apos;)\s*est|ce\s+qui|soit|autrement\s+dit|en\s+d(?:['’]|&apos;)\s*autres\s+termes|ainsi|donc|par\s+conséquent|à\s+l(?:['’]|&apos;)\s*inverse|en\s+revanche)(?![\p{L}\p{N}])/iu;
/** Sigle d'organisme (INSEE, CNIL, OCDE…). */
const SIGLE = /(?<![\p{L}\p{N}-])(?!TPE|PME|ETI|FAQ|RGPD)\p{Lu}{3,}(?![\p{L}\p{N}-])/u;

/** Dans le doute : attribution (la phrase part, rien n'est gardé à tort). */
function attribueAUnOrganisme(e: EntreeRedaction, texte: string, ancres: string[]): boolean {
  if (motifsAutorite(texte).length > 0 || ATTRIBUTION.test(texte) || SIGLE.test(texte)) return true;
  const bas = texte.toLowerCase();
  if (e.faits.some((f) => f.editeur && bas.includes(f.editeur.toLowerCase()))) return true;
  // Le texte du lien nomme quelqu'un (majuscule hors début de phrase) : un organisme possible.
  return ancres.some((a) => {
    const i = texte.indexOf(a);
    return /\p{Lu}/u.test(i === 0 ? a.slice(1) : a);
  });
}

const LIEN = /<a(?=[\s>])[^>]*>([\s\S]*?)<\/a>/gi;

interface Contexte {
  readonly e: EntreeRedaction;
  readonly chiffres: ReturnType<typeof creerControleChiffres>;
  readonly lienPermis: (href: string) => boolean;
  readonly retraits: Retrait[];
}

/**
 * Nettoie un fragment de texte suivi (contenu d'un `<p>` ou d'un `<li>`, réponse directe, réponse de
 * FAQ). `html` / `citation` : ce que le contrat de faits attend (voir `creerControleChiffres`).
 */
function nettoyer(
  x: Contexte,
  contenu: string,
  section: Correction["section"],
  html: string | null,
  citation: string,
): string {
  const gardees: string[] = [];
  let change = false;
  // Contexte du contrôle : le texte du bloc entier, comme dans `analyserArticle`.
  const contexte = html === null ? citation : sansBalises(html);
  let precedenteRetiree = false;
  for (const phrase of phrases(contenu)) {
    const texte = sansBalises(phrase);
    const chiffres = x.chiffres(texte, html, contexte);
    const mauvais = hrefsDe(phrase).filter((h) => !x.lienPermis(h));
    const reprise = precedenteRetiree && REPRISE.test(texte);
    precedenteRetiree = false;
    if (chiffres.length === 0 && mauvais.length === 0 && !reprise) {
      gardees.push(phrase);
      continue;
    }
    if (mauvais.includes("#balise-illisible")) throw new Renoncer("balise de lien illisible");
    change = true;
    if (chiffres.length === 0 && !reprise) {
      const ancres: string[] = [];
      const hrefsRetires: string[] = [];
      const sansLien = phrase.replace(LIEN, (balise: string, interieur: string) => {
        const ouvrante = balise.slice(0, balise.indexOf(">") + 1);
        const hrefs = hrefsDe(ouvrante);
        if (hrefs.every((h) => x.lienPermis(h))) return balise;
        ancres.push(sansBalises(interieur));
        hrefsRetires.push(...hrefs);
        return interieur;
      });
      const aChiffre = /\p{Nd}/u.test(texte) || nombresDe(texte).length > 0;
      if (
        !aChiffre &&
        !RENVOI.test(texte) &&
        !attribueAUnOrganisme(x.e, texte, ancres) &&
        hrefsDe(sansLien).every((h) => x.lienPermis(h))
      ) {
        for (const h of hrefsRetires) {
          x.retraits.push({ section, motif: "lien_non_autorise", nature: "lien", texte: h });
        }
        gardees.push(sansLien);
        continue;
      }
    }
    if (!baliseEquilibree(phrase) || /<[^>]*$/.test(phrase) || /^[^<]*>/.test(phrase)) {
      throw new Renoncer("une phrase à retirer coupe une balise HTML");
    }
    x.retraits.push({
      section,
      motif:
        chiffres[0]?.probleme ?? (mauvais.length > 0 ? "lien_non_autorise" : "reprise_sans_phrase"),
      nature: "phrase",
      texte,
    });
    precedenteRetiree = true;
  }
  return change ? gardees.join(" ").trim() : contenu;
}

const estVide = (html: string) => !/[\p{L}\p{N}]/u.test(sansBalises(html));

/** Un fragment (introduction ou section) : seuls les `<p>` et `<li>` hors tableau sont touchés. */
function nettoyerFragment(x: Contexte, html: string, section: Correction["section"]): string {
  const segments = segmenter(html);
  const hypotheses = marquerBlocsHypotheses(segments);
  let profondeurTable = 0;
  return segments
    .map((seg, k) => {
      const dansTable = profondeurTable > 0;
      profondeurTable +=
        (seg.match(/<table(?=[\s>])/gi)?.length ?? 0) - (seg.match(/<\/table>/gi)?.length ?? 0);
      const bloc = /^<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/i.exec(seg);
      if (!bloc || hypotheses[k]) return seg;
      const [entier, balise, attrs, contenu] = bloc as unknown as [
        string,
        string,
        string?,
        string?,
      ];
      const propre = nettoyer(x, contenu ?? "", section, seg, "");
      if (propre === (contenu ?? "")) return seg;
      if (dansTable) throw new Renoncer("le défaut est dans un tableau");
      if (estVide(propre)) throw new Renoncer("un paragraphe deviendrait vide");
      return `<${balise}${attrs ?? ""}>${propre}</${balise}>${seg.slice(entier.length)}`;
    })
    .join("");
}

function mots(a: ArticleRedige): number {
  return (
    compterMotsContenu(a.directAnswer) +
    compterMotsContenu(sansBalises(a.bodyHtml)) +
    a.faq.reduce((n, f) => n + compterMotsContenu(f.question) + compterMotsContenu(f.answer), 0)
  );
}

function nettoyerFaq(x: Contexte, a: ArticleRedige): ArticleRedige["faq"] {
  const sortie: Array<{ question: string; answer: string }> = [];
  let retirees = 0;
  for (const f of a.faq) {
    const tout = `${f.question} ${f.answer}`;
    const enQuestion =
      x.chiffres(f.question, null, tout).length > 0 ||
      hrefsDe(f.question).some((h) => !x.lienPermis(h));
    const avant = x.retraits.length;
    const answer = enQuestion ? "" : nettoyer(x, f.answer, "faq", null, tout);
    if (!enQuestion && !estVide(answer)) {
      sortie.push({ question: f.question, answer });
      continue;
    }
    // La question entière part : un seul avis, avec son texte complet.
    x.retraits.splice(avant);
    x.retraits.push({
      section: "faq",
      motif: "question de FAQ entière",
      nature: "phrase",
      texte: sansBalises(tout),
    });
    retirees += 1;
  }
  const minimum =
    x.e.structure.gabaritCible === "faq"
      ? FAQ_MIN_APRES_RETRAIT_GABARIT_FAQ
      : FAQ_MIN_APRES_RETRAIT;
  if (retirees > 0 && sortie.length < minimum) {
    throw new Renoncer(`la FAQ tomberait sous ${minimum} questions, ou une réponse serait vide`);
  }
  return sortie;
}

export function reparerDefautsDeFond(
  e: EntreeRedaction,
  article: ArticleRedige,
  corrections: ReadonlyArray<Correction>,
): ResultatReparationFond {
  const fond = corrections.filter((c) => estCorrectionGrave(c));
  if (fond.length === 0) return { ok: false, raison: "aucun défaut de fond" };
  const autres = fond.filter((c) => !CODES_REPARABLES.has(c.probleme));
  if (autres.length > 0) {
    return {
      ok: false,
      raison: `défaut non réparable : ${[...new Set(autres.map((c) => c.probleme))].join(", ")}`,
    };
  }
  const x: Contexte = {
    e,
    chiffres: creerControleChiffres(e),
    lienPermis: creerControleLiens(e),
    retraits: [],
  };
  try {
    const directAnswer = nettoyer(
      x,
      article.directAnswer,
      "directAnswer",
      null,
      article.directAnswer,
    );
    if (directAnswer !== article.directAnswer && estVide(directAnswer)) {
      throw new Renoncer("la réponse directe deviendrait vide");
    }
    const { avant, sections } = decouperSections(article.bodyHtml);
    const bodyHtml =
      nettoyerFragment(x, avant, "global") +
      sections.map((s, i) => nettoyerFragment(x, s, i)).join("");
    const repare: ArticleRedige = {
      ...article,
      directAnswer,
      bodyHtml,
      faq: nettoyerFaq(x, article),
    };
    if (x.retraits.length === 0) throw new Renoncer("rien à retirer dans le texte courant");
    const total = mots(article);
    if (total === 0 || (total - mots(repare)) / total > PART_MAX_MOTS_RETIRES) {
      throw new Renoncer(`plus de ${PART_MAX_MOTS_RETIRES * 100} % des mots à retirer`);
    }
    const problemes = analyserArticle(e, repare);
    const restants = problemes.filter((c) => estCorrectionGrave(c));
    if (restants.length > 0) {
      // Chiffre d'intertitre ou de tableau, source partie avec une phrase…
      throw new Renoncer(
        `défaut restant après retrait : ${[...new Set(restants.map((c) => c.probleme))].join(", ")}`,
      );
    }
    return { ok: true, article: repare, retraits: x.retraits, problemes };
  } catch (err) {
    if (err instanceof Renoncer) return { ok: false, raison: err.message };
    throw err;
  }
}
