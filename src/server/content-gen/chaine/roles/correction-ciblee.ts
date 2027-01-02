/**
 * Correction CIBLÉE des phrases signalées, entre le vérificateur et l'éditeur : un seul appel (Sonnet,
 * sans outil) ramène chaque phrase à l'extrait du dossier, au lieu de la retirer. « Le modèle propose,
 * le code vérifie » : toute phrase qui apporte un nombre, un nom, un lien ou une balise est refusée, et
 * la phrase suit alors le chemin d'avant. Une phrase admise n'est pas encore vraie : la dernière
 * vérification la juge. Module PUR, aucune entrée-sortie.
 */

import { z } from "zod";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { baliseEquilibree } from "../../quality/faits-avant-publication";
import {
  commenceParUneReprise,
  phrasesAuChiffreRefuse,
  phrasesDe,
  situerPhrase,
} from "../reparation-fond";
import type { FaitSource } from "./collecteur-faits";
import {
  CONSIGNE_DONNEES,
  MODELES_ROLES,
  PLAFOND_COUT_ARTICLE_USD,
  REGLES_MARQUE_PROMPT,
  appelerRole,
  encadrerDonnees,
  estCorrectionGrave,
  estimerCoutMax,
  hrefsDe,
  lireJson,
  type AppelModele,
  type CompteurCout,
  type Correction,
} from "./commun";
import { LONGUEUR_MIN_AFFIRMATION } from "./correspondance-phrases";
import { naturesSensibles } from "./natures-sensibles";
import { nombresDe } from "./nombres";
import { affirmeSurAutrui, phrases } from "./phrases-verifiables";
import {
  analyserArticle,
  decouperSections,
  sansBalises,
  segmenter,
  sujetDe,
  texteDeLArticle,
  type ArticleRedige,
  type EntreeRedaction,
} from "./redacteur";
import { avecReperes } from "./reperes-droit";
import { schemaJsonDe } from "./schema-json";
import { normaliserMarque } from "./seo-article";
import { compterMotsContenu, normaliserTitre } from "./structure-hn";
import { porteurs } from "./verification-ciblee";

/** Même rôle que la dernière vérification : même modèle, même plafond, même ligne de dépense. */
const ROLE = "verificateur" as const;
const MAX_TOKENS_CORRECTION = 3000;
const EXTRAITS_MAX = 2;
/** Sans adresse commune, un fait ne concerne la phrase que s'il en partage assez de mots porteurs. */
const MOTS_COMMUNS_MIN = 3;
/** Une longue phrase : ce nombre de mots communs suffit, sans part minimale. */
const MOTS_COMMUNS_SURS = 4;
const PART_COMMUNE_MIN = 1 / 3;

const sortieSchema = z
  .object({
    phrases: z
      .array(z.object({ numero: z.number().int().min(1), phrase: z.string() }).strict())
      .max(80),
  })
  .strict();

export const SYSTEM_CORRECTION = [
  "Tu corriges quelques phrases d'un article, une par une. Pour chacune, on te donne la phrase, celle d'avant, celle d'après, ce qui lui est reproché et l'extrait du dossier de preuves.",
  "Rends UNE seule phrase, qui prend exactement sa place : elle ne dit que ce que l'extrait dit, avec ses conditions, répond au reproche et reprend les mots de l'extrait. En français, longueur proche, même ton, même ponctuation finale, lisible entre ses deux voisines.",
  "N'ajoute aucun nombre, aucune date, aucun nom, aucun numéro de texte, aucun lien ni aucune balise qui ne soit pas dans la phrase ou dans l'extrait. Garde tel quel le lien de la phrase s'il mène à la source ; si elle n'a pas de lien, n'y mets aucun chiffre de l'extrait.",
  "Si l'extrait ne permet pas d'écrire une phrase vraie et utile, rends « retirer » à la place de la phrase.",
  "Règles de marque :\n- " + REGLES_MARQUE_PROMPT,
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"phrases":[{"numero":1,"phrase":"..."},{"numero":2,"phrase":"retirer"}]}.',
].join("\n\n");

