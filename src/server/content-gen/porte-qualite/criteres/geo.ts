/**
 * Notes GEO G1 à G8 (fiches C54, C60, C67 de l'issue #4477). Mesures de forme pour être cité par
 * les moteurs et les IA. SIGNAL SEULEMENT : une note en défaut est écrite dans les notes de la fiche
 * (« À améliorer (non bloquant) »), elle ne retient JAMAIS un article. Décision de Will : seul le fond
 * grave bloque. Ces mesures ne sont donc pas dans `CRITERES` (le registre des bloquants) mais dans
 * `NOTES_GEO` ; `decision-unique.ts` les lit en notes. Module PUR, déterministe, sans modèle.
 */

import { aUnTableauUtile } from "../../quality/file-maj-articles";
import { compterMots, estExterne, liens, nettoyer, texteDe, titres } from "../html";
import type { ContenuPorte, ContextePorte, ResultatBrut } from "../types";

const OK: ResultatBrut = { statut: "ok", raison: null, preuves: [] };
const echec = (raison: string, preuves: string[] = []): ResultatBrut => ({
  statut: "echec",
  raison,
  preuves,
});

/** Seuils des notes GEO (constantes de la fiche, pas des réglages de la porte). */
export const SEUILS_GEO = Object.freeze({
  partH2Question: 0.6,
  faqMin: 5,
  faqMax: 8,
  reponseMotsMin: 40,
  reponseMotsMax: 60,
  fenetreDefinitionMots: 300,
  fenetreActualiteMots: 100,
  tableauLignesMin: 3,
  partSectionsAvecReponse: 0.8,
});

