/**
 * Comparaisons du collecteur de faits (R3) quand un MÊME contenu est écrit autrement : mise en forme de
 * la page, date, nombre. Module pur. Rien ici n'accepte un contenu différent : un chiffre, un mot, une
 * date ou une unité qui change fait toujours échouer la comparaison.
 */

import { MOIS_ANGLAIS, MOIS_FRANCAIS } from "./mois";
import { nombresSitues } from "./nombres";

const ENTITES: Readonly<Record<string, string>> = {
  nbsp: " ",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  euro: "€",
  minus: "-",
  plusmn: "±",
  le: "≤",
  ge: "≥",
};

/** Bord d'une cellule, d'une ligne de tableau ou d'un bloc : aucun extrait ne le traverse. */
export const FRONTIERE = "\uE000";
const BLOCS =
  "td|th|tr|table|thead|tbody|tfoot|caption|p|div|li|ul|ol|dl|dt|dd|h[1-6]|section|article|header|footer|blockquote|hr";

const sansAccents = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "");

/** Une marque retirée entre deux chiffres laisse une espace : deux nombres ne se recollent jamais. */
function retirer(texte: string, motif: RegExp): string {
  return texte.replace(motif, (marque: string, ...args: unknown[]) => {
    const position = args.find((a): a is number => typeof a === "number") ?? 0;
    const avant = texte[position - 1] ?? "";
    const apres = texte[position + marque.length] ?? "";
    return /\d/.test(avant) && /\d/.test(apres) ? " " : "";
  });
}

const BARRE_FERME =
  /<(del|strike|s)(?=[\s>])[^<>]*>(?:(?!<\/?(?:del|strike|s)(?=[\s>]))[\s\S])*<\/\1\s*>/gi;
// Jamais refermé : barré jusqu'à la fin du bloc ou de la ligne.
const BARRE_OUVERT = new RegExp(
  `<(?:del|strike|s)(?=[\\s>])[^<>]*>[\\s\\S]*?(?=</?(?:${BLOCS})(?=[\\s>/])|\\n|$)`,
  "gi",
);

const SANS_CONTENU = /^(?:br|hr|img|input|wbr|col|meta|link)$/;

/** Retire tout élément barré par un style en ligne (`line-through`) ; jamais refermé : jusqu'à la fin. */
function retirerBarreParStyle(texte: string): string {
  if (!/line-through/i.test(texte)) return texte;
  let sortie = "";
  let garde = 0;
  let barre: { readonly balise: string; readonly debut: number; profondeur: number } | null = null;
  const couper = (debut: number, fin: number) => {
    sortie += texte.slice(garde, debut);
    if (/\d$/.test(sortie) && /\d/.test(texte[fin] ?? "")) sortie += " ";
    garde = fin;
  };
  for (const m of texte.matchAll(/<(\/?)([a-z][a-z0-9]*)(?![\w-])([^<>]*)>/gi)) {
    const balise = m[2]!.toLowerCase();
    if (SANS_CONTENU.test(balise) || m[3]!.endsWith("/")) continue;
    if (barre === null) {
      if (m[1] === "" && /\sstyle\s*=[^<>]*line-through/i.test(m[3]!))
        barre = { balise, debut: m.index, profondeur: 1 };
    } else if (balise === barre.balise) {
      barre.profondeur += m[1] === "" ? 1 : -1;
      if (barre.profondeur === 0) {
        couper(barre.debut, m.index + m[0].length);
        barre = null;
      }
    }
  }
  if (barre !== null) couper(barre.debut, texte.length);
  return sortie + texte.slice(garde);
}

/** Retire le texte BARRÉ (`<del>`, `<s>`, `<strike>`, style en ligne, « ~~ ») : la page ne l'affirme plus. */
export function retirerTexteBarre(texte: string): string {
  let t = retirer(retirerBarreParStyle(texte), /~~(?=\S)[^~]*~~/g);
  for (let avant = ""; avant !== t;) {
    avant = t;
    t = retirer(t, BARRE_FERME);
  }
  return retirer(t, BARRE_OUVERT);
}

/**
 * Tabulation au milieu d'une phrase (texte tiré d'un PDF), pas entre deux cellules : une seule sur la
 * ligne, entre deux mots en minuscules, et la ligne finit comme une phrase. Dans le doute : cellule.
 */
const TABULATION_DE_PHRASE = /^([^\t|]*\p{Ll},?)\t+(\p{Ll}[^\t|]*[.!?])\s*$/u;