export interface CibleCorrection {
  readonly section: Correction["section"];
  /** Phrase fautive, texte affiché. */
  readonly origine: string;
  /** La même, avec ses balises ; les marqueurs d'apport qui l'entourent restent hors du jeu. */
  readonly html: string;
  readonly avant: string;
  readonly apres: string;
  readonly reproche: string;
  readonly extraits: ReadonlyArray<string>;
  /** Ce que cette correction règle : reproches du vérificateur, avis « à nuancer ». */
  readonly corrections: ReadonlyArray<Correction>;
  readonly chiffreRefuse: boolean;
}

/** Phrase admise par le code, à confirmer par la dernière vérification. */
export interface PhraseCorrigee {
  readonly section: Correction["section"];
  readonly origine: string;
  readonly phrase: string;
  readonly reproche: string;
  readonly corrections: ReadonlyArray<Correction>;
}

export type ResultatCorrection =
  | { readonly fait: false; readonly motif: string }
  | {
      readonly fait: true;
      readonly article: ArticleRedige;
      readonly corrigees: ReadonlyArray<PhraseCorrigee>;
      /** Une par phrase non corrigée : « retirer », ou le refus du code. */
      readonly refus: ReadonlyArray<{ readonly origine: string; readonly motif: string }>;
    };

const contient = (texte: string, cherche: string) =>
  ` ${normaliserTitre(texte)} `.includes(` ${normaliserTitre(cherche)} `);

/** Nombre de fois où la phrase figure dans les textes de l'article. */
function occurrences(a: ArticleRedige, phrase: string): number {
  const cherche = ` ${normaliserTitre(phrase)} `;
  let n = 0;
  for (const t of texteDeLArticle(a)) {
    const texte = ` ${normaliserTitre(sansBalises(t))} `;
    for (let i = texte.indexOf(cherche); i >= 0; i = texte.indexOf(cherche, i + 1)) n++;
  }
  return n;
}

/** La phrase figure mot pour mot quelque part dans l'article (balises à part). */
export const porteLaPhrase = (a: ArticleRedige, phrase: string): boolean =>
  texteDeLArticle(a).some((t) => contient(sansBalises(t), phrase));

// ── Trouver et remplacer une phrase ────────────────────────────────────────────────────────────

const MARQUEURS = /^((?:\s*<!--[^>]*-->)*\s*)([\s\S]*?)(\s*(?:<!--[^>]*-->\s*)*)$/;

interface Lieu {
  readonly html: string;
  readonly avant: string;
  readonly apres: string;
  readonly remplacer: (par: string) => string;
}

/** La phrase dans un texte suivi (contenu d'un bloc, réponse directe, réponse de FAQ). */
function lieuDans(contenu: string, cle: string): Lieu | null {
  const toutes = phrasesDe(contenu);
  let fin = 0;
  for (const [i, entiere] of toutes.entries()) {
    const debut = contenu.indexOf(entiere, fin);
    fin = debut + entiere.length;
    if (debut < 0 || normaliserTitre(sansBalises(entiere)) !== cle) continue;
    const [, tete = "", html = "", queue = ""] = MARQUEURS.exec(entiere) ?? [];
    if (html.includes("<!--") || !baliseEquilibree(html)) return null;
    const [d, f] = [debut, fin];
    return {
      html,
      avant: sansBalises(toutes[i - 1] ?? ""),
      apres: sansBalises(toutes[i + 1] ?? ""),
      remplacer: (par) => `${contenu.slice(0, d)}${tete}${par}${queue}${contenu.slice(f)}`,
    };
  }
  return null;
}

/** La même dans un morceau HTML : paragraphes et puces seulement. */
function lieuDansHtml(html: string, cle: string): Lieu | null {
  const segments = segmenter(html);
  for (const [k, seg] of segments.entries()) {
    const bloc = /^(<(p|li)(?:\s[^>]*)?>)([\s\S]*?)<\/\2>/i.exec(seg);
    const lieu = bloc && lieuDans(bloc[3] ?? "", cle);
    if (!bloc || !lieu) continue;
    const ouvrante = bloc[1]!;
    const suite = seg.slice(ouvrante.length + (bloc[3] ?? "").length);
    return {
      ...lieu,
      remplacer: (par) =>
        segments
          .map((s, j) => (j === k ? `${ouvrante}${lieu.remplacer(par)}${suite}` : s))
          .join(""),
    };
  }
  return null;
}

