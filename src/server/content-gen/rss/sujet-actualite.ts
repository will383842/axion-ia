/**
 * F143 — Doublons de SUJET entre actualités (générateur `blog_from_rss`) — module PUR.
 *
 * Deux sources reprennent la même annonce le même jour (ou 1-2 jours après) : la déduplication
 * par hash(url + titre) ne les voit pas. On compare donc l'ITEM SOURCE (titre + résumé) contre
 * les items sources déjà traités, sans IA générative :
 *  - entités (noms propres, sigles, CamelCase, jetons alphanumériques) extraites par expressions
 *    régulières ;
 *  - vecteur Voyage (cosinus) quand il est disponible ;
 *  - secours lexical (Jaccard des mots significatifs) quand il ne l'est pas.
 *
 * Aucune lecture de base, aucun appel réseau ici : tout est dans `sujet-actualite-io.ts`.
 * Les seuils sont des valeurs de départ, à recaler sur données réelles (cf. PR F143).
 */

import { levenshteinSimilarity } from "../quality/dedup-guard";
import { detecterDoublonSujet, normaliserSujet } from "../quality/garde-doublon-sujet";

export const SEUILS_SUJET_ACTU = {
  /** Cosinus à partir duquel deux items sont la même annonce, quels que soient les acteurs. */
  COS_MEME_ANNONCE: 0.85,
  /** Cosinus à partir duquel deux items du même acteur sont la même annonce. */
  COS_MEME_ACTEUR: 0.75,
  /** Jaccard des mots significatifs, secours sans vecteur (avec une entité commune). */
  JACCARD_SECOURS: 0.3,
  /** Nombre d'actualités tolérées dans la fenêtre pour un même acteur principal. */
  MAX_PAR_ACTEUR: 2,
  FENETRE_JOURS: 14,
} as const;

/** Entités trop répandues pour prouver que deux items parlent du même sujet. */
export const ENTITES_GENERIQUES: ReadonlySet<string> = new Set([
  "openai",
  "google",
  "microsoft",
  "amazon",
  "aws",
  "nvidia",
  "meta",
  "anthropic",
  "apple",
  "mistral",
  "chatgpt",
  "gemini",
  "claude",
  "copilot",
  "deepseek",
  "llama",
  "x",
  "ai",
  "ia",
  "ceo",
  "cto",
  "cfo",
  "us",
  "usa",
  "uk",
  "eu",
  "un",
  "europe",
  "france",
  "paris",
  "china",
  "chine",
  "api",
  "saas",
  "pme",
  "tpe",
  "llm",
  "gpt",
  "agi",
  "tva",
  "rgpd",
  "gdpr",
  "faq",
  "pdf",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
  "january",
  "february",
  "march",
  "april",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
]);

export type OrigineSujet = "en_file" | "publie" | "passage";

export interface SujetActu {
  readonly id: string;
  readonly titreSource: string;
  /** Entités spécifiques de titre + résumé. */
  readonly entites: ReadonlyArray<string>;
  /** Entités spécifiques du titre seul (la première est l'acteur principal). Recalculées si absentes. */
  readonly entitesTitre?: ReadonlyArray<string>;
  readonly emb: ReadonlyArray<number> | null;
  readonly source: OrigineSujet;
  /** Seulement pour l'affichage de la console. */
  readonly nomSite?: string;
}

export type RegleSujet = "meme_annonce" | "meme_acteur" | "secours_lexical" | "saturation_acteur";

export interface DoublonSujet {
  readonly regle: RegleSujet;
  /** Cosinus (0..1) ou, en secours, Jaccard / similarité de titre. */
  readonly score: number;
  readonly avec: SujetActu;
  /** Vrai quand la décision s'est faite sans vecteur. */
  readonly degrade: boolean;
}

// ─── Extraction d'entités ────────────────────────────────────────────────────