// Reprise de la mesure du rédacteur (rôle rédacteur de la chaîne, ouverture non autonome).
const PRONOMS_DE_REPRISE = /^(elle|elles|cela|ce dernier|celle-ci|celui-ci|ces derniers|ils)\b/i;
const IL_PERMIS = /^il\s+(faut|existe|y a|est|s'agit|suffit|reste)\b/i;

/** Sections fixes : jamais comptées comme H2 « informatifs ». */
const SECTION_FIXE =
  /^(sources?\b|questions?\s+fréquentes?|faq\b|ce que (ça|cela) change|en résumé|conclusion|pour aller plus loin|à retenir|le point clé)/i;
const TITRE_FAQ = /^(questions?\s+fréquentes?|faq\b)/i;

const lower = (t: string) => t.trim().toLowerCase();

function gabaritDe(c: ContenuPorte): string {
  return lower(c.gabarit ?? c.contentType);
}
const estFaq = (c: ContenuPorte) => /\bfaq\b|questions?[-_ ]r[ée]ponses?/.test(gabaritDe(c));
const estActualite = (c: ContenuPorte) =>
  c.contentType === "blog_from_rss" || /actualit|news/.test(gabaritDe(c));
const estGabaritTableau = (c: ContenuPorte) => /guide|s[ée]lection|chiffres/.test(gabaritDe(c));

interface SectionH2 {
  readonly titre: string;
  readonly html: string;
}

/** Les H2 et le HTML qui les suit jusqu'au H2 suivant. */
function sectionsH2(html: string): SectionH2[] {
  const h2 = titres(html).filter((t) => t.niveau === 2);
  return h2.map((t, i) => ({
    titre: t.texte,
    html: html.slice(t.fin, h2[i + 1] ? h2[i + 1]!.debut : html.length),
  }));
}

const informatives = (html: string) =>
  sectionsH2(html).filter((s) => !SECTION_FIXE.test(s.titre.trim()));

/** G1 : part de H2 en question (cible 0,6 ; gabarit faq : tous). */
export function evaluerG1(c: ContenuPorte): ResultatBrut {
  const secs = informatives(nettoyer(c.corpsHtml));
  if (secs.length === 0) return OK;
  const n = secs.filter((s) => s.titre.trim().endsWith("?")).length;
  const cible = estFaq(c) ? 1 : SEUILS_GEO.partH2Question;
  if (n / secs.length >= cible) return OK;
  return echec(
    `Seulement ${n} titre(s) de section sur ${secs.length} sont des questions (${Math.round(cible * 100)} % attendus).`,
    [`${n}/${secs.length} H2 en question`],
  );
}

interface QuestionFaq {
  readonly question: string;
  readonly reponse: string | null;
}

/** Questions de la section « Questions fréquentes » : un H3 suivi de son paragraphe. */
function questionsFaq(html: string): QuestionFaq[] | null {
  const sec = sectionsH2(html).find((s) => TITRE_FAQ.test(s.titre.trim()));
  if (!sec) return null;
  const re = /<h3\b[^>]*>([\s\S]*?)<\/h3\s*>\s*(?:<p\b[^>]*>([\s\S]*?)<\/p\s*>)?/gi;
  return [...sec.html.matchAll(re)].map((m) => ({
    question: texteDe(m[1] ?? ""),
    reponse: m[2] === undefined ? null : texteDe(m[2]),
  }));
}

/** G2 : une FAQ de 5 à 8 questions, chacune finissant par « ? ». */
export function evaluerG2(c: ContenuPorte): ResultatBrut {
  if (estActualite(c)) return OK;
  const qs = questionsFaq(nettoyer(c.corpsHtml));
  const { faqMin, faqMax } = SEUILS_GEO;
  if (!qs) return echec(`Pas de FAQ : il en faut une, de ${faqMin} à ${faqMax} questions.`);
  const sansPoint = qs.filter((q) => !q.question.endsWith("?")).length;
  if (qs.length < faqMin || qs.length > faqMax) {
    return echec(`La FAQ a ${qs.length} question(s) : il en faut de ${faqMin} à ${faqMax}.`, [
      `${qs.length} question(s)`,
    ]);
  }
  if (sansPoint > 0) {
    return echec(`${sansPoint} question(s) de la FAQ ne finissent pas par « ? ».`, [
      `${sansPoint} sans « ? »`,
    ]);
  }
  return OK;
}

/** G3 : chaque réponse de FAQ fait de 40 à 60 mots. */
export function evaluerG3(c: ContenuPorte): ResultatBrut {
  const qs = questionsFaq(nettoyer(c.corpsHtml));
  if (!qs || qs.length === 0) return OK; // l'absence de FAQ est notée par G2
  const { reponseMotsMin: min, reponseMotsMax: max } = SEUILS_GEO;
  const hors = qs.filter((q) => {
    const n = q.reponse === null ? 0 : compterMots(q.reponse);
    return n < min || n > max;
  });
  if (hors.length === 0) return OK;
  return echec(
    `${hors.length} réponse(s) de la FAQ sur ${qs.length} ne font pas de ${min} à ${max} mots.`,
    hors.slice(0, 3).map((q) => `« ${q.question.slice(0, 80)} »`),
  );
}

const DEFINITION =
  /^(?!(?:il|elle|ils|elles|ce|cet|cette|ces|cela|ça|c'|on|nous|vous|je)\b)[^.!?:;]{2,90}?\s(?:est|sont|désigne|désignent|se définit comme|correspond à|consiste à)\s/i;

function phrases(texte: string): string[] {
  return texte.split(/(?<=[.!?])\s+/).filter(Boolean);
}

/** Les `n` premiers mots du texte lu par un moteur : réponse directe, puis corps. */
function premiersMots(c: ContenuPorte, n: number): string {
  const texte = `${c.directAnswer ?? ""} ${texteDe(nettoyer(c.corpsHtml))}`;
  return texte.trim().split(/\s+/).slice(0, n).join(" ");
}

/** G4 : une phrase « X est… » ou « X désigne… » dans les 300 premiers mots. */
export function evaluerG4(c: ContenuPorte): ResultatBrut {
  const debut = premiersMots(c, SEUILS_GEO.fenetreDefinitionMots);
  if (phrases(debut).some((p) => !p.trim().endsWith("?") && DEFINITION.test(p.trim()))) return OK;
  return echec(
    `Aucune phrase de définition (« X est… », « X désigne… ») dans les ${SEUILS_GEO.fenetreDefinitionMots} premiers mots.`,
  );
}

const ANNEE = /\b(?:19|20)\d{2}\b/;

/** G5 : un paragraphe qui porte un lien source et un chiffre porte aussi une année. */
export function evaluerG5(c: ContenuPorte, x?: ContextePorte): ResultatBrut {
  const html = nettoyer(c.corpsHtml);
  const hotes = x?.hotesInternes ?? [];
  const fautifs: string[] = [];
  for (const m of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi)) {
    const p = m[1] ?? "";
    if (!liens(p).some((l) => /^https?:\/\//i.test(l.href) && estExterne(l.href, hotes))) continue;
    const texte = texteDe(p);
    if (!/\d/.test(texte.replace(new RegExp(ANNEE, "g"), " "))) continue; // pas de chiffre
    if (!ANNEE.test(texte)) fautifs.push(texte.slice(0, 80));
  }
  if (fautifs.length === 0) return OK;
  return echec(
    `${fautifs.length} paragraphe(s) avec un chiffre et une source n'indiquent pas l'année.`,
    [...fautifs.slice(0, 3).map((t) => `« ${t} »`)],
  );
}

/** G6 : au moins une liste ou un tableau (guide, sélection, chiffres : tableau de 3 lignes au moins, ou liste). */
export function evaluerG6(c: ContenuPorte): ResultatBrut {
  const html = nettoyer(c.corpsHtml);
  const liste = /<(ul|ol)\b/i.test(html);
  if (liste) return OK;
  if (estGabaritTableau(c)) {
    if (aUnTableauUtile(html)) return OK;
    return echec(
      `Ni liste ni tableau d'au moins ${SEUILS_GEO.tableauLignesMin} lignes : ce type d'article en demande un.`,
    );
  }
  if (/<table\b/i.test(html)) return OK;
  return echec("Ni liste ni tableau dans l'article.");
}

const MOIS =
  "janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre";
const DATE = new RegExp(
  `\\b\\d{1,2}(?:er)?\\s+(?:${MOIS})(?:\\s+\\d{4})?\\b|\\b(?:${MOIS})\\s+\\d{4}\\b|\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`,
  "i",
);
const SOURCE =
  /\b(selon|d'après|source\s*:|publié par|publiée par|annoncé par|annoncée par|rapport de|communiqué)\b/i;
const ACTEUR_NOMME =
  /\b(?:[A-Z]{2,}[A-Za-z]*|(?:la|le|l')\s*(?:Commission|Cnil|CNIL|Insee|ministère|gouvernement|Banque|Conseil|Parlement|Autorité)\b)|(?<=[a-zà-ÿ,;]\s)[A-ZÉÈÀ][a-zà-ÿ]{2,}/;

/** G7 : actualités : date, source et acteur dans les 100 premiers mots. */
export function evaluerG7(c: ContenuPorte): ResultatBrut {
  if (!estActualite(c)) return OK;
  const n = SEUILS_GEO.fenetreActualiteMots;
  const debut = premiersMots(c, n);
  const manque: string[] = [];
  if (!DATE.test(debut)) manque.push("la date");
  if (!SOURCE.test(debut) && !lienDansLesPremiersMots(c, n)) {
    manque.push("la source");
  }
  if (!ACTEUR_NOMME.test(debut)) manque.push("l'acteur");
  if (manque.length === 0) return OK;
  return echec(`Dans les ${n} premiers mots d'une actualité, il manque : ${manque.join(", ")}.`, [
    `manque : ${manque.join(", ")}`,
  ]);
}

/** Un lien sortant compte comme source s'il est posé dans les `n` premiers mots du corps. */
function lienDansLesPremiersMots(c: ContenuPorte, n: number): boolean {
  const html = nettoyer(c.corpsHtml);
  const a = /<a\b[^>]*href=["']https?:\/\//i.exec(html);
  return a !== null && compterMots(texteDe(html.slice(0, a.index))) < n;
}

/** G8 : un premier paragraphe-réponse de 40 à 60 mots, sans pronom de reprise, sous 80 % des H2 informatifs. */
export function evaluerG8(c: ContenuPorte): ResultatBrut {
  const secs = informatives(nettoyer(c.corpsHtml));
  if (secs.length === 0) return OK;
  const { reponseMotsMin: min, reponseMotsMax: max } = SEUILS_GEO;
  const conformes = secs.filter((s) => {
    const m = /<p\b[^>]*data-aeo=["']answer["'][^>]*>([\s\S]*?)<\/p\s*>/i.exec(s.html);
    if (!m) return false;
    const t = texteDe(m[1] ?? "");
    const n = compterMots(t);
    if (n < min || n > max) return false;
    return !(PRONOMS_DE_REPRISE.test(t) || (/^il\b/i.test(t) && !IL_PERMIS.test(t)));
  });
  if (conformes.length / secs.length >= SEUILS_GEO.partSectionsAvecReponse) return OK;
  return echec(
    `Seulement ${conformes.length} section(s) sur ${secs.length} s'ouvrent par une réponse de ${min} à ${max} mots, sans pronom de reprise.`,
    [`${conformes.length}/${secs.length} sections`],
  );
}

export interface NoteGeo {
  readonly id: string;
  /** Libellé français simple, affiché dans la console. */
  readonly libelle: string;
  /** Ce qui est attendu, en français. */
  readonly seuil: string;
  readonly evaluer: (c: ContenuPorte, x?: ContextePorte) => ResultatBrut;
}

export const NOTES_GEO_LISTE: ReadonlyArray<NoteGeo> = Object.freeze([
  {
    id: "G1",
    libelle: "titres en questions",
    seuil: "60 % des titres de section en question",
    evaluer: evaluerG1,
  },
  {
    id: "G2",
    libelle: "FAQ de 5 à 8 questions",
    seuil: "5 à 8 questions finissant par « ? »",
    evaluer: evaluerG2,
  },
  {
    id: "G3",
    libelle: "réponses de FAQ de 40 à 60 mots",
    seuil: "40 à 60 mots par réponse",
    evaluer: evaluerG3,
  },
  {
    id: "G4",
    libelle: "définition en début d'article",
    seuil: "une phrase « X est… » dans les 300 premiers mots",
    evaluer: evaluerG4,
  },
  {
    id: "G5",
    libelle: "chiffres sourcés et datés",
    seuil: "une année avec chaque chiffre sourcé",
    evaluer: evaluerG5,
  },
  {
    id: "G6",
    libelle: "liste ou tableau",
    seuil: "au moins une liste ou un tableau",
    evaluer: evaluerG6,
  },
  {
    id: "G7",
    libelle: "actualité : date, source, acteur",
    seuil: "date, source et acteur dans les 100 premiers mots",
    evaluer: evaluerG7,
  },
  {
    id: "G8",
    libelle: "réponse en tête de section",
    seuil: "40 à 60 mots sous 80 % des titres de section",
    evaluer: evaluerG8,
  },
]);

/** Évalue toutes les notes GEO. Ne lève jamais : un contrôle en erreur est simplement ignoré. */
export function evaluerNotesGeo(
  c: ContenuPorte,
  x?: ContextePorte,
): ReadonlyArray<{ readonly id: string; readonly raison: string }> {
  const out: { id: string; raison: string }[] = [];
  for (const n of NOTES_GEO_LISTE) {
    try {
      const r = n.evaluer(c, x);
      if (r.statut === "echec" && r.raison) out.push({ id: n.id, raison: r.raison });
    } catch {
      // un signal ne doit jamais gêner la publication
    }
  }
  return out;
}