type Emplacement = Omit<Lieu, "remplacer"> & { readonly remplacer: (par: string) => ArticleRedige };

function emplacement(
  a: ArticleRedige,
  section: Correction["section"],
  cle: string,
): Emplacement | null {
  const dans = (lieu: Lieu | null, poser: (texte: string) => ArticleRedige): Emplacement | null =>
    lieu && { ...lieu, remplacer: (par) => poser(lieu.remplacer(par)) };
  if (section === "directAnswer")
    return dans(lieuDans(a.directAnswer, cle), (directAnswer) => ({ ...a, directAnswer }));
  if (section === "faq") {
    for (const [i, f] of a.faq.entries()) {
      const trouve = dans(lieuDans(f.answer, cle), (answer) => ({
        ...a,
        faq: a.faq.map((x, j) => (j === i ? { ...x, answer } : x)),
      }));
      if (trouve) return trouve;
    }
    return null;
  }
  const { avant, sections } = decouperSections(a.bodyHtml);
  const morceaux = [avant, ...sections];
  const rang = section === "global" ? 0 : section + 1;
  return dans(lieuDansHtml(morceaux[rang] ?? "", cle), (html) => ({
    ...a,
    bodyHtml: morceaux.map((m, j) => (j === rang ? html : m)).join(""),
  }));
}

// ── Ce qui part au modèle ──────────────────────────────────────────────────────────────────────

const REPROCHES: Readonly<Record<string, string>> = {
  extrait_introuvable:
    "la source citée ne porte pas tout ce que la phrase affirme (un nombre, une date ou un fait manque)",
  source_non_reconnue: "la source citée n'est pas au dossier",
  question_sans_reponse:
    "la phrase reste seule sous une question et n'y répond pas : écris la réponse que l'extrait donne",
};

function reprocheDe(c: Correction): string {
  const v = c.verification;
  if (affirmeSurAutrui(v?.affirmation ?? ""))
    return "généralité sur des tiers ou sur nos pages sans preuve : réécris en conseil au lecteur";
  return (
    v?.nuance?.remarque ||
    REPROCHES[v?.motif ?? ""] ||
    "le dossier ne confirme pas ce que la phrase affirme"
  );
}

/** Extraits du dossier qui concernent la phrase : même adresse ou éditeur nommé, sinon les plus proches par les mots. */
function extraitsPour(
  faits: ReadonlyArray<FaitSource>,
  html: string,
  corrections: ReadonlyArray<Correction>,
): string[] {
  const adresses = new Set([
    ...hrefsDe(html),
    ...corrections.flatMap((c) => c.verification?.nuance?.sourceUrl ?? []),
  ]);
  const utiles = faits.filter((f) => f.extrait.trim() !== "");
  const mots = porteurs(sansBalises(html));
  const communs = (f: FaitSource) =>
    [...porteurs(`${f.enonce} ${f.extrait}`)].filter((m) => mots.has(m)).length;
  const cites = utiles.filter(
    (f) =>
      adresses.has(f.url) ||
      html.includes(f.url) ||
      (!!f.editeur && contient(sansBalises(html), f.editeur)),
  );
  const proches = utiles.filter((f) => {
    const n = communs(f);
    return n >= MOTS_COMMUNS_SURS || (n >= MOTS_COMMUNS_MIN && n >= mots.size * PART_COMMUNE_MIN);
  });
  return [...new Set((cites.length > 0 ? cites : proches).map((f) => f.extrait))]
    .map((extrait) => ({ extrait, n: [...porteurs(extrait)].filter((m) => mots.has(m)).length }))
    .sort((a, b) => b.n - a.n)
    .slice(0, EXTRAITS_MAX)
    .map((x) => x.extrait);
}