/** Pose `FRONTIERE` aux bords des blocs HTML, des cellules et des lignes de tableau (« | », tabulation). */
function marquerFrontieres(texte: string): string {
  return texte
    .replace(new RegExp(`</?(?:${BLOCS})(?:[\\s/][^<>]*)?>`, "gi"), FRONTIERE)
    .split("\n")
    .map((ligne) => ligne.replace(TABULATION_DE_PHRASE, "$1 $2"))
    .map((ligne) =>
      /\||\S\t+\S/.test(ligne)
        ? `${FRONTIERE}${ligne.replace(/\||\t+/g, FRONTIERE)}${FRONTIERE}`
        : ligne,
    )
    .join("\n");
}

const decoderPoint = (n: number, brut: string): string =>
  n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : brut;

/** Texte tel qu'il se lit : sans balise, lien, gras ni guillemet ; espaces et tirets unifiés, minuscules. */
export function texteVisible(brut: string): string {
  let t = marquerFrontieres(retirerTexteBarre(brut.normalize("NFC")));
  t = retirer(t, /[\u00AD\u200B-\u200D\u2060\uFEFF]/g);
  // Lien ou image markdown : seul le libellé se lit.
  t = t.replace(/!?\[([^[\]]*)\]\([^()\s]*(?:\s+"[^"]*")?\)/g, "$1");
  t = retirer(t, /<\/?(?:a|abbr|b|em|i|mark|small|span|strong|sub|sup|u)(?:\s[^<>]*)?>/gi);
  t = t.replace(/<\/?[a-z][^<>]*>/gi, " ");
  // Après les balises : un « &lt; » écrit dans la page est un signe, jamais le début d'une balise.
  t = t
    .replace(
      /&(nbsp|quot|apos|lt|gt|euro|minus|plusmn|le|ge);/gi,
      (_m, n: string) => ENTITES[n.toLowerCase()]!,
    )
    .replace(/&#x([0-9a-f]{1,6});/gi, (m, n: string) => decoderPoint(parseInt(n, 16), m))
    .replace(/&#(\d{1,7});/g, (m, n: string) => decoderPoint(Number(n), m))
    .replace(/&amp;/gi, "&");
  t = retirer(t, /\*+|__+|`+/g);
  t = t.replace(/^[ \t]*#{1,6}[ \t]+/gm, " ").replace(/\|/g, FRONTIERE);
  t = t
    .replace(/[\u2018\u2019\u201B\u02BC\u2032´]/g, "'")
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB"]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\s\u00A0\u2007\u2009\u202F]+/g, " ")
    .replace(/ (?=[,.;:!?](?!\d))/g, "")
    .replace(/ (?=[%€)])/g, "")
    .replace(/\( /g, "(");
  return t.replace(/^[\s\uE000]+|[\s\uE000]+$/g, "").toLowerCase();
}

/**
 * Début de la phrase qui se termine en fin de `avant`. Un point après un mot court ou abrégé (« env. »,
 * « max. ») ne termine rien : dans le doute, la phrase est plus longue.
 */
const FIN_DE_PHRASE = /(?:(?<=\p{L}{4}|[\d%€)'])(?<!approx)\.|[!?;])(?=\s|$)|\uE000/gu;
export function debutDePhrase(avant: string): number {
  let debut = 0;
  for (const m of avant.matchAll(FIN_DE_PHRASE)) debut = m.index + m[0].length;
  return debut;
}

/** Longueur du reste de la phrase au début de `apres`. */
export function resteDePhrase(apres: string): number {
  FIN_DE_PHRASE.lastIndex = 0;
  const m = apres.matchAll(FIN_DE_PHRASE).next();
  return m.done ? apres.length : m.value.index;
}

/** Positions où `fragment` figure dans `texte` sans couper un nombre à l'un de ses bords. */
function* positionsSansCouperNombre(texte: string, fragment: string): Generator<number> {
  if (fragment === "") return;
  for (let i = texte.indexOf(fragment); i >= 0; i = texte.indexOf(fragment, i + 1)) {
    const debut = texte.slice(Math.max(0, i - 2), i);
    const fin = texte.slice(i + fragment.length, i + fragment.length + 2);
    const coupeAvant = /^\d/.test(fragment) && /\d[ .,]?$/.test(debut);
    const coupeApres = /\d$/.test(fragment) && /^[ .,]?\d/.test(fin);
    if (!coupeAvant && !coupeApres) yield i;
  }
}

const SUSPENSION_DEBUT = /^(?:\[?\.{3}\]?\s*)+/;
const SUSPENSION_FIN = /(?:\s*\[?\.{3}\]?)+$/;

/**
 * L'extrait se lit-il mot pour mot, d'un seul tenant, dans la page (mise en forme ignorée) ? Des points
 * de suspension ne sont admis qu'aux BORDS, et seulement si rien n'est caché : la phrase de la page
 * commence, ou finit, exactement là.
 */
function extraitLisibleDansPage(extrait: string, page: string, minimum: number): boolean {
  const lu = texteVisible(extrait);
  const e = lu.replace(SUSPENSION_DEBUT, "").replace(SUSPENSION_FIN, "");
  if (e.length < minimum || e.includes(FRONTIERE)) return false;
  const texte = texteVisible(page);
  for (const i of positionsSansCouperNombre(texte, e)) {
    const avant = texte.slice(0, i);
    const apres = texte.slice(i + e.length);
    const debutEntier =
      !SUSPENSION_DEBUT.test(lu) ||
      (avant.slice(debutDePhrase(avant)).trim() === "" && !/\.{3}\s*$/.test(avant));
    const finEntiere =
      !SUSPENSION_FIN.test(lu) ||
      /[!?;]$|[^.]\.$/.test(e) ||
      /^\s*(?:$|\uE000|[!?;]|\.(?!\.))/.test(apres);
    if (debutEntier && finEntiere) return true;
  }
  return false;
}

/**
 * `phrase` (déjà lisible) figure-t-elle dans la page depuis le DÉBUT d'une phrase ? Une ligne qui commence
 * par une majuscule ouvre une phrase, sauf après une ligne laissée ouverte (« : » ou « , »).
 */
export function phraseEntiereDansPage(phrase: string, page: string): boolean {
  let ouverte = false;
  for (const bloc of retirerTexteBarre(page).split(/\n(?=[^\p{L}\d\n]*\p{Lu})/u)) {
    const t = texteVisible(bloc);
    for (let i = t.indexOf(phrase); i >= 0; i = t.indexOf(phrase, i + 1)) {
      const avant = t.slice(Math.max(0, i - 40), i).trimEnd();
      if (
        avant === "" ? !ouverte : /[.\uE000]$/.test(avant) && debutDePhrase(avant) === avant.length
      )
        return true;
    }
    if (t !== "") ouverte = /[:,]$/.test(t);
  }
  return false;
}

/**
 * L'extrait est-il UNE ligne entière d'un tableau, citée avec ses barres ? Admise seulement si la ligne ne
 * porte qu'un nombre : avec deux, rien ne dit de quelle colonne vient le chiffre.
 */
function estLigneDeTableau(extrait: string, page: string, minimum: number): boolean {
  if (!/\S\s*\|\s*\S/.test(extrait) || /\n/.test(extrait.trim())) return false;
  const cellules = (t: string) => texteVisible(t).replace(/\s*\uE000\s*/g, FRONTIERE);
  const e = cellules(extrait);
  if (e.length < minimum || new Set(nombresSitues(e).map((n) => n.position)).size !== 1)
    return false;
  return retirerTexteBarre(page)
    .split("\n")
    .some((ligne) => ligne.includes("|") && cellules(ligne) === e);
}

/**
 * L'extrait figure-t-il dans la page, tel quel (`normaliser`) ou à la mise en forme près ? Le texte barré
 * n'est plus dans la page, et un extrait ne traverse le bord d'une cellule que s'il cite la ligne entière.
 */
export function extraitDansPage(
  extrait: string,
  page: string,
  minimum: number,
  normaliser: (t: string) => string,
): boolean {
  if (retirerTexteBarre(extrait) !== extrait) return false;
  const nette = marquerFrontieres(retirerTexteBarre(page));
  return (
    normaliser(nette).includes(normaliser(extrait)) ||
    extraitLisibleDansPage(extrait, page, minimum) ||
    estLigneDeTableau(extrait, page, minimum)
  );
}

// ── Date de publication ─────────────────────────────────────────────────────────────────────────

/** AAAA-MM-JJ qui existe au calendrier (le 31 février n'existe pas ; `Date` le reporte en mars). */
export function estDateReelle(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

const RE_PUBLICATION =
  /publi|mise? a jour|actualis|modifi|paru(?!\p{L})|parution|redige|poste le|posted|updated/gu;
/** Une date précédée ou suivie d'un de ces mots date une offre, un délai ou un événement, pas la page. */
const RE_AUTRE_DATE =
  /valable|valid|jusqu|expir|echeance|limite|avant le|au plus tard|offre|promo|inscri|cloture|a (?:partir|compter) d|des le|rendez-vous|evenement|salon|webinaire|conference|vigueur|applicable|naissance|(?<!\p{L})nee? le|until|before|deadline|valid/u;

/** Le texte qui précède la date (même phrase) la donne-t-il pour autre chose qu'une publication ? */
function dateDAutreChose(avant: string): boolean {
  // « validé le » date un document ; « valide » et « validité », une offre.
  const t = sansAccents(avant.normalize("NFC").replace(/validée?s?(?!\p{L})/gu, ""));
  const publication = [...t.matchAll(RE_PUBLICATION)].at(-1);
  return RE_AUTRE_DATE.test(publication ? t.slice(publication.index) : t);
}

/** L'année de publication figure-t-elle près d'un mot de date ? `page` est déjà normalisée. */
export function anneeDePublicationDansPage(an: string, page: string): boolean {
  const pres = new RegExp(
    `(?:publi\\w{0,12}|mis[e]? à jour|actualis\\w{0,12}|date|le \\d{1,2}(?:er)?|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)[^.\\n]{0,25}${an}`,
    "g",
  );
  for (let m = pres.exec(page); m; m = pres.exec(page)) {
    const avant = page.slice(Math.max(0, m.index - 80), m.index);
    if (!dateDAutreChose(avant.slice(debutDePhrase(avant)) + m[0])) return true;
    pres.lastIndex = m.index + 1;
  }
  return false;
}

const JOURS = "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|le";
/** Ce qui peut précéder une date seule : rien, un jour, « par Untel, le ». */
const AVANT_DATE_SEULE = new RegExp(
  `^[^\\p{L}\\d]*(?:(?:par|by|date|article)(?!\\p{L})[^\\d]{0,60})?(?:(?:${JOURS})[^\\p{L}\\d]*)*$`,
  "u",
);

/** Caractères relus de chaque côté d'une date : au-delà, le contexte est tenu pour inconnu. */
const ZONE_DATE = 300;

/**
 * La date COMPLÈTE annoncée (AAAA-MM-JJ) figure-t-elle sur la page comme date de publication, sous une
 * forme écrite courante ? Elle suit un mot de publication, ou se tient seule en tête de sa ligne ; la
 * date d'une offre, d'un délai ou d'un événement ne compte pas.
 */
export function dateCompleteDansPage(iso: string, page: string): boolean {
  if (!estDateReelle(iso)) return false;
  const [an, mm, jj] = iso.split("-") as [string, string, string];
  const [m, j] = [Number(mm), Number(jj)];
  const nomFr = `(?:${MOIS_FRANCAIS[m - 1]!.join("|")})\\.?`;
  const nomEn = `(?:${MOIS_ANGLAIS[m - 1]!.join("|")})\\.?`;
  const J = `0?${j}`;
  const M = `0?${m}`;
  const motif = new RegExp(
    `(?<![\\p{L}\\d])(?:${[
      `${an}(?<s1>[-/.])${mm}\\k<s1>${jj}`,
      `${J}(?<s2>[-/.])${M}\\k<s2>${an}`,
      `${J}(?:er)? ${nomFr} ${an}`,
      `${J}(?:st|nd|rd|th)? ${nomEn},? ${an}`,
      `${nomEn} ${J}(?:st|nd|rd|th)?,? ${an}`,
    ].join("|")})(?!\\d)`,
    "gu",
  );
  const lignes = marquerFrontieres(retirerTexteBarre(page))
    .split(/[\n\uE000]+/)
    .map(texteVisible)
    .filter((l) => l !== "");
  return lignes.some((ligne, n) =>
    [...ligne.matchAll(motif)].some((trouve) => {
      const tout = ligne.slice(Math.max(0, trouve.index - ZONE_DATE), trouve.index);
      const debut = debutDePhrase(tout);
      const avant = tout.slice(debut);
      if (dateDAutreChose(avant)) return false;
      if (sansAccents(avant).search(RE_PUBLICATION) >= 0) return true;
      // Date seule : rien autour ne doit la rattacher à autre chose, ligne précédente comprise.
      const apres = trouve.index + trouve[0].length;
      const suite = ligne.slice(apres, apres + ZONE_DATE);
      const reste = resteDePhrase(suite);
      // Phrase plus longue que la zone relue, d'un côté ou de l'autre : dans le doute, refus.
      if (debut === 0 && trouve.index > ZONE_DATE) return false;
      if (reste === suite.length && ligne.length > apres + ZONE_DATE) return false;
      const precedente = debut === 0 ? (lignes[n - 1] ?? "").slice(-ZONE_DATE) : "";
      return (
        AVANT_DATE_SEULE.test(avant) &&
        !RE_AUTRE_DATE.test(sansAccents(suite.slice(0, reste))) &&
        !dateDAutreChose(precedente.slice(debutDePhrase(precedente)).slice(-60))
      );
    }),
  );
}