const SUFFIXES_SOCIETE = new Set([
  "inc",
  "ltd",
  "llc",
  "corp",
  "corporation",
  "co",
  "plc",
  "gmbh",
  "sa",
  "sas",
  "sarl",
  "ag",
]);
const LIAISONS = new Set(["i", "of", "de", "du", "&"]);
const DEBUTS_DE_PHRASE = new Set(
  (
    "the a an this that these those how why what when where who which today now new here there " +
    "according after before during with without for from in on at by as if while amid following " +
    "report reports announcement announces announced selon annonce annonces apres avant dans " +
    "pour avec sans sur sous par chez voici voila comment pourquoi quand quel quelle quels " +
    "quelles nouveau nouvelle nouveaux nouvelles le la les un une des ce cette ces et mais " +
    "ou donc car aujourd decouvrez lancement"
  ).split(" "),
);
const RE_MAJ = /^\p{Lu}/u;
const RE_SIGLE = /^\p{Lu}[\p{Lu}0-9]+$/u;
const RE_CAMEL = /^(?:\p{Ll}+\p{Lu}|\p{Lu}\p{Ll}+\p{Lu})[\p{L}0-9]*$/u;
const RE_ALNUM = /^(?=\p{L})(?=.*\d)[\p{L}\d-]{3,}$/u;

interface Jeton {
  readonly brut: string;
  readonly net: string;
  readonly coupe: boolean;
}