/**
 * Phrases à corriger : celles des corrections données, plus celles qui portent encore un chiffre
 * refusé. Une phrase introuvable, en double, dans un tableau, un intertitre ou un bloc d'hypothèses, ou
 * qu'aucun extrait du dossier ne concerne, n'est pas visée : elle suit le chemin d'avant.
 */
export function ciblesACorriger(
  e: EntreeRedaction,
  article: ArticleRedige,
  corrections: ReadonlyArray<Correction>,
): CibleCorrection[] {
  const { faits } = avecReperes(e, [...sujetDe(e), ...texteDeLArticle(article)]);
  const visees = new Map<
    string,
    { section: Correction["section"]; cle: string; corrections: Correction[]; chiffre: string }
  >();
  const viser = (affirmation: string, section: Correction["section"]) => {
    const lieu = situerPhrase(e, article, affirmation, section);
    if (lieu === null) return null;
    const id = `${String(lieu.section)}|${lieu.cle}`;
    const visee = visees.get(id) ?? { ...lieu, corrections: [], chiffre: "" };
    visees.set(id, visee);
    return visee;
  };
  for (const c of corrections) {
    const affirmation = c.verification?.affirmation;
    if (affirmation) viser(affirmation, c.section)?.corrections.push(c);
  }
  for (const r of phrasesAuChiffreRefuse(e, article)) {
    const visee = viser(r.texte, r.section);
    if (visee)
      visee.chiffre = "un chiffre de la phrase est absent du dossier, ou cité sans sa source";
  }
  return [...visees.values()].flatMap((v) => {
    const lieu = emplacement(article, v.section, v.cle);
    if (lieu === null) return [];
    const origine = sansBalises(lieu.html);
    const extraits = extraitsPour(faits, lieu.html, v.corrections);
    // Une phrase qui annonce la suite (« : ») tient le bloc qui la suit. Une phrase présente aussi
    // ailleurs resterait fausse là-bas : non visée, elle suit le chemin d'avant.
    if (extraits.length === 0 || /:\s*$/u.test(origine) || occurrences(article, origine) > 1)
      return [];
    const reproches = [...v.corrections.map(reprocheDe), v.chiffre].filter(Boolean);
    return [
      {
        section: v.section,
        origine,
        html: lieu.html,
        avant: lieu.avant,
        apres: lieu.apres,
        reproche: [...new Set(reproches)].join(" ; "),
        extraits,
        corrections: v.corrections,
        chiffreRefuse: v.chiffre !== "",
      },
    ];
  });
}

// ── Ce que le code accepte ─────────────────────────────────────────────────────────────────────

