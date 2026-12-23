/**
 * G8 · Concurrents dans les réponses d'IA : mentions avec ou sans lien, part de voix, réponse gardée.
 *
 * ⛔ AUCUN nom de concurrent dans le dépôt (public) : la liste est saisie par Will dans la console et
 * vit en base (clé `geo_panel_concurrents` de `ContentGenConfig`). Ce module n'en contient aucune par
 * défaut ; les tests n'emploient que des noms inventés.
 *
 * ÉTEINT par défaut : sans liste validée (`actif: true` ET au moins un concurrent), le panel se
 * comporte exactement comme avant — il ne garde ni texte ni mention. Fonctions PURES, sans réseau
 * ni base : le stockage est dans `stockage-concurrents.ts`.
 */
import { DOMAINE_SITE } from "./domaine-site";

export const CLE_CONFIG_CONCURRENTS = "geo_panel_concurrents";
export const CONCURRENTS_MAX = 10;
export const ALIAS_MAX = 5;
/** Un alias plus court donnerait des faux positifs de « mot entier » (« IA », « AI »…) : 3 caractères au moins. */
export const ALIAS_MIN = 3;
export const DOMAINES_MAX = 3;
/** Longueur de réponse gardée (un panel demande 150 mots : ~1 000 caractères). */
export const TEXTE_MAX = 4000;

/** Noms sous lesquels Axion-IA.com est reconnu dans un texte. */
export const NOMS_AXION: ReadonlyArray<string> = ["axion-ia", "axion ia", "axion-ia.com"];

export interface Concurrent {
  readonly id: string;
  readonly nom: string;
  readonly domaines: ReadonlyArray<string>;
  readonly alias: ReadonlyArray<string>;
}
export interface ConfigConcurrents {
  readonly actif: boolean;
  readonly concurrents: ReadonlyArray<Concurrent>;
}
export const CONFIG_VIDE: ConfigConcurrents = { actif: false, concurrents: [] };