function nettoyerJeton(brut: string): Jeton {
  const coupe = /[,;:)]$/.test(brut);
  let net = brut.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  net = net.replace(/['’]s$/i, "");
  return { brut, net, coupe };
}

function estFort(net: string): boolean {
  return RE_SIGLE.test(net) || RE_CAMEL.test(net) || RE_ALNUM.test(net);
}

function estMajuscule(net: string): boolean {
  return RE_MAJ.test(net) || estFort(net);
}

function decouperPhrases(texte: string): string[] {
  return texte
    .split(/(?<=[.!?:;])\s+|\s[-–—|]\s/u)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/** Phrase en « Title Case » : la majuscule n'y prouve rien. */
function estTitleCase(jetons: ReadonlyArray<Jeton>): boolean {
  const mots = jetons.filter((j) => /\p{L}{3,}/u.test(j.net));
  if (mots.length < 4) return false;
  return mots.filter((j) => estMajuscule(j.net)).length / mots.length >= 0.7;
}

function normaliserEntite(jetons: ReadonlyArray<string>): string {
  let mots = jetons
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .split(/[^\p{L}\p{N}&-]+/u)
    .filter((m) => m.length > 0);
  while (mots.length > 0 && mots[0] === "the") mots = mots.slice(1);
  while (mots.length > 0 && SUFFIXES_SOCIETE.has(mots[mots.length - 1]!)) mots = mots.slice(0, -1);
  mots = mots.filter((m) => !ENTITES_GENERIQUES.has(m));
  const nom = mots.join(" ").trim();
  return nom.length >= 2 ? nom : "";
}

interface Candidate {
  readonly nom: string;
  readonly fiable: boolean;
}

function entitesDuTexte(texte: string): Candidate[] {
  const sortie: Candidate[] = [];
  for (const phrase of decouperPhrases(texte)) {
    const jetons = phrase
      .split(/\s+/)
      .map(nettoyerJeton)
      .filter((j) => j.net.length > 0);
    const titleCase = estTitleCase(jetons);
    let run: Jeton[] = [];
    let debutRun = 0;
    const clore = (): void => {
      if (run.length === 0) return;
      // Mot d'ouverture courant (« Selon Sevii », « Annonce de Sevii ») : pas un nom propre.
      if (
        debutRun === 0 &&
        !estFort(run[0]!.net) &&
        DEBUTS_DE_PHRASE.has(run[0]!.net.toLowerCase())
      ) {
        run = run.slice(1);
        while (run.length > 0 && LIAISONS.has(run[0]!.net.toLowerCase())) run = run.slice(1);
        debutRun = 1;
        if (run.length === 0) return;
      }
      // Un mot de début de phrase collé à une entité générique (« Today OpenAI … ») n'est pas un nom.
      if (
        debutRun === 0 &&
        run.length >= 2 &&
        !estFort(run[0]!.net) &&
        run
          .slice(1)
          .some((j) => ENTITES_GENERIQUES.has(normaliserEntite([j.net]) || j.net.toLowerCase()))
      ) {
        run = run.slice(1);
        debutRun = 1;
      }
      const noms = run.map((j) => j.net);
      const forts = run.filter((j) => estFort(j.net)).map((j) => j.net);
      const fiable = !titleCase && (debutRun > 0 || run.length >= 2 || forts.length > 0);
      const nom = normaliserEntite(noms);
      if (fiable) {
        if (nom) sortie.push({ nom, fiable: true });
      } else {
        // Majuscule non probante : seuls les jetons « forts » comptent d'office ; le reste ne
        // compte que corroboré ailleurs (voir `extraireEntites`).
        for (const f of forts) {
          const n = normaliserEntite([f]);
          if (n) sortie.push({ nom: n, fiable: true });
        }
        if (nom) sortie.push({ nom, fiable: false });
        for (const j of run) {
          if (estFort(j.net)) continue;
          const n = normaliserEntite([j.net]);
          if (n && n !== nom) sortie.push({ nom: n, fiable: false });
        }
      }
      run = [];
    };
    jetons.forEach((j, i) => {
      if (estMajuscule(j.net)) {
        if (run.length === 0) debutRun = i;
        run.push(j);
        if (j.coupe) clore();
        return;
      }
      const suivant = jetons[i + 1];
      if (
        run.length > 0 &&
        !j.coupe &&
        LIAISONS.has(j.net.toLowerCase()) &&
        suivant &&
        estMajuscule(suivant.net)
      ) {
        run.push(j);
        return;
      }
      clore();
      // Jeton alphanumérique en minuscules (« o3 », « gpt-5 ») : toujours une entité.
      if (RE_ALNUM.test(j.net) || RE_CAMEL.test(j.net)) {
        const n = normaliserEntite([j.net]);
        if (n) sortie.push({ nom: n, fiable: true });
      }
    });
    clore();
  }
  return sortie;
}

function sansDoublons(noms: ReadonlyArray<string>): string[] {
  return Array.from(new Set(noms));
}

/**
 * Entités spécifiques (génériques exclues) de `titre` + `resume`, dans l'ordre d'apparition.
 * Une majuscule en début de phrase (ou dans un titre en « Title Case ») n'est retenue que si le
 * même nom apparaît ailleurs avec une majuscule probante.
 */
export function extraireEntites(titre: string, resume: string = ""): string[] {
  const cands = [...entitesDuTexte(titre), ...entitesDuTexte(resume)];
  const fiables = new Set(cands.filter((c) => c.fiable).map((c) => c.nom));
  return sansDoublons(cands.filter((c) => c.fiable || fiables.has(c.nom)).map((c) => c.nom));
}

/** Entités du titre seul, avec la corroboration du résumé : l'acteur principal est la première. */
export function extraireEntitesTitre(titre: string, resume: string = ""): string[] {
  const toutes = extraireEntites(titre, resume);
  const dansTitre = new Set(extraireEntites(titre, ""));
  const corrobore = new Set(toutes);
  // Entités du titre seul, puis celles que le résumé corrobore et que le titre contient.
  const titreNorm = normaliserSujet(titre);
  const ordre = toutes.filter(
    (e) =>
      dansTitre.has(e) ||
      (corrobore.has(e) && ` ${titreNorm} `.includes(` ${normaliserSujet(e)} `)),
  );
  return sansDoublons(ordre);
}

// ─── Vecteurs ────────────────────────────────────────────────────────────────

export function encoderEmb(v: ReadonlyArray<number>): string {
  return Buffer.from(new Float32Array(v).buffer).toString("base64");
}

export function decoderEmb(b64: unknown): number[] | null {
  if (typeof b64 !== "string" || b64.length === 0) return null;
  try {
    const buf = Buffer.from(b64, "base64");
    if (buf.byteLength === 0 || buf.byteLength % 4 !== 0) return null;
    const copie = new Uint8Array(buf);
    return Array.from(new Float32Array(copie.buffer));
  } catch {
    return null;
  }
}

function cosinus(a: ReadonlyArray<number>, b: ReadonlyArray<number>): number | null {
  if (a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  const d = Math.sqrt(na) * Math.sqrt(nb);
  return d > 0 ? dot / d : null;
}

// ─── Lexique ─────────────────────────────────────────────────────────────────

const MOTS_VIDES = new Set(
  (
    "the and for with from that this these those into onto over under about after before " +
    "will would could should have has had are was were been being its their they them you your " +
    "our out not but than then also more most new now how why what when where who which says said " +
    "just can may via per one two " +
    "les des une aux dans pour avec sans sur sous par chez est sont ont etait ete etre cette ces " +
    "son sa ses leur leurs nos vos notre votre vous nous qui que quoi dont mais donc car plus " +
    "moins tres aussi comme entre vers apres avant depuis lors tout tous toute toutes"
  ).split(" "),
);

function motsSignificatifs(t: string): Set<string> {
  return new Set(
    normaliserSujet(t)
      .split(" ")
      .filter((m) => m.length >= 3 && !MOTS_VIDES.has(m)),
  );
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let commun = 0;
  for (const m of a) if (b.has(m)) commun++;
  return commun / (a.size + b.size - commun);
}

export function jaccardTitres(a: string, b: string): number {
  return jaccard(motsSignificatifs(a), motsSignificatifs(b));
}

// ─── Décision ────────────────────────────────────────────────────────────────

export interface CandidatSujet {
  readonly titreSource: string;
  readonly entites: ReadonlyArray<string>;
  readonly entitesTitre?: ReadonlyArray<string>;
  readonly emb: ReadonlyArray<number> | null;
}

function entitesTitreDe(s: {
  titreSource: string;
  entitesTitre?: ReadonlyArray<string>;
}): ReadonlyArray<string> {
  return s.entitesTitre ?? extraireEntites(s.titreSource, "");
}

function communes(a: ReadonlyArray<string>, b: ReadonlyArray<string>): string[] {
  const set = new Set(b);
  return a.filter((e) => set.has(e));
}

/** « Angle distinct » : chaque titre porte une entité spécifique que l'autre n'a pas. */
function angleDistinct(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
  return a.some((e) => !b.includes(e)) && b.some((e) => !a.includes(e));
}

/**
 * Le candidat est-il le même sujet qu'un item du corpus ? Premier verdict par ordre de priorité
 * (R1 > R2 > R3 > R4), à score maximal dans une même règle. Ne lève jamais.
 */
export function detecterMemeSujet(
  cand: CandidatSujet,
  corpus: ReadonlyArray<SujetActu>,
): DoublonSujet | null {
  const entTitreCand = entitesTitreDe(cand);
  let r1: DoublonSujet | null = null;
  let r2: DoublonSujet | null = null;
  let r3: DoublonSujet | null = null;

  for (const autre of corpus) {
    const entTitreAutre = entitesTitreDe(autre);
    const communesE = communes(cand.entites, autre.entites);
    const s = cand.emb && autre.emb ? cosinus(cand.emb, autre.emb) : null;
    const distinct = angleDistinct(entTitreCand, entTitreAutre);

    if (s !== null) {
      if (s >= SEUILS_SUJET_ACTU.COS_MEME_ANNONCE) {
        if (!r1 || s > r1.score)
          r1 = { regle: "meme_annonce", score: s, avec: autre, degrade: false };
      } else if (communesE.length > 0 && s >= SEUILS_SUJET_ACTU.COS_MEME_ACTEUR && !distinct) {
        if (!r2 || s > r2.score)
          r2 = { regle: "meme_acteur", score: s, avec: autre, degrade: false };
      }
      continue;
    }

    // Secours sans vecteur (pour cette paire).
    const l = jaccardTitres(cand.titreSource, autre.titreSource);
    let secours: number | null = null;
    if (communesE.length > 0 && l >= SEUILS_SUJET_ACTU.JACCARD_SECOURS && !distinct) secours = l;
    if (secours === null) {
      const d = detecterDoublonSujet({ titre: cand.titreSource }, [
        { titre: autre.titreSource, slug: "", source: "en_file" },
      ]);
      if (d) secours = Math.max(l, levenshteinSimilarity(cand.titreSource, autre.titreSource));
    }
    if (secours !== null && (!r3 || secours > r3.score)) {
      r3 = { regle: "secours_lexical", score: secours, avec: autre, degrade: true };
    }
  }

  if (r1) return r1;
  if (r2) return r2;
  if (r3) return r3;

  // R4 — saturation : déjà MAX_PAR_ACTEUR actualités du même acteur principal dans la fenêtre.
  const principal = entTitreCand[0];
  if (principal) {
    const memes = corpus.filter((a) => entitesTitreDe(a)[0] === principal);
    if (memes.length >= SEUILS_SUJET_ACTU.MAX_PAR_ACTEUR) {
      return {
        regle: "saturation_acteur",
        score: 1,
        avec: memes[memes.length - 1]!,
        degrade: cand.emb === null,
      };
    }
  }
  return null;
}
