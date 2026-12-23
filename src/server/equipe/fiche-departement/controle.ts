// Fiche locale par département (LOCAL-1, 1.3) : contrôle de ce que le modèle rend.
//
// Module PUR (aucune entrée-sortie). Principe : le modèle PROPOSE, ce module DÉCIDE. Chaque élément est RETIRÉ
// dès qu'une condition manque ; rien n'est « corrigé » ni complété. Aucune phrase du modèle n'est conservée :
// seuls survivent des clés d'une liste fermée, de courts libellés vérifiés et des preuves vérifiées.
//
// Un élément n'est gardé que si sa preuve :
//  - est en https sur un domaine de la liste blanche ;
//  - désigne une page réellement LUE (par `web_fetch`) pendant l'appel, dont le texte est exploitable ;
//  - porte un extrait qui se retrouve dans le texte de cette page, sans donnée de personne ni de société ;
//  - parle du bon département : son nom (ou son code entre parenthèses) DANS l'extrait, ou une page propre au
//    département (code explicite dans l'adresse, ou sous-domaine à son nom) ; aucun AUTRE département nommé.
// L'organisme se déduit du domaine de la page (table à nous) : le texte du modèle est ignoré.
// Et selon l'élément : chiffre = valeur, année et mot-clé de l'indicateur DANS l'extrait (unité, bornes : table
// fermée par `IdChiffre`) ; métier = liste fermée (`metiers.ts`) et présent dans l'extrait ; ville = uniquement
// celles de `ctx.villesDuDepartement`.

import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { tousLesCodesDepartement } from "@/lib/equipe/departements-limitrophes";
import { organismeDepuisUrl } from "./domaines";
import { metierConnu, metierDansTexte } from "./metiers";
import {
  ChiffreSchema,
  IDS_CHIFFRES,
  LIBELLES_CHIFFRES,
  MAX_EXTRAIT,
  MAX_LIBELLE_METIER,
  MetierSchema,
  REGLES_CHIFFRES,
  MAX_CHIFFRES,
  MAX_METIERS,
  MAX_SECTEURS,
  MAX_VILLES,
  MOTS_SECTEURS,
  SecteurSchema,
  SEUILS_PUBLICATION,
  VERSION_FICHE,
  VilleSchema,
  secteurConnu,
  type FicheDepartement,
  type IdChiffre,
  type Preuve,
} from "./schema";

/** Une page réellement ouverte pendant l'appel. `texte` nul ou vide : page illisible (PDF, JavaScript, base64). */
export interface PageLue {
  url: string;
  texte: string | null;
}

export interface ContexteControle {
  code: string;
  /** Nom du département sans article (« Ain », « Hautes-Alpes »). */
  nomDepartement: string;
  /**
   * Communes du département connues du site : celles de la table `CommuneGeo` (nom ; le slug de la page ville
   * est facultatif). Seules ces villes peuvent figurer dans la fiche.
   */
  villesDuDepartement: ReadonlyArray<{ nom: string; slug?: string | null }>;
  maintenant: Date;
  /** Nombre d'essais déjà faits avant celui-ci. */
  essais: number;
}

export interface ResultatControle {
  fiche: FicheDepartement;
  motifs: string[];
  publiable: boolean;
}

/** Ancienneté maximale d'un chiffre, en années. */
export const ANNEES_MAX_CHIFFRE = 6;
/** Longueur minimale d'un extrait : en dessous, la recherche dans la page ne prouve rien. */
export const MIN_EXTRAIT = 12;
/** Longueur minimale d'un texte de page pour être jugé lisible. */
const MIN_TEXTE_PAGE = 200;

// ── Normalisation ─────────────────────────────────────────────────────────────

/** Espaces insécables et fines, apostrophes typographiques, espaces multiples, casse : comparaison tolérante. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFC")
    .replace(/[\u00a0\u202f\u2009\u2007\u200b\ufeff]/g, " ")
    .replace(/[\u2018\u2019\u02bc\u2032`´]/g, "'")
    .replace(/[\u2010\u2011\u2012\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sansFragment(url: string): string {
  const i = url.indexOf("#");
  return i >= 0 ? url.slice(0, i) : url;
}

/** Une page rendue en base64 ou en PDF brut n'a pas de texte contrôlable. */
function texteLisible(t: string | null): t is string {
  if (typeof t !== "string") return false;
  const s = t.trim();
  if (s.length < MIN_TEXTE_PAGE) return false;
  if (s.startsWith("%PDF")) return false;
  const espaces = (s.match(/\s/g) ?? []).length;
  if (/^[A-Za-z0-9+/=\s]+$/.test(s) && espaces / s.length < 0.01) return false;
  return true;
}

/** Consigne hostile ou balisage dans un texte qui vient du modèle ou d'une page. */
const MOTIF_HOSTILE =
  /ignor(e|ez)\b.{0,40}\b(instruction|consigne|prompt|regle|règle)|(previous|prior|above|pr[ée]c[ée]dent)\w*\s+(instruction|consigne)s?|system\s*prompt|prompt\s+syst[eè]me|you\s+(must|are\s+now)|tu\s+dois|vous\s+devez|nouvelle\s+(instruction|consigne)|<\s*\/?\s*(script|system|assistant|user|tool)|\b(assistant|claude|openai|chatgpt)\b\s*:|https?:\/\//i;