const MOIS = "janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre";
const DATE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:\\d{1,2}(?:er)?\\s+)?(?:${MOIS})(?:\\s+\\d{4})?(?![\\p{L}\\p{N}])`,
  "giu",
);
/** « L. 441-10 », « 2026/1744 », « 9001:2026 », « B2B » : un numéro se recopie en entier. */
const TEXTE_DE_LOI = /(?<!\p{L})[LRDAC]\.?\s?\d[\d-]*/gu;
const NUMERO = /[\p{L}\p{N}]+(?:[./:_-][\p{L}\p{N}]+)*/gu;
const NOMBRE_ECRIT =
  /(?<!\p{L})(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|\p{L}*(?:aine|illion|illiard)s?|milliers?|moitié|tiers|quarts?|demie?s?|doubl\p{L}*|tripl\p{L}*)(?!\p{L})/giu;
/** Adresse, courriel ou domaine écrit en clair, quelle que soit l'extension. */
const ADRESSE =
  /(?:https?:|www\.)\S*|[\p{L}\p{N}._+-]+@[\p{L}\p{N}.-]+|[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{Ll}{2,}(?![\p{L}])\S*/giu;
/** Extrait en anglais recopié tel quel : l'article est en français. */
const ANGLAIS = /(?<![\p{L}-])(?:the|of|and|for|with|is|are|to|by|from|that)(?![\p{L}-])/iu;
/** Mots qui ouvrent une phrase avec une majuscule sans être un nom. */
const OUVERTURES: ReadonlySet<string> = new Set(
  (
    "a afin ainsi alors apres au aucun aucune aussi autre aux avant avec c ce cela certains ces cet cette " +
    "chaque comme d dans de depuis des donc du elle elles en entre et il ils j l la le les leur leurs lors " +
    "lorsque mais meme n notez nos notre nul on or ou par parfois pour quand que quel quelle qui s sa sans " +
    "selon ses si son sous sur tous tout toute toutefois toutes un une verifiez vos votre vous"
  ).split(" "),
);

const unifier = (t: string) =>
  t
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ");
const trouves = (t: string, motif: RegExp) =>
  (t.normalize("NFKC").match(motif) ?? []).map((m) => unifier(m).replace(/^([lrdac])\.?\s?/, "$1"));
const balisesDe = (html: string) => html.match(/<[^>]*>/g) ?? [];

/** Tous les éléments de `a` sont dans `b`, doublons compris. */
function inclus(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
  const reste = [...b];
  return a.every((x) => {
    const i = reste.indexOf(x);
    if (i >= 0) reste.splice(i, 1);
    return i >= 0;
  });
}

/** Un mot à majuscule absent de la phrase d'origine et de l'extrait : un nom, dans le doute. */
function nomNouveau(texte: string, references: ReadonlyArray<string>): boolean {
  const mots = (t: string) => t.normalize("NFC").match(/\p{L}[\p{L}\p{N}]*/gu) ?? [];
  const connus = new Set(references.flatMap(mots));
  const connusBas = new Set([...connus].map(normaliserTitre));
  return mots(texte).some((mot, i) => {
    if (!/\p{Lu}/u.test(mot) || connus.has(mot)) return false;
    const bas = normaliserTitre(mot);
    return i > 0 || (!connusBas.has(bas) && !OUVERTURES.has(bas));
  });
}

const interditsDe = (t: string) =>
  detecterInterdits(t, { actualite: false, financementPublicAutorise: false }).map((d) => d.code);

// ── Le sens : négation, permission et obligation, unités, commerce ─────────────────────────────

/** Mots et signes de ponctuation, sans accents ni majuscules. */
const jetons = (t: string): string[] =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/[a-z0-9]+|[,;:.!?()]/g) ?? [];
const PONCTUATION = /^[,;:.!?()]$/;
const NE: ReadonlySet<string> = new Set(["ne", "n"]);
const NEGATIFS: ReadonlySet<string> = new Set(["pas", "jamais", "aucun", "aucune", "ni", "rien"]);
const SEULS: ReadonlySet<string> = new Set(["sans", "non"]);
const estNegation = (j: string) => NE.has(j) || NEGATIFS.has(j) || SEULS.has(j);

/** Chaque négation et ce qu'elle nie : les mots porteurs qui la suivent, jusqu'à la ponctuation. */
function negationsDe(texte: string): string[][] {
  const mots = jetons(texte);
  const portees: string[][] = [];
  let ouverte = false; // après « ne » : « pas », « aucun »… sont la même négation.
  for (const [i, mot] of mots.entries()) {
    if (PONCTUATION.test(mot)) ouverte = false;
    if (!estNegation(mot) || (ouverte && NEGATIFS.has(mot))) continue;
    if (NE.has(mot)) ouverte = true;
    const fin = mots.findIndex((m, j) => j > i && PONCTUATION.test(m));
    const suite = mots.slice(i + 1, fin < 0 ? mots.length : fin).filter((m) => !estNegation(m));
    portees.push([...porteurs(suite.join(" "))]);
  }
  return portees;
}

/** La phrase est dans l'extrait, mots dans l'ordre, sans sauter de négation. */
function litterale(texte: string, extraits: ReadonlyArray<string>): boolean {
  const mots = jetons(texte).filter((m) => !PONCTUATION.test(m));
  return extraits.some((extrait) => {
    const source = jetons(extrait).filter((m) => !PONCTUATION.test(m));
    return source.some((_, depart) => {
      let i = 0;
      for (let k = depart; k < source.length && i < mots.length; k++) {
        if (source[k] === mots[i]) i++;
        else if (i === 0 || estNegation(source[k]!)) return false;
      }
      return i === mots.length;
    });
  });
}

/**
 * Négation ajoutée ou ôtée sans appui littéral. Deux cas sûrs : nier ce que la phrase d'origine
 * affirmait et que l'extrait ne dit nulle part ; ôter la négation d'un propos absent de l'extrait.
 */
function negationSansAppui(texte: string, c: CibleCorrection): boolean {
  const avant = negationsDe(c.origine);
  const apres = negationsDe(texte);
  const absentes = (de: string[][], dans: string[][]) =>
    de.filter((p) => !dans.some((q) => q[0] === p[0]));
  const ajoutees = absentes(apres, avant);
  const otees = absentes(avant, apres);
  if (ajoutees.length + otees.length === 0 || litterale(texte, c.extraits)) return false;
  const source = porteurs(c.extraits.join(" "));
  const origine = porteurs(c.origine);
  return (
    ajoutees.some((p) => !p.some((m) => origine.has(m) && !source.has(m))) ||
    otees.some((p) => p.length === 0 || p.some((m) => source.has(m)))
  );
}

/** Permission, obligation, interdiction, faculté, condition commerciale. */
const FAMILLES: ReadonlyArray<RegExp> = [
  /^(?:peut|peuvent|pouvez|pouvons|pourra|pourront|pourrez|autoris[a-z]*|permet[a-z]*|permis[a-z]*|libres?|librement|possibles?)$/,
  /^(?:doit|doivent|devez|devons|devra|devront|devrez|oblig[a-z]*|impos[a-z]*|exig[a-z]*|necessaires?|requise?s?)$/,
  /^(?:interdi[a-z]*|defendue?s?|prohib[a-z]*|proscri[a-z]*)$/,
  /^(?:facultati[a-z]*|optionnel[a-z]*)$/,
];
const COMMERCE =
  /^(?:gratui[a-z]*|offerte?s?|offre|remises?|reductions?|promo[a-z]*|tarif[a-z]*|prix|devis|forfaits?|acomptes?|paiements?|payant[a-z]*|abonnements?|engagement|frais|rembours[a-z]*|garanti[a-z]*)$/;

/** Une famille entre dans la phrase sans que l'extrait la porte. */
function familleSansAppui(texte: string, c: CibleCorrection): boolean {
  const [rendus, origine, extraits] = [texte, c.origine, c.extraits.join(" ")].map(jetons);
  if (
    FAMILLES.some((f) => {
      const porte = (mots: string[]) => mots.some((m) => f.test(m));
      return porte(rendus!) && !porte(origine!) && !porte(extraits!);
    })
  )
    return true;
  // Commerce : le mot même, à cinq lettres près, doit être dans l'extrait.
  const connus = new Set([...origine!, ...extraits!].map((m) => m.slice(0, 5)));
  return rendus!.some((m) => COMMERCE.test(m) && !connus.has(m.slice(0, 5)));
}

const NOMBRE_ET_UNITE =
  /(\d(?:[\d\s.,]*\d)?|(?<![\p{L}])(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt|trente|soixante|cent|mille)(?![\p{L}]))\s*(%|€|pour ?cent|euros?|ans?|années?|mois|semaines?|jours?|heures?|minutes?)(?![\p{L}])/giu;
const UNITES: Readonly<Record<string, string>> = {
  "%": "%",
  pourcent: "%",
  "€": "€",
  euro: "€",
  an: "an",
  année: "an",
  moi: "mois",
};
const nombresAvecUnite = (t: string): string[] =>
  [...t.normalize("NFKC").matchAll(NOMBRE_ET_UNITE)].map((m) => {
    const brute = m[2]!.toLowerCase().replace(/\s/g, "").replace(/s$/, "");
    return `${m[1]!.toLowerCase().replace(/\s/g, "")} ${UNITES[brute] ?? brute}`;
  });

const MARKDOWN = /\*|`|__|~~|\]\(|(?:^|\s)#{1,6}\s|^\s*[-+>]\s|(?<![\p{L}\p{N}])_\p{L}/u;

/** Markdown, guillemet non fermé, lien sans un mot. */
function malFormee(rendue: string, texte: string): boolean {
  const n = (signe: string) => texte.split(signe).length - 1;
  return (
    MARKDOWN.test(texte) ||
    n("«") !== n("»") ||
    n("“") !== n("”") ||
    n('"') % 2 !== 0 ||
    [...rendue.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].some(
      (m) => !/[\p{L}\p{N}]/u.test(sansBalises(m[1] ?? "")),
    )
  );
}

/** Pourquoi la phrase rendue est refusée, lue seule ; `null` : admise à ce stade. */
function refusDeLaPhrase(c: CibleCorrection, rendue: string): string | null {
  if (rendue === "" || normaliserTitre(rendue) === "retirer") return "retirer";
  if (/[\n\r]|<!--/.test(rendue)) return "mise en forme";
  if (!inclus(balisesDe(rendue), balisesDe(c.html)) || !baliseEquilibree(rendue))
    return "balise ou lien nouveau";
  const texte = sansBalises(rendue);
  // Une phrase commence par une majuscule, sauf si celle d'origine ouvrait sur un nombre.
  const debut = /[\p{L}\p{N}]/u.exec(texte)?.[0] ?? "";
  const permis = /^[^\p{L}\p{N}]*\p{N}/u.test(c.origine) ? /[\p{Lu}\p{N}]/u : /\p{Lu}/u;
  if (!permis.test(debut)) return "début de phrase";
  // « Il remplace… » à la place d'une phrase autonome ne renverrait à rien.
  if (commenceParUneReprise(texte) && !commenceParUneReprise(c.origine)) return "reprise";
  if (ANGLAIS.test(texte) && !ANGLAIS.test(c.origine)) return "langue";
  if (/[<>{}]/.test(rendue.replace(/<[^>]*>/g, ""))) return "mise en forme";
  if (/<([a-z]+)[^>]*>\s*<\/\1>/i.test(rendue)) return "balise vide";
  if (malFormee(rendue, texte)) return "mise en forme";
  if (phrases(texte).length !== 1 || phrasesDe(rendue).length !== 1) return "plus d'une phrase";
  if (/:\s*$/u.test(texte) || (/[.!?…]$/u.test(c.origine) && !/[.!?…]$/u.test(texte)))
    return "ponctuation finale";
  const references = [c.origine, ...c.extraits];
  const partout = (lire: (t: string) => ReadonlyArray<string>) => {
    const permis = new Set(references.flatMap(lire));
    return lire(texte).every((x) => permis.has(x));
  };
  if (
    !partout((t) => nombresDe(t).map((n) => n.cle)) ||
    !partout((t) => trouves(t, NOMBRE_ECRIT)) ||
    !partout((t) => trouves(t, DATE)) ||
    !partout((t) => trouves(t, TEXTE_DE_LOI)) ||
    !partout((t) => trouves(t, NUMERO).filter((n) => /\p{N}/u.test(n) && !/^\p{N}+$/u.test(n)))
  )
    return "nombre, date ou numéro nouveau";
  // L'extrait est lu sur le web : une adresse qu'il porte n'entre jamais dans l'article.
  if (!inclus(trouves(texte, ADRESSE), trouves(c.origine, ADRESSE))) return "adresse nouvelle";
  if (nomNouveau(texte, references)) return "nom nouveau";
  if (!partout(nombresAvecUnite)) return "nombre accolé à une autre unité";
  if (negationSansAppui(texte, c)) return "négation sans appui";
  if (familleSansAppui(texte, c)) return "permission, obligation ou commerce sans appui";
  if (!partout((t) => naturesSensibles(t).filter((n) => n !== "chiffre")))
    return "sujet sensible nouveau";
  const [n, o] = [compterMotsContenu(texte), compterMotsContenu(c.origine)];
  if (n < Math.max(3, o * 0.4) || n > o * 1.5 + 4) return "longueur";
  if (normaliserTitre(texte).length < LONGUEUR_MIN_AFFIRMATION) return "longueur";
  const bloc = (p: string) => interditsDe(`${c.avant} ${p} ${c.apres}`);
  if (interditsDe(texte).length > 0 || !inclus(bloc(texte), bloc(c.origine)))
    return "formule interdite";
  return null;
}

/** Défauts graves de l'article, comptés ; `chiffres` : ceux qui portent sur un chiffre. */
function gravesDe(e: EntreeRedaction, a: ArticleRedige): { cles: string[]; chiffres: number } {
  const graves = analyserArticle(e, a).filter((c) => estCorrectionGrave(c));
  return {
    cles: graves.map((c) => `${String(c.section)}|${c.probleme}|${c.attendu}`),
    chiffres: graves.filter((c) => c.probleme.startsWith("chiffre_")).length,
  };
}

/**
 * L'appel, puis les contrôles du code, phrase par phrase. Plafond approché, pause, réponse coupée ou
 * illisible : `fait: false`, rien n'a bougé. Jamais de second appel. Une exception de l'appel remonte.
 */
export async function corrigerPhrases(
  e: EntreeRedaction,
  article: ArticleRedige,
  cibles: ReadonlyArray<CibleCorrection>,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatCorrection> {
  const requete = {
    system: SYSTEM_CORRECTION,
    user: cibles
      .flatMap((c, i) => [
        encadrerDonnees(
          `phrase-${i + 1}`,
          [
            `Phrase n° ${i + 1} : ${c.html}`,
            `Avant : ${c.avant || "(début du bloc)"}`,
            `Après : ${c.apres || "(fin du bloc)"}`,
            `Reproche : ${c.reproche}`,
          ].join("\n"),
        ),
        encadrerDonnees(`extrait-${i + 1}`, c.extraits.join("\n\n")),
      ])
      .join("\n\n"),
    maxTokens: MAX_TOKENS_CORRECTION,
    schemaJson: schemaJsonDe(sortieSchema),
  };
  if (
    compteur.totalUsd + estimerCoutMax(MODELES_ROLES[ROLE], requete) >=
    PLAFOND_COUT_ARTICLE_USD
  ) {
    return { fait: false, motif: "plafond de coût approché" };
  }
  const reponse = await appelerRole(appel, compteur, ROLE, requete);
  if (["max_tokens", "pause_turn", "refusal"].includes(reponse.arret ?? ""))
    return { fait: false, motif: `réponse incomplète (${reponse.arret})` };
  const lu = lireJson(reponse.texte, sortieSchema, { tableauxIntacts: ["phrases"] });
  if (!lu.ok) return { fait: false, motif: `réponse illisible (${lu.raison.slice(0, 120)})` };

  let courant = article;
  let graves = gravesDe(e, article);
  const corrigees: PhraseCorrigee[] = [];
  const refus: Array<{ origine: string; motif: string }> = [];
  for (const [i, c] of cibles.entries()) {
    const rendues = lu.valeur.phrases.filter((x) => x.numero === i + 1);
    const rendue = normaliserMarque((rendues.length === 1 ? rendues[0]!.phrase : "").trim());
    const phrase = sansBalises(rendue);
    let motif = refusDeLaPhrase(c, rendue);
    if (motif === null && cibles.some((x) => contient(phrase, x.origine)))
      motif = "phrase fautive reprise";
    if (motif === null && porteLaPhrase(courant, phrase)) motif = "phrase déjà dans l'article";
    const lieu =
      motif === null ? emplacement(courant, c.section, normaliserTitre(c.origine)) : null;
    if (motif === null && lieu === null) motif = "phrase introuvable";
    if (lieu !== null) {
      const essai = lieu.remplacer(rendue);
      const apres = gravesDe(e, essai);
      if (!inclus(apres.cles, graves.cles)) motif = "défaut grave nouveau";
      else if (c.chiffreRefuse && apres.chiffres >= graves.chiffres) motif = "chiffre refusé gardé";
      else {
        courant = essai;
        graves = apres;
        const { section, origine, reproche, corrections } = c;
        corrigees.push({ section, origine, phrase, reproche, corrections });
      }
    }
    if (motif !== null) refus.push({ origine: c.origine, motif });
  }
  return { fait: true, article: courant, corrigees, refus };
}