const sansAccent = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Texte réduit à des mots (lettres et chiffres) séparés par UNE espace, bordé d'espaces : recherche de mot entier. */
export const reduire = (s: string): string =>
  ` ${sansAccent(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

const HOTE = /^(?=.{4,100}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const normaliserHote = (h: string): string =>
  h
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");

function slug(nom: string): string {
  return sansAccent(nom)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

/** Config lue en base : tout ce qui est illisible donne « éteint » (jamais un mode plus permissif). */
export function lireConfigConcurrents(valeur: unknown): ConfigConcurrents {
  if (!valeur || typeof valeur !== "object" || Array.isArray(valeur)) return CONFIG_VIDE;
  const v = valeur as { actif?: unknown; concurrents?: unknown };
  if (v.actif !== true || !Array.isArray(v.concurrents)) return CONFIG_VIDE;
  const liste: Concurrent[] = [];
  for (const c of v.concurrents.slice(0, CONCURRENTS_MAX)) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    const strs = (x: unknown): string[] =>
      Array.isArray(x) ? x.filter((y): y is string => typeof y === "string" && y.length > 0) : [];
    if (typeof o["id"] !== "string" || typeof o["nom"] !== "string" || !o["id"] || !o["nom"])
      continue;
    liste.push({
      id: o["id"],
      nom: o["nom"],
      domaines: strs(o["domaines"]),
      alias: strs(o["alias"]),
    });
  }
  return liste.length > 0 ? { actif: true, concurrents: liste } : CONFIG_VIDE;
}

export type ResultatSaisie =
  | { readonly ok: true; readonly concurrents: ReadonlyArray<Concurrent> }
  | { readonly ok: false; readonly raison: string };

/**
 * Saisie de la console : UNE ligne par concurrent, `Nom | domaine1, domaine2 | alias1, alias2`
 * (domaines et alias facultatifs). Tout est validé avant écriture ; un domaine d'Axion-IA est refusé.
 */
export function analyserSaisie(texte: string): ResultatSaisie {
  const lignes = texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lignes.length === 0) return { ok: false, raison: "liste_vide" };
  if (lignes.length > CONCURRENTS_MAX) return { ok: false, raison: "trop_de_concurrents" };
  const vus = new Set<string>();
  const out: Concurrent[] = [];
  for (const ligne of lignes) {
    const [nomBrut = "", domBrut = "", aliasBrut = ""] = ligne.split("|").map((x) => x.trim());
    if (nomBrut.length < 2 || nomBrut.length > 60) return { ok: false, raison: "nom_invalide" };
    const id = slug(nomBrut);
    if (id.length < 2 || vus.has(id)) return { ok: false, raison: "nom_invalide" };
    vus.add(id);
    const domaines = domBrut
      .split(",")
      .map(normaliserHote)
      .filter((d) => d.length > 0);
    if (domaines.length > DOMAINES_MAX) return { ok: false, raison: "domaine_invalide" };
    for (const d of domaines) {
      if (!HOTE.test(d) || d === DOMAINE_SITE || d.endsWith(`.${DOMAINE_SITE}`)) {
        return { ok: false, raison: "domaine_invalide" };
      }
    }
    const alias = aliasBrut
      .split(",")
      .map((a) => a.trim())
      .filter((a) => a.length > 0);
    if (alias.length > ALIAS_MAX || alias.some((a) => a.length < ALIAS_MIN || a.length > 60)) {
      return { ok: false, raison: "alias_invalide" };
    }
    out.push({ id, nom: nomBrut, domaines: [...new Set(domaines)], alias });
  }
  return { ok: true, concurrents: out };
}

export interface MentionEntite {
  /** Nommé dans le texte de la réponse. */
  readonly texte: boolean;
  /** Une des URL citées est sur son domaine. */
  readonly lien: boolean;
}
export interface MentionsReponse {
  readonly axion: MentionEntite;
  readonly concurrents: ReadonlyArray<{ readonly id: string } & MentionEntite>;
}

function hoteDe(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}
const surDomaine = (hotes: ReadonlyArray<string>, domaine: string): boolean =>
  hotes.some((h) => h === domaine || h.endsWith(`.${domaine}`));

/** Mentions d'Axion-IA et de chaque concurrent : mot entier dans le texte, domaine exact dans les liens. */
export function analyserMentions(
  texte: string,
  urls: ReadonlyArray<string>,
  config: ConfigConcurrents,
): MentionsReponse {
  const t = reduire(texte);
  const hotes = urls.map(hoteDe).filter((h): h is string => h !== null);
  const nomme = (noms: ReadonlyArray<string>, min = 2): boolean =>
    noms.some((n) => {
      const r = reduire(n).trim();
      return r.length >= min && t.includes(` ${r} `);
    });
  return {
    axion: { texte: nomme(NOMS_AXION), lien: surDomaine(hotes, DOMAINE_SITE) },
    concurrents: config.concurrents.map((c) => ({
      id: c.id,
      texte: nomme([c.nom]) || nomme(c.alias, ALIAS_MIN),
      lien: c.domaines.some((d) => surDomaine(hotes, d)),
    })),
  };
}

export interface ReponseGardee {
  readonly date: string;
  readonly questionId: string;
  readonly moteur: string;
  readonly question: string;
  readonly texte: string;
  readonly mentions: MentionsReponse;
}

export function construireReponseGardee(args: {
  readonly date: string;
  readonly questionId: string;
  readonly moteur: string;
  readonly question: string;
  readonly texte: string;
  readonly urls: ReadonlyArray<string>;
  readonly config: ConfigConcurrents;
}): ReponseGardee {
  return {
    date: args.date,
    questionId: args.questionId,
    moteur: args.moteur,
    question: args.question.slice(0, 300),
    texte: args.texte.slice(0, TEXTE_MAX),
    mentions: analyserMentions(args.texte, args.urls, args.config),
  };
}

/** Valeur de la clé de config → texte du formulaire (même format que `analyserSaisie`), liste même éteinte. */
export function saisieDepuisConfig(valeur: unknown): { actif: boolean; texte: string } {
  if (!valeur || typeof valeur !== "object" || Array.isArray(valeur))
    return { actif: false, texte: "" };
  const v = valeur as { actif?: unknown; concurrents?: unknown };
  const lignes = Array.isArray(v.concurrents)
    ? (v.concurrents as unknown[]).flatMap((c) => {
        if (!c || typeof c !== "object") return [];
        const o = c as Record<string, unknown>;
        if (typeof o["nom"] !== "string") return [];
        const doms = Array.isArray(o["domaines"])
          ? (o["domaines"] as unknown[]).filter((x) => typeof x === "string")
          : [];
        const al = Array.isArray(o["alias"])
          ? (o["alias"] as unknown[]).filter((x) => typeof x === "string")
          : [];
        return [`${o["nom"]} | ${doms.join(", ")} | ${al.join(", ")}`];
      })
    : [];
  return { actif: v.actif === true, texte: lignes.join("\n") };
}