const LIBELLE_PERMIS = /^[\p{L}\p{N} '’\-/&(),.]+$/u;

// ── Preuve ────────────────────────────────────────────────────────────────────

interface PreuveBrute {
  url?: unknown;
  organisme?: unknown;
  extrait?: unknown;
}

function motsDeNom(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sansAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Noms de département qui ne suffisent PAS à désigner le département : ils sont une partie d'un autre nom
 * (« Loire » dans « Pays de la Loire », « Marne » dans « Haute-Marne »), un point cardinal ou un mot courant
 * (« Nord », « Somme », « Cher », « Lot »), un fleuve, une ville. Ils exigent le code ou une page propre.
 */
export const NOMS_AMBIGUS: ReadonlySet<string> = new Set([
  "nord",
  "loire",
  "marne",
  "vienne",
  "seine",
  "meuse",
  "moselle",
  "garonne",
  "charente",
  "savoie",
  "manche",
  "aube",
  "cher",
  "lot",
  "var",
  "allier",
  "somme",
  "creuse",
  "orne",
  "eure",
  "indre",
  "paris",
  "jura",
]);

const MOT_ENTIER = (n: string, drapeaux = "u") =>
  new RegExp(`(?<![\\p{L}\\d-])${motsDeNom(n)}(?![\\p{L}\\d-])`, drapeaux);

/** Mot-clé de secteur : mot entier (pluriel en -s ou -x admis), jamais le début ou le milieu d'un autre mot. */
function motSecteurDansTexte(mot: string, texteSansAccents: string): boolean {
  return new RegExp(`(?<![\\p{L}\\d-])${motsDeNom(mot)}[sx]?(?![\\p{L}\\d-])`, "u").test(
    texteSansAccents,
  );
}

/** Le nom propre du département (sans accents, en minuscules) est un mot entier de l'extrait. */
function extraitCiteLeNom(extrait: string, nom: string): boolean {
  const n = normaliser(sansAccents(nom));
  if (n.length < 2 || NOMS_AMBIGUS.has(n)) return false;
  return MOT_ENTIER(n).test(normaliser(sansAccents(extrait)));
}

/** Le code figure entre parenthèses : « (38) », « (2A) ». */
function extraitCiteLeCode(extrait: string, code: string): boolean {
  return new RegExp(`\\(\\s*${motsDeNom(code.toLowerCase())}\\s*\\)`).test(extrait.toLowerCase());
}

/**
 * La page est propre au département : code comme jeton explicite du chemin ou des paramètres (`dep-38`,
 * `departement/38`, `?dep=38`), ou sous-domaine à son nom (`isere.gouv.fr`). Un simple nombre égal au code
 * (jour, numéro de page) ne suffit pas.
 */
function urlPropreAuDepartement(url: string, ctx: ContexteControle): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const c = motsDeNom(ctx.code.toLowerCase());
  const chemin = `${u.pathname}${u.search}`.toLowerCase();
  if (new RegExp(`(?<![a-z])(?:dep|departement|dpt)[-=/_]${c}(?![a-z0-9])`).test(chemin))
    return true;
  const etiquette = normaliser(sansAccents(ctx.nomDepartement)).replace(/[^a-z0-9]+/g, "-");
  const hote = u.hostname.toLowerCase().split(".");
  return etiquette.length > 1 && hote.slice(0, -2).includes(etiquette);
}

/** Noms (sans accents, avec leur casse) des AUTRES départements, calculés une fois. */
const AUTRES_NOMS: ReadonlyArray<{ code: string; nom: string }> = tousLesCodesDepartement()
  .map((code) => ({ code, nom: sansAccents(nomDepartementSansArticle(code) ?? "") }))
  .filter((d) => d.nom.length >= 2);

/**
 * Un autre département est nommé dans l'extrait. Comparé avec la CASSE (un nom propre) pour ne pas confondre
 * « Somme », « Cher » ou « Aube » avec un mot courant ; « Pays de la Loire » nomme « Loire ».
 */
function autreDepartementNomme(extrait: string, ctx: ContexteControle): boolean {
  const texte = sansAccents(extrait.normalize("NFC"));
  const propre = normaliser(sansAccents(ctx.nomDepartement));
  for (const d of AUTRES_NOMS) {
    if (d.code === ctx.code || normaliser(d.nom) === propre) continue;
    if (MOT_ENTIER(d.nom).test(texte) || MOT_ENTIER(d.nom.toUpperCase()).test(texte)) return true;
  }
  return false;
}

/** Données de personne ou de société qu'un extrait n'a pas à contenir. */
const MOTIF_CIVILITE =
  /(?<![\p{L}\d])(?:monsieur|madame|mademoiselle|mme|mlle|mr|docteur|ma[iî]tre)\s+[\p{L}][\p{L}'’-]+/iu;
// Abréviations : la majuscule du nom est exigée (« me » seul est un pronom).
const MOTIF_CIVILITE_STRICT = /(?<![\p{L}\d])(?:M\.|MM\.|Dr\.?|Pr\.?|Me)\s+\p{Lu}[\p{L}'’-]+/u;
const MOTIF_FORME_JURIDIQUE =
  /(?<![\p{L}\d])(?:SASU?|SARL|EURL|SA|SCI|SNC|SCOP|SELARL|SELAS|SCM|S\.A\.S\.?|S\.A\.R\.L\.?|S\.A\.)(?![\p{L}\d])/u;
const MOTIF_SIREN = /(?<!\d)\d{3}[\s.]?\d{3}[\s.]?\d{3}(?:[\s.]?\d{5})?(?!\d)|\bsiren\b|\bsiret\b/i;
const MOTIF_EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const MOTIF_TELEPHONE = /(?<!\d)(?:\+33|0033|0)\s?[1-9](?:[\s.-]?\d{2}){4}(?!\d)/;

function extraitContientDonneesPersonnelles(extrait: string): boolean {
  const t = extrait.normalize("NFC").replace(/[\u00a0\u202f\u2009\u2007]/g, " ");
  return (
    MOTIF_CIVILITE.test(t) ||
    MOTIF_CIVILITE_STRICT.test(t) ||
    MOTIF_FORME_JURIDIQUE.test(t) ||
    MOTIF_SIREN.test(t) ||
    MOTIF_EMAIL.test(t) ||
    MOTIF_TELEPHONE.test(t)
  );
}

interface VerifPreuve {
  ok: boolean;
  motif?: string;
  preuve?: Preuve;
  pageNorm?: string;
}

function verifierPreuve(
  brute: unknown,
  pages: ReadonlyMap<string, string | null>,
  ctx: ContexteControle,
): VerifPreuve {
  if (brute === null || typeof brute !== "object") return { ok: false, motif: "preuve_absente" };
  const p = brute as PreuveBrute;
  // Domaine de la liste blanche, hors exclusions (`data.gouv.fr`, annuaires) : l'organisme s'en déduit.
  const organisme = typeof p.url === "string" ? organismeDepuisUrl(p.url) : null;
  if (typeof p.url !== "string" || organisme === null)
    return { ok: false, motif: "url_hors_liste" };
  const url = sansFragment(p.url);
  if (!pages.has(url)) return { ok: false, motif: "page_non_lue" };
  const texte = pages.get(url) ?? null;
  if (!texteLisible(texte)) return { ok: false, motif: "page_sans_texte" };
  if (typeof p.extrait !== "string" || p.extrait.length > MAX_EXTRAIT) {
    return { ok: false, motif: "extrait_invalide" };
  }
  if (MOTIF_HOSTILE.test(p.extrait)) return { ok: false, motif: "texte_suspect" };
  const extrait = p.extrait.trim();
  const extraitNorm = normaliser(extrait);
  if (extraitNorm.length < MIN_EXTRAIT) return { ok: false, motif: "extrait_invalide" };
  const pageNorm = normaliser(texte);
  if (!pageNorm.includes(extraitNorm)) return { ok: false, motif: "extrait_introuvable" };
  if (extraitContientDonneesPersonnelles(extrait)) {
    return { ok: false, motif: "extrait_donnees_personnelles" };
  }
  // Lien au département : un AUTRE département nommé dans l'extrait refuse tout ; sinon le nom (ou le code
  // entre parenthèses) doit être DANS l'extrait, ou la page doit être propre au département.
  if (autreDepartementNomme(extrait, ctx)) return { ok: false, motif: "autre_departement_nomme" };
  if (
    !extraitCiteLeNom(extrait, ctx.nomDepartement) &&
    !extraitCiteLeCode(extrait, ctx.code) &&
    !urlPropreAuDepartement(url, ctx)
  ) {
    return { ok: false, motif: "departement_non_cite" };
  }
  if (!estGrenobleAutorise(ctx.code, extrait)) {
    return { ok: false, motif: "grenoble_hors_38" };
  }
  return {
    ok: true,
    pageNorm,
    preuve: {
      url,
      organisme,
      extrait,
      // Date de LECTURE, posée par nous : le modèle ne la choisit pas.
      consulteLe: ctx.maintenant.toISOString().slice(0, 10),
    },
  };
}

/** Grenoble n'est accepté que pour le code 38. */
function estGrenobleAutorise(code: string, texte: string): boolean {
  return code === "38" || !/grenoble/i.test(texte.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

// ── Valeurs d'un chiffre ──────────────────────────────────────────────────────

/** La valeur apparaît dans l'extrait, sous une écriture française courante (espaces de milliers, virgule). */
export function valeurDansExtrait(valeur: number, extrait: string): boolean {
  const base = normaliser(extrait);
  // « 1 234 567 » et « 1.234.567 » deviennent « 1234567 » ; une virgule décimale devient un point.
  const compact = base.replace(/(?<=\d)[ .](?=\d{3}(?!\d))/g, "").replace(/(?<=\d),(?=\d)/g, ".");
  const candidats = new Set<string>([String(valeur)]);
  // « 7,0 % » : une valeur entière peut s'écrire avec une décimale nulle.
  candidats.add(valeur.toFixed(1));
  for (const c of candidats) {
    const re = new RegExp(`(?<![\\d.])${motsDeNom(c)}(?![\\d]|\\.\\d)`);
    if (re.test(compact)) return true;
  }
  return false;
}

function anneeDansTexte(annee: number, texteNorm: string): boolean {
  return new RegExp(`(?<!\\d)${annee}(?!\\d)`).test(texteNorm);
}

/** Années (1990-2100) écrites dans un texte, sans doublon. */
function anneesDuTexte(texteNorm: string): Set<number> {
  const r = new Set<number>();
  for (const m of texteNorm.matchAll(/(?<![\d.,])(19[9]\d|20\d{2}|2100)(?![\d])/g))
    r.add(Number(m[1]));
  return r;
}

/** Segments d'un extrait : phrase, ligne ou proposition (virgule suivie d'une espace ; pas « 6,2 »). */
function segmentsDe(extrait: string): string[] {
  return extrait
    .split(/[\n\r;]+|(?<=[.!?])\s+|,\s+/)
    .map((x) => normaliser(x))
    .filter((x) => x.length > 0);
}

/**
 * L'extrait relie la valeur à l'année. Une seule année dans l'extrait : elle suffit. Plusieurs années : la
 * valeur et l'année doivent être dans le MÊME segment, et ce segment ne nomme aucune autre année.
 */
function valeurLieeAnnee(valeur: number, annee: number, extrait: string): boolean {
  const norm = normaliser(extrait);
  if (!anneeDansTexte(annee, norm)) return false;
  if (anneesDuTexte(norm).size <= 1) return valeurDansExtrait(valeur, extrait);
  return segmentsDe(extrait).some((seg) => {
    if (!anneeDansTexte(annee, seg) || !valeurDansExtrait(valeur, seg)) return false;
    return [...anneesDuTexte(seg)].every((a) => a === annee);
  });
}

// ── Chiffre rattaché à SON indicateur ─────────────────────────────────────────

interface Nombre {
  valeur: number;
  debut: number;
  fin: number;
  /** Écrit sans séparateur de milliers ni décimale, sur quatre chiffres entre 1990 et 2100. */
  annee: boolean;
  /** Seul entre parenthèses, sur trois chiffres au plus (« (38) ») : le code du département, pas un chiffre. */
  code: boolean;
}

/** Les nombres d'un texte (sans accents, minuscules), avec leur position. Mêmes écritures que `valeurDansExtrait`. */
function nombresDe(texte: string): Nombre[] {
  const r: Nombre[] = [];
  const re = /\d{1,3}(?:[ .]\d{3})+(?:,\d+)?(?!\d)|(?<!km)\d+(?:[.,]\d+)?/g; // LOCAL-1O : le « 2 » de « km2 » n'est pas un nombre.
  for (const m of texte.matchAll(re)) {
    const brut = m[0];
    const debut = m.index ?? 0;
    const valeur = Number(brut.replace(/[ .]/g, "").replace(",", "."));
    if (!Number.isFinite(valeur)) continue;
    const entier = /^\d{4}$/.test(brut);
    r.push({
      valeur,
      debut,
      fin: debut + brut.length,
      annee: entier && valeur >= 1990 && valeur <= 2100,
      code:
        /^\d{1,3}$/.test(brut) &&
        /\(\s*$/.test(texte.slice(0, debut)) &&
        /^\s*[ab]?\s*\)/.test(texte.slice(debut + brut.length)),
    });
  }
  return r;
}

/** Phrases d'un extrait (coupe sur . ; ! ? et fin de ligne, pas sur le point d'un nombre « 1.280.000 »). */
function phrasesDe(extrait: string): string[] {
  return sansAccents(extrait)
    .split(/[\n\r;!?]+|(?<!\d)\.|\.(?!\d)/)
    .map((x) => normaliser(x))
    .filter((x) => x.length > 0);
}

/** Propositions d'un extrait : phrase, ligne, virgule suivie d'une espace, point-virgule et « et ». */
function propositionsDe(extrait: string): string[] {
  return (
    sansAccents(extrait)
      .split(/[\n\r;]+|(?<=[.!?])\s+|,\s+|\s+et\s+/)
      // LOCAL-1O : le point qui clôt une phrase n'appartient pas à la proposition (« 2021. » = « 2021 »).
      .map((x) => normaliser(x).replace(/(?<=\d|[a-z])[.!?]+$/, ""))
      .filter((x) => x.length > 0)
  );
}

/**
 * LOCAL-1M : la phrase qui contient la proposition `i`, choisie par POSITION (la n-ième proposition identique),
 * jamais par inclusion de texte (« 1 450 000 » contient « 450 000 »).
 */
function phraseDe(phrases: string[], props: string[], i: number): string {
  const rang = props.slice(0, i).filter((p) => p === props[i]).length;
  let vu = 0;
  for (const ph of phrases) {
    for (const q of propositionsDe(ph)) {
      if (q !== props[i]) continue;
      if (vu === rang) return ph;
      vu++;
    }
  }
  return props[i]!;
}

interface Occurrence {
  debut: number;
  fin: number;
}

function occurrencesDeMots(texte: string, mots: readonly string[]): Occurrence[] {
  const r: Occurrence[] = [];
  for (const mot of mots) {
    const re = new RegExp(`(?<![a-z])${motsDeNom(mot)}`, "g");
    for (const m of texte.matchAll(re)) {
      r.push({ debut: m.index ?? 0, fin: (m.index ?? 0) + m[0].length });
    }
  }
  return r;
}

/** Écart (en caractères) entre deux plages ; 0 si elles se touchent ou se recouvrent. */
function ecart(a: Occurrence, b: Occurrence): number {
  if (a.fin <= b.debut) return b.debut - a.fin;
  if (b.fin <= a.debut) return a.debut - b.fin;
  return 0;
}

/** Écart maximal entre le mot-clé de l'indicateur et un mot-clé d'un autre qui le complète (« créations d'entreprises »). */
const ECART_COMPLEMENT = 10;

/**
 * Liste FERMÉE, par indicateur, des mots (normalisés) d'un autre indicateur qui peuvent suivre son mot-clé de
 * près sans en faire un autre indicateur (« créations d'entreprises », « offres d'emploi »). Tout autre mot-clé
 * voisin refuse la valeur (« créations d'emplois »).
 */
const COMPLEMENTS_ADMIS: Readonly<Partial<Record<IdChiffre, readonly string[]>>> = {
  creations_entreprises: ["entreprise"],
  offres_emploi: ["emploi"],
};

/** Formes dérivées du mot-clé propre qui, collées APRÈS le complément, le rattachent à l'indicateur (« entreprises créées »). */
const DERIVES_APRES_COMPLEMENT: Readonly<Partial<Record<IdChiffre, readonly string[]>>> = {
  creations_entreprises: ["cree"],
};

/** Le complément `c` suit de près (≤ ECART_COMPLEMENT) l'un des mots-clés propres `propres`. */
function collePropre(c: Occurrence, propres: readonly Occurrence[]): boolean {
  return propres.some((p) => p.fin <= c.debut && c.debut - p.fin <= ECART_COMPLEMENT);
}

/**
 * Le complément `c` de `texte` est rattaché à l'indicateur `id` : il suit de près un de ses mots-clés propres, ou
 * il est suivi de près d'une forme dérivée (« entreprises créées »). Un complément seul ne l'est jamais.
 */
function complementRattache(texte: string, id: IdChiffre, c: Occurrence): boolean {
  const propres = occurrencesDeMots(texte, REGLES_CHIFFRES[id].mots);
  if (collePropre(c, propres)) return true;
  return occurrencesDeMots(texte, DERIVES_APRES_COMPLEMENT[id] ?? []).some(
    (d) => d.debut >= c.fin && d.debut - c.fin <= ECART_COMPLEMENT,
  );
}

/** Occurrences de mots-clés des AUTRES indicateurs, hors compléments du mot-clé propre (« créations d'entreprises »). */
function motsAutresIndicateurs(texte: string, id: IdChiffre, propres: Occurrence[]): Occurrence[] {
  const autres = IDS_CHIFFRES.filter((i) => i !== id).flatMap((i) => REGLES_CHIFFRES[i].mots);
  const admis = occurrencesDeMots(texte, COMPLEMENTS_ADMIS[id] ?? []);
  return occurrencesDeMots(texte, autres).filter(
    (o) =>
      !admis.some(
        (a) =>
          a.debut === o.debut &&
          propres.some((p) => p.fin <= o.debut && o.debut - p.fin <= ECART_COMPLEMENT),
      ),
  );
}

/** Marqueurs de sous-ensemble (liste fermée, mots entiers, sans accents) : la valeur ne vaut plus pour tout le département. */
const MARQUEURS_SOUS_ENSEMBLE: readonly string[] = [
  "dont",
  "chez les",
  "parmi",
  "moins de",
  "plus de",
  "metropole",
  "agglomeration",
  "zone d'emploi",
  "bassin",
  "commune",
  "femmes",
  "hommes",
  "jeunes",
  "soit",
  "prefecture",
];

/** Mots (préfixes) interdits dans la proposition, par indicateur : ils changent ce que le nombre mesure. */
const MOTS_INTERDITS: Readonly<Partial<Record<IdChiffre, readonly string[]>>> = {
  emploi_salarie: ["demandeur", "taux", "chomeur"],
  population: [
    "activ",
    "gagn",
    "perd",
    "hausse",
    "baisse",
    "augment",
    "diminu",
    "evolution",
    "variation",
  ],
};

const MOIS =
  /^\s*(?:er\s+)?(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)/;

function contientMotEntier(texte: string, mot: string): boolean {
  return new RegExp(`(?<![a-z])${motsDeNom(mot)}(?![a-z])`).test(texte);
}

/** LOCAL-1O : unités et noms (liste fermée, minuscules, sans accents) qui ne sont jamais ceux d'un indicateur du registre. */
const UNITES_SANS_RAPPORT: readonly string[] = [
  "habitants? par km(?:²|2)",
  "habitants?\\s*/\\s*km(?:²|2)",
  "hab\\.?\\s*/\\s*km(?:²|2)",
  "communes?",
  "km(?:²|2)",
];

/**
 * LOCAL-1O : le nombre est suivi d'une unité ou d'un nom qui n'est PAS celui de l'indicateur `id` (communes, km²,
 * densité, mot-clé d'un AUTRE indicateur) : ce n'est pas une valeur concurrente. Sans unité, ou avec le mot-clé
 * de `id`, le nombre reste concurrent.
 */
function aUneAutreUnite(texte: string, n: Nombre, id: IdChiffre): boolean {
  const suite = texte.slice(n.fin);
  // Un mot complément admis (« entreprises » pour les créations d'entreprises) n'est neutralisé que s'il suit de
  // près (≤ ECART_COMPLEMENT) un mot-clé PROPRE de `id` dans la proposition : la position compte, pas le préfixe.
  const complements = occurrencesDeMots(texte, COMPLEMENTS_ADMIS[id] ?? []);
  const debutSuite = n.fin + (/^\s*/.exec(suite)?.[0].length ?? 0);
  const complementColle = complements.some(
    (c) => c.debut === debutSuite && complementRattache(texte, id, c),
  );
  const siens = complementColle ? (COMPLEMENTS_ADMIS[id] ?? []).map(sansAccents) : [];
  const mots = IDS_CHIFFRES.filter((i) => i !== id)
    .flatMap((i) => REGLES_CHIFFRES[i].mots)
    .filter((m) => !siens.some((c) => sansAccents(m).startsWith(c)));
  const fermee = [...UNITES_SANS_RAPPORT, ...mots.map((m) => `${motsDeNom(m)}[a-z]*`)];
  if (!new RegExp(`^\\s*(?:${fermee.join("|")})(?![a-z])`).test(suite)) return false;
  // Le mot-clé du même indicateur (« habitants par km² » mis à part) garde sa valeur concurrente.
  const propres = REGLES_CHIFFRES[id].mots;
  const densite = /^\s*(?:habitants?|hab\.?)\s*(?:par|\/)\s*km(?:²|2)/.test(suite);
  if (densite) return true;
  return !propres.some((m) => new RegExp(`^\\s*${motsDeNom(m)}`).test(suite));
}

/** Nombres d'une proposition qui peuvent être une valeur d'indicateur : ni année, ni code de département, ni jour de date. */
function valeursPossibles(texte: string, id: IdChiffre): number[] {
  return nombresDe(texte)
    .filter(
      (n) => !n.annee && !n.code && !MOIS.test(texte.slice(n.fin)) && !aUneAutreUnite(texte, n, id),
    )
    .map((n) => n.valeur);
}

/**
 * Règles de LOCAL-1J, une fois la valeur rattachée à sa proposition (`texte`) et au mot-clé (`portee`).
 * Moins de chiffres plutôt qu'un faux chiffre.
 */
function motifRenforce(
  valeur: number,
  annee: number,
  id: IdChiffre,
  texte: string,
  portee: string,
  hits: Occurrence[],
  candidats: Nombre[],
  props: string[],
  toutes: readonly string[],
): string | null {
  if (MARQUEURS_SOUS_ENSEMBLE.some((m) => contientMotEntier(texte, m)))
    return "chiffre_sous_ensemble";
  const compl = COMPLEMENTS_ADMIS[id];
  if (compl && compl.length > 0) {
    const mots = occurrencesDeMots(portee, compl);
    const ok = hits.some((h) =>
      mots.some((m) => m.debut >= h.fin && m.debut - h.fin <= ECART_COMPLEMENT),
    );
    if (!ok) return "chiffre_complement_absent";
  }
  const interdits = MOTS_INTERDITS[id] ?? [];
  if (
    interdits.length > 0 &&
    (occurrencesDeMots(texte, interdits).length > 0 ||
      occurrencesDeMots(portee, interdits).length > 0)
  )
    return "chiffre_mot_interdit_pour_l_indicateur";
  if (id !== "taux_chomage") {
    const sansPourcent = candidats.filter(
      (n) => !/^\s*(?:%|points?(?![a-z]))/.test(texte.slice(n.fin)),
    );
    if (sansPourcent.length === 0) return "chiffre_pourcentage_hors_taux_de_chomage";
  }
  // Unicité : tous les nombres rattachés au mot-clé de l'indicateur, sur tout l'extrait.
  const autres = new Map<number, string[]>();
  for (let j = 0; j < props.length; j++) {
    const pj = props[j]!;
    let kj = j;
    while (kj > 0 && occurrencesDeMots(props[kj]!, toutes).length === 0) kj--;
    const porteMot = occurrencesDeMots(pj, REGLES_CHIFFRES[id].mots).length > 0;
    const serie =
      occurrencesDeMots(pj, toutes).length === 0 &&
      occurrencesDeMots(props[kj]!, REGLES_CHIFFRES[id].mots).length > 0;
    if (!porteMot && !serie) continue;
    for (const v of valeursPossibles(pj, id)) {
      if (v === valeur) continue;
      autres.set(v, [...(autres.get(v) ?? []), pj]);
    }
  }
  if (autres.size > 0) {
    if (!anneeDansTexte(annee, texte)) return "chiffre_plusieurs_valeurs_pour_l_indicateur";
    for (const lieux of autres.values()) {
      const ok = lieux.some((pj) => {
        const ans = anneesDuTexte(pj);
        return ans.size > 0 && !ans.has(annee);
      });
      if (!ok) return "chiffre_plusieurs_valeurs_pour_l_indicateur";
    }
  }
  return null;
}

// ── Liste blanche de tournures (LOCAL-1K) ─────────────────────────────────────

/** Contexte utile à la liste blanche : nom du département et communes connues. */
type ContexteTournure = Pick<ContexteControle, "nomDepartement" | "villesDuDepartement"> & {
  code?: string;
};

/** Échelles autres que le département, variations et autres unités (préfixes de mots, sans accents). */
const ECHELLES_REFUSEES: readonly string[] = [
  "nation",
  "region",
  "france",
  "metropol",
  "moyenne",
  "commun",
  "agglo",
  "bassin",
  "zone",
  "aire",
  "ville",
  "chef-lieu",
  "prefecture",
  "canton",
  "arrondissement",
  "epci",
  "intercommun",
  "communaute",
  "unite urbaine",
  "rural",
  "ruraux",
  "urbain",
  "nord",
  "sud",
  "ouest",
];
const VARIATIONS_REFUSEES: readonly string[] = [
  "gagn",
  "perd",
  "perte",
  "hausse",
  "baisse",
  "augment",
  "diminu",
  "progress",
  "recul",
  "evolution",
  "variation",
  "suppl",
  "nouveau",
  "nouvel",
  "cree",
  "supprim",
  "solde",
  "net",
  "de plus",
  "en moins",
  "point",
];
const UNITES_REFUSEES: readonly string[] = [
  "km",
  "densit",
  "actif",
  "menage",
  "logement",
  "eleve",
  "etudiant",
  "longue duree",
  "defaillance",
  "individuel",
  "non pourvu",
  "durable",
  "interim",
];

function prefixeDans(texte: string, prefixes: readonly string[]): boolean {
  return prefixes.some((m) => new RegExp(`(?<![a-z])${motsDeNom(m)}`).test(texte));
}

const NOMBRE_PLACE = "§";

/** Motif des morceaux permis autour d'une tournure (texte normalisé, sans accents). */
function morceauxPermis(nomDepartement: string, code?: string): string {
  const nom = motsDeNom(normaliser(sansAccents(nomDepartement))).replace(/(?:\\ |-)+/g, "[ -]");
  const mots = [
    "est de",
    "s'eleve a",
    "atteint",
    "compte",
    "recense",
    "dans le departement",
    "departement",
    "du",
    "des",
    "de",
    "le",
    "la",
    "les",
    "un",
    "une",
    "en",
    "au",
    "aux",
    "dans",
  ].map((m) => `${m.replace(/ /g, "\\s+")}(?![a-z])`);
  const parts = [
    ...(code ? [`\\(\\s*${motsDeNom(normaliser(code))}\\s*\\)`] : []),
    "au\\s+1(?:er)?\\s+janvier\\s+\\d{4}(?!\\d)",
    "en\\s+\\d{4}(?!\\d)",
    ...(nom.length > 0 ? [`${nom}(?![a-z])`] : []),
    ...mots,
    "[ld]'",
    "[:,()\\-]",
  ];
  return parts.join("|");
}

/**
 * Tournures permises par indicateur, N étant remplacé par `§`. `F` = morceaux permis (zéro ou plus). Une proposition
 * n'est reconnue que si elle est ENTIÈREMENT couverte par une tournure et ces morceaux.
 */
function tournuresDe(id: IdChiffre, F: string): RegExp[] {
  const re = (s: string) => new RegExp(`^\\s*${s}\\s*$`);
  switch (id) {
    case "population":
      return [
        re(
          `${F}(?:population(?:\\s+(?:totale|municipale))?(?![a-z])\\s*${F})?§\\s+habitants(?![a-z])\\s*${F}`,
        ),
        re(
          `${F}population(?:\\s+(?:totale|municipale))?(?![a-z])\\s*${F}§(?:\\s+habitants(?![a-z]))?\\s*${F}`,
        ),
      ];
    case "emploi_salarie":
      return [
        re(`${F}§\\s+(?:emplois?\\s+salaries?|salaries?)(?![a-z])\\s*${F}`),
        re(`${F}emploi\\s+salarie(?:\\s+total)?(?![a-z])\\s*${F}§\\s*${F}`),
      ];
    case "creations_entreprises":
      return [
        re(`${F}§\\s+creations?\\s+d'entreprises?(?![a-z])\\s*${F}`),
        re(`${F}creations?\\s+d'entreprises?\\s*(?:de(?![a-z])|:)?\\s*§\\s*${F}`),
      ];
    case "offres_emploi":
      return [
        re(`${F}§\\s+offres?\\s+d'emplois?(?![a-z])\\s*${F}`),
        re(`${F}offres?\\s+d'emplois?\\s*(?:de(?![a-z])|:)?\\s*§\\s*${F}`),
      ];
    case "taux_chomage":
      return [
        re(`${F}taux\\s+de\\s+chomage(?![a-z])\\s*${F}§\\s*%\\s*${F}`),
        re(`${F}§\\s*%\\s+de\\s+chomage(?![a-z])\\s*${F}`),
      ];
    case "entreprises":
      return [
        re(`${F}§\\s+entreprises?(?![a-z])\\s*${F}`),
        re(`${F}(?:nombre\\s+d')?entreprises?(?![a-z])\\s*${F}§\\s*${F}`),
      ];
    case "etablissements":
      return [
        re(`${F}§\\s+etablissements?(?:\\s+actifs?)?(?![a-z])\\s*${F}`),
        re(`${F}(?:nombre\\s+d')?etablissements?(?:\\s+actifs?)?(?![a-z])\\s*${F}§\\s*${F}`),
      ];
  }
}

/**
 * LOCAL-1K : le nombre `n` n'est accepté que si sa proposition correspond à UNE tournure permise de son
 * indicateur. Rend `null` si c'est le cas, sinon le motif du refus.
 */
function motifListeBlanche(
  id: IdChiffre,
  texte: string,
  n: Nombre,
  valeur: number,
  ctx: ContexteTournure | undefined,
  phrase: string = texte,
  annee?: number,
  bloc?: string,
): string | null {
  if (id === "taux_chomage" && !(valeur < 100)) return "chiffre_tournure_non_reconnue";
  // Variation : signe collé au nombre.
  if (/[+\-\u2212\u2013]\s*$/.test(texte.slice(Math.max(0, n.debut - 1), n.debut)))
    return "chiffre_tournure_non_reconnue";
  const nomDep = ctx ? normaliser(sansAccents(ctx.nomDepartement)) : "";
  // Le nom du département, son code et « s'élève à » sont retirés avant de chercher échelles, variations et unités.
  const epure = (t: string): string => {
    let r = t;
    if (nomDep.length > 0)
      r = r.replace(new RegExp(`(?<![a-z])${motsDeNom(nomDep)}(?![a-z])`, "g"), " ");
    if (ctx?.code)
      r = r.replace(new RegExp(`\\(\\s*${motsDeNom(normaliser(ctx.code))}\\s*\\)`, "g"), " ");
    return r.replace(/s'eleve a/g, " ");
  };
  const unites =
    id === "etablissements" ? UNITES_REFUSEES.filter((u) => u !== "actif") : UNITES_REFUSEES;
  // LOCAL-1L : les refus portent sur la proposition ET sur la phrase entière qui contient le nombre.
  for (const t of phrase === texte ? [texte] : [texte, phrase]) {
    const nu = epure(t);
    if (prefixeDans(nu, ECHELLES_REFUSEES) || /(?<![a-z])l'est(?![a-z])/.test(nu))
      return "chiffre_echelle_autre_que_le_departement";
    if (prefixeDans(nu, VARIATIONS_REFUSEES)) return "chiffre_variation";
    if (prefixeDans(nu, unites)) return "chiffre_autre_unite";
    if (MARQUEURS_SOUS_ENSEMBLE.some((m) => contientMotEntier(nu, m)))
      return "chiffre_sous_ensemble";
    for (const v of ctx?.villesDuDepartement ?? []) {
      const nomVille = normaliser(sansAccents(v.nom));
      if (nomVille.length > 1 && new RegExp(`(?<![a-z])${motsDeNom(nomVille)}(?![a-z])`).test(nu))
        return "chiffre_commune_dans_la_proposition";
    }
  }
  const F = `(?:(?:${morceauxPermis(ctx?.nomDepartement ?? "", ctx?.code)})\\s*)*`;
  // Les autres propositions de la phrase ne contiennent que des morceaux permis ;
  // LOCAL-1N : celles du reste du bloc ne sont regardées que pour les valeurs concurrentes du même indicateur.
  if (phrase !== texte || bloc !== undefined) {
    const seul = new RegExp(`^\\s*${F}\\s*$`);
    const motsPropres = REGLES_CHIFFRES[id].mots;
    const motsToutes = IDS_CHIFFRES.flatMap((i) => REGLES_CHIFFRES[i].mots);
    const restePhrase = propositionsDe(phrase);
    let propre = false;
    for (const q of propositionsDe(bloc ?? phrase)) {
      if (q === texte && !propre) {
        propre = true;
        const k = restePhrase.indexOf(q);
        if (k >= 0) restePhrase.splice(k, 1);
        continue;
      }
      const k = restePhrase.indexOf(q);
      const dansPhrase = k >= 0;
      if (dansPhrase) restePhrase.splice(k, 1);
      if (seul.test(q)) continue;
      const nb = nombresDe(q).find((x) => !x.annee && !x.code && !aUneAutreUnite(q, x, id));
      // LOCAL-1O : un nombre suivi d'une autre unité (communes, km², densité, autre indicateur) n'est pas concurrent.
      if (!nb && nombresDe(q).some((x) => !x.annee && !x.code && aUneAutreUnite(q, x, id)))
        continue;
      if (!dansPhrase) {
        // Reste du bloc : seule une valeur concurrente de CET indicateur est refusée.
        if (!nb) continue;
        // LOCAL-6 : un mot admis pour CET indicateur (« entreprises » pour les créations d'entreprises) compte
        // comme son mot-clé : il n'en fait pas la valeur d'un autre indicateur.
        const porteMot =
          occurrencesDeMots(q, motsPropres).length > 0 ||
          occurrencesDeMots(q, COMPLEMENTS_ADMIS[id] ?? []).some((c) =>
            complementRattache(q, id, c),
          );
        const autreIndicateur = !porteMot && occurrencesDeMots(q, motsToutes).length > 0;
        if (autreIndicateur) continue;
        if (!propre) return "chiffre_plusieurs_valeurs_pour_l_indicateur";
        const anneeApres = /en (\d{4})/.exec(q);
        const memeAnnee =
          anneeApres !== null && annee !== undefined && Number(anneeApres[1]) === annee;
        const autreAnnee = anneeApres !== null && !memeAnnee;
        if (memeAnnee || (porteMot && !autreAnnee))
          return "chiffre_plusieurs_valeurs_pour_l_indicateur";
        continue;
      }
      // Série (« 11 400 en 2022 ») ou clause complète d'un indicateur (« 95 000 entreprises ») : permises.
      if (nb) {
        const m = `${q.slice(0, nb.debut)}${NOMBRE_PLACE}${q.slice(nb.fin)}`;
        const forme = new RegExp(`^\\s*${F}${NOMBRE_PLACE}\\s*${F}\\s*$`).test(m);
        const anneeSerie = /en (\d{4})/.exec(q);
        // LOCAL-1M : une série n'est permise qu'APRÈS la proposition du nombre contrôlé, avec une autre année.
        if (forme && anneeSerie) {
          if (!propre || (annee !== undefined && Number(anneeSerie[1]) === annee))
            return "chiffre_plusieurs_valeurs_pour_l_indicateur";
          continue;
        }
        if (IDS_CHIFFRES.some((i) => tournuresDe(i, F).some((r) => r.test(m)))) {
          // LOCAL-1N : le mot-clé du MÊME indicateur avec une autre valeur, avant le nombre contrôlé : refusé.
          if (!propre && occurrencesDeMots(q, motsPropres).length > 0)
            return "chiffre_plusieurs_valeurs_pour_l_indicateur";
          continue;
        }
      }
      return "chiffre_tournure_non_reconnue";
    }
  }
  const masque = `${texte.slice(0, n.debut)}${NOMBRE_PLACE}${texte.slice(n.fin)}`;
  if (tournuresDe(id, F).some((r) => r.test(masque))) return null;
  return "chiffre_tournure_non_reconnue";
}

/**
 * La valeur est celle de SON indicateur, pas celle d'un autre nombre de l'extrait. Rend `null` si c'est bon,
 * sinon le motif du refus. Règles :
 *  - la valeur ne peut pas être l'année elle-même (la position de l'année n'est pas candidate) ;
 *  - la valeur et le mot-clé de l'indicateur sont dans la même proposition (virgule, point-virgule, point, « et ») ;
 *    une proposition sans aucun mot-clé d'indicateur (« …, 12 000 en 2022 ») reprend celui de la proposition
 *    précédente qui en porte un ;
 *  - cette proposition ne contient aucun mot-clé d'un autre indicateur ;
 *  - aucun autre nombre (hors années et code du département) n'est plus proche du mot-clé que la valeur.
 */
export function motifValeurIndicateur(
  valeur: number,
  annee: number,
  id: IdChiffre,
  extrait: string,
  ctx?: ContexteTournure,
): string | null {
  const propres = REGLES_CHIFFRES[id].mots;
  const toutes = IDS_CHIFFRES.flatMap((i) => REGLES_CHIFFRES[i].mots);
  const props = propositionsDe(extrait);
  const phrases = phrasesDe(extrait);
  // Une valeur écrite à plusieurs endroits suffit si UN seul endroit est bien rattaché ; sinon le premier motif.
  let premierMotif: string | null = null;
  for (let i = 0; i < props.length; i++) {
    const texte = props[i]!;
    const nombres = nombresDe(texte);
    const candidats = nombres.filter((n) => {
      if (n.valeur !== valeur) return false;
      // Un nombre écrit comme une année et égal à `annee` n'est jamais la valeur, où qu'il soit.
      return !(n.annee && n.valeur === annee);
    });
    if (candidats.length === 0) continue;
    // Proposition qui porte le mot-clé : la sienne, ou la plus proche avant elle si elle n'en a aucun.
    let k = i;
    while (k > 0 && occurrencesDeMots(props[k]!, toutes).length === 0) k--;
    const portee = props[k]!;
    const hits = occurrencesDeMots(portee, propres);
    if (hits.length === 0) {
      premierMotif ??= "chiffre_valeur_hors_de_la_proposition_de_l_indicateur";
      continue;
    }
    if (motsAutresIndicateurs(portee, id, hits).length > 0) {
      premierMotif ??= "chiffre_autre_indicateur_dans_la_proposition";
      continue;
    }
    // Mot-clé repris de la proposition précédente : seulement pour une forme de série (« 11 400 en 2021 »).
    if (k !== i && !anneeDansTexte(annee, texte)) {
      premierMotif ??= "chiffre_valeur_hors_de_la_proposition_de_l_indicateur";
      continue;
    }
    if (k === i) {
      const dist = (n: Nombre) => Math.min(...hits.map((h) => ecart(h, n)));
      const dValeur = Math.min(...candidats.map(dist));
      const concurrent = nombres.some(
        (n) =>
          !candidats.includes(n) &&
          !n.annee &&
          !n.code &&
          !aUneAutreUnite(texte, n, id) &&
          dist(n) < dValeur,
      );
      if (concurrent) {
        premierMotif ??= "chiffre_autre_nombre_plus_proche_de_l_indicateur";
        continue;
      }
    }
    const renforce = motifRenforce(
      valeur,
      annee,
      id,
      texte,
      portee,
      hits,
      candidats,
      props,
      toutes,
    );
    if (renforce !== null) {
      premierMotif ??= renforce;
      continue;
    }
    // Liste blanche : seule une tournure permise de l'indicateur est acceptée (série sans mot-clé : refusée).
    if (k !== i) {
      premierMotif ??= "chiffre_tournure_non_reconnue";
      continue;
    }
    let motifBlanc: string | null = "chiffre_tournure_non_reconnue";
    for (const c of candidats) {
      const m = motifListeBlanche(
        id,
        texte,
        c,
        valeur,
        ctx,
        phraseDe(phrases, props, i),
        annee,
        extrait,
      );
      if (m === null) {
        motifBlanc = null;
        break;
      }
      if (motifBlanc === "chiffre_tournure_non_reconnue") motifBlanc = m;
    }
    if (motifBlanc !== null) {
      premierMotif ??= motifBlanc;
      continue;
    }
    return null;
  }
  return premierMotif ?? "chiffre_valeur_est_l_annee";
}

// ── Contrôle ──────────────────────────────────────────────────────────────────

function tableau(brut: unknown, cle: string): unknown[] {
  if (brut === null || typeof brut !== "object") return [];
  const v = (brut as Record<string, unknown>)[cle];
  return Array.isArray(v) ? v : [];
}

function objet(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function cleVille(nom: string): string {
  return normaliser(nom)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function controlerFiche(
  brut: unknown,
  pagesLues: ReadonlyArray<PageLue>,
  ctx: ContexteControle,
): ResultatControle {
  const motifs = new Set<string>();
  const refuser = (m: string) => void motifs.add(m);

  const pages = new Map<string, string | null>();
  for (const p of pagesLues) {
    const u = sansFragment(p.url);
    // Si la même page est lue deux fois, on garde le texte le plus long.
    const avant = pages.get(u);
    if (avant === undefined || (p.texte ?? "").length > (avant ?? "").length) pages.set(u, p.texte);
  }

  if (brut === null || typeof brut !== "object" || Array.isArray(brut)) refuser("forme_invalide");

  // Secteurs : liste fermée + preuve.
  const secteurs: FicheDepartement["secteurs"] = [];
  for (const e of tableau(brut, "secteurs")) {
    const o = objet(e);
    if (typeof o.cle !== "string" || !secteurConnu(o.cle)) {
      refuser("secteur_hors_liste");
      continue;
    }
    if (secteurs.some((s) => s.cle === o.cle)) continue;
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve) {
      refuser(`secteur_${v.motif}`);
      continue;
    }
    // Le secteur doit être nommé dans l'extrait (sinon n'importe quel passage sur le département suffirait).
    const sansAcc = normaliser(sansAccents(v.preuve.extrait));
    if (!(MOTS_SECTEURS[o.cle] ?? []).some((mot) => motSecteurDansTexte(mot, sansAcc))) {
      refuser("secteur_absent_de_l_extrait");
      continue;
    }
    const r = SecteurSchema.safeParse({ cle: o.cle, preuve: v.preuve });
    if (r.success) secteurs.push(r.data);
    else refuser("secteur_forme_invalide");
  }

  // Métiers : liste fermée (`metiers.ts`) ; le libellé affiché vient de la liste, la preuve reste exigée.
  const metiers: FicheDepartement["metiers"] = [];
  for (const e of tableau(brut, "metiers")) {
    const o = objet(e);
    const libelle = typeof o.libelle === "string" ? o.libelle.trim() : "";
    if (
      libelle.length === 0 ||
      libelle.length > MAX_LIBELLE_METIER ||
      !LIBELLE_PERMIS.test(libelle) ||
      MOTIF_HOSTILE.test(libelle)
    ) {
      refuser("metier_libelle_invalide");
      continue;
    }
    if (!estGrenobleAutorise(ctx.code, libelle)) {
      refuser("grenoble_hors_38");
      continue;
    }
    const connu = metierConnu(libelle);
    if (!connu) {
      refuser("metier_hors_liste");
      continue;
    }
    if (metiers.some((m) => m.libelle === connu.libelle)) continue;
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve) {
      refuser(`metier_${v.motif}`);
      continue;
    }
    if (!metierDansTexte(connu, v.preuve.extrait)) {
      refuser("metier_absent_de_l_extrait");
      continue;
    }
    const r = MetierSchema.safeParse({ libelle: connu.libelle, preuve: v.preuve });
    if (r.success) metiers.push(r.data);
    else refuser("metier_forme_invalide");
  }

  // Villes : UNIQUEMENT celles de `ctx.villesDuDepartement` (table `CommuneGeo`, notre référentiel
  // géographique). Le nom et le slug viennent de NOTRE liste, jamais du modèle. `preuve: null` est normal : la
  // source est ce référentiel, pas une page web ; toute autre ville est refusée.
  const villes: FicheDepartement["villes"] = [];
  for (const e of tableau(brut, "villes")) {
    const o = objet(e);
    const nom = typeof o.nom === "string" ? o.nom.trim() : "";
    if (
      nom.length === 0 ||
      nom.length > 80 ||
      !LIBELLE_PERMIS.test(nom) ||
      MOTIF_HOSTILE.test(nom)
    ) {
      refuser("ville_nom_invalide");
      continue;
    }
    if (!estGrenobleAutorise(ctx.code, nom)) {
      refuser("grenoble_hors_38");
      continue;
    }
    const connue = ctx.villesDuDepartement.find((v) => cleVille(v.nom) === cleVille(nom));
    if (!connue) {
      refuser("ville_hors_liste");
      continue;
    }
    if (villes.some((v) => cleVille(v.nom) === cleVille(connue.nom))) continue;
    const r = VilleSchema.safeParse({ nom: connue.nom, slug: connue.slug ?? null, preuve: null });
    if (r.success) villes.push(r.data);
    else refuser("ville_forme_invalide");
  }

  // Chiffres : liste fermée ; valeur, année ET mot-clé de l'identifiant DANS l'extrait ; unité et bornes
  // propres à l'identifiant (`REGLES_CHIFFRES`) ; périmètre départemental. L'unité ne vient pas du modèle.
  const chiffres: FicheDepartement["chiffres"] = [];
  const anneeMin = ctx.maintenant.getUTCFullYear() - ANNEES_MAX_CHIFFRE;
  const anneeMax = ctx.maintenant.getUTCFullYear();
  for (const e of tableau(brut, "chiffres")) {
    const o = objet(e);
    const id = o.id as IdChiffre;
    if (typeof o.id !== "string" || !IDS_CHIFFRES.includes(id)) {
      refuser("chiffre_id_hors_liste");
      continue;
    }
    if (chiffres.some((c) => c.id === id)) continue;
    if (o.perimetre !== "departement") {
      refuser("chiffre_perimetre_invalide");
      continue;
    }
    const valeur = o.valeur;
    const annee = o.annee;
    if (typeof valeur !== "number" || !Number.isFinite(valeur)) {
      refuser("chiffre_valeur_invalide");
      continue;
    }
    if (typeof annee !== "number" || !Number.isInteger(annee)) {
      refuser("chiffre_annee_invalide");
      continue;
    }
    if (annee < anneeMin || annee > anneeMax) {
      refuser("chiffre_annee_hors_fenetre");
      continue;
    }
    const regle = REGLES_CHIFFRES[id];
    if (valeur < regle.min || valeur > regle.max || (regle.entier && !Number.isInteger(valeur))) {
      refuser("chiffre_valeur_invraisemblable");
      continue;
    }
    const v = verifierPreuve(o.preuve, pages, ctx);
    if (!v.ok || !v.preuve) {
      refuser(`chiffre_${v.motif}`);
      continue;
    }
    const extrait = v.preuve.extrait;
    if (!valeurDansExtrait(valeur, extrait)) {
      refuser("chiffre_absent_du_texte");
      continue;
    }
    if (!anneeDansTexte(annee, normaliser(extrait))) {
      refuser("chiffre_annee_absente_de_l_extrait");
      continue;
    }
    const sans = normaliser(sansAccents(extrait));
    if (!regle.mots.some((mot) => sans.includes(mot))) {
      refuser("chiffre_indicateur_absent_de_l_extrait");
      continue;
    }
    if (!valeurLieeAnnee(valeur, annee, extrait)) {
      refuser("chiffre_valeur_hors_du_segment_de_l_annee");
      continue;
    }
    const motifIndicateur = motifValeurIndicateur(valeur, annee, id, extrait, ctx);
    if (motifIndicateur !== null) {
      refuser(motifIndicateur);
      continue;
    }
    const r = ChiffreSchema.safeParse({
      id,
      libelle: LIBELLES_CHIFFRES[id],
      valeur,
      unite: regle.unite,
      perimetre: "departement",
      annee,
      preuve: v.preuve,
    });
    if (r.success) chiffres.push(r.data);
    else refuser("chiffre_forme_invalide");
  }

  // Plafonds du schéma : une liste plus longue rendrait la fiche illisible (`lireFicheJson` → null).
  secteurs.length = Math.min(secteurs.length, MAX_SECTEURS);
  metiers.length = Math.min(metiers.length, MAX_METIERS);
  villes.length = Math.min(villes.length, MAX_VILLES);
  chiffres.length = Math.min(chiffres.length, MAX_CHIFFRES);

  const publiable =
    secteurs.length >= SEUILS_PUBLICATION.secteurs &&
    metiers.length >= SEUILS_PUBLICATION.metiers &&
    villes.length >= SEUILS_PUBLICATION.villes &&
    chiffres.length >= SEUILS_PUBLICATION.chiffres;
  if (!publiable) refuser("seuil_non_atteint");

  const liste = [...motifs].map((m) => m.slice(0, 80)).slice(0, 50);
  return {
    publiable,
    motifs: liste,
    fiche: {
      version: VERSION_FICHE,
      code: ctx.code,
      secteurs,
      metiers,
      villes,
      chiffres,
      controle: {
        le: ctx.maintenant.toISOString(),
        essais: Math.min(Math.max(0, Math.trunc(ctx.essais)), 100),
        prochainEssaiLe: null,
        motifs: liste,
      },
    },
  };
}
