/**
 * Contrôle de cohérence du plan du site (V2-1) : partie PURE (aucune lecture réseau, aucun import serveur).
 *
 * Pour chaque URL du plan : 200, pas de noindex (balise OU en-tête), canonique = soi (entités HTML
 * décodées : `&amp;` ≠ `&` est le piège classique), pas de redirection, autorisée par robots.txt.
 */

export const MOTIFS = [
  "injoignable",
  "redirection",
  "statut_non_200",
  "noindex_entete",
  "noindex_meta",
  "bloquee_robots",
  "canonique_absente",
  "canonique_differente",
  "canonique_vers_erreur",
  "lien_casse",
  "lien_redirige",
] as const;
export type Motif = (typeof MOTIFS)[number];

const ENTITES_NOMMEES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Décode les entités HTML/XML courantes (nommées, décimales, hexadécimales). */
export function decoderEntites(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITES_NOMMEES[e.toLowerCase()] ?? m;
  });
}

/** `<loc>` des URL d'un plan (les `<image:loc>` ne sont PAS des pages : ignorés). */
export function extraireLocs(xml: string): string[] {
  const sansIndex = xml.replace(/<sitemap\b[\s\S]*?<\/sitemap>/gi, "");
  const out: string[] = [];
  for (const m of sansIndex.matchAll(/<url\b[\s\S]*?<\/url>/gi)) {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/i.exec(m[0]);
    if (loc?.[1]) out.push(decoderEntites(loc[1]));
  }
  return out;
}

/** `<loc>` et `<lastmod>` (s'il y en a un) de chaque URL d'un plan (V2-6 : amorçage des dates réelles). */
export function extraireLocsDates(xml: string): Array<{ loc: string; lastmod: string | null }> {
  const sansIndex = xml.replace(/<sitemap\b[\s\S]*?<\/sitemap>/gi, "");
  const out: Array<{ loc: string; lastmod: string | null }> = [];
  for (const m of sansIndex.matchAll(/<url\b[\s\S]*?<\/url>/gi)) {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/i.exec(m[0]);
    const mod = /<lastmod>\s*([^<]+?)\s*<\/lastmod>/i.exec(m[0]);
    if (loc?.[1]) out.push({ loc: decoderEntites(loc[1]), lastmod: mod?.[1] ?? null });
  }
  return out;
}

/** Sous-plans listés par un index de plans. */
export function extraireSousPlans(xml: string): string[] {
  const out: string[] = [];
  for (const m of xml.matchAll(/<sitemap\b[\s\S]*?<\/sitemap>/gi)) {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/i.exec(m[0]);
    if (loc?.[1]) out.push(decoderEntites(loc[1]));
  }
  return out;
}

/** Forme comparable d'une URL : sans ancre, hôte en minuscules, sans barre finale (sauf racine). `null` si illisible. */
export function normaliserUrl(brut: string, base?: string): string | null {
  try {
    const u = new URL(brut, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    let chemin = u.pathname;
    if (chemin.length > 1 && chemin.endsWith("/")) chemin = chemin.slice(0, -1);
    return `${u.protocol}//${u.host.toLowerCase()}${chemin}${u.search}`;
  } catch {
    return null;
  }
}

function attributs(balise: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of balise.matchAll(
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g,
  )) {
    out[m[1]!.toLowerCase()] = decoderEntites(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/** La valeur interdit-elle l'indexation ? (`noindex` ou `none`, dans une liste séparée par des virgules). */
export function interditIndexation(valeur: string): boolean {
  return valeur
    .toLowerCase()
    .split(",")
    .map((t) => t.trim())
    .some((t) => t === "noindex" || t === "none");
}

/** `<meta name="robots|googlebot" content="…noindex…">` (n'importe quel ordre d'attributs). */
export function metaNoindex(html: string): boolean {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    const nom = (a["name"] ?? "").toLowerCase();
    if ((nom === "robots" || nom === "googlebot") && interditIndexation(a["content"] ?? "")) {
      return true;
    }
  }
  return false;
}

/**
 * En-tête `X-Robots-Tag` : sans nom d'agent (ou `googlebot` / `*`), `noindex` ou `none`.
 * Un nom d'agent ouvre une portée qui dure jusqu'au prochain nom (`googlebot: noindex, nofollow`).
 */
export function enteteNoindex(valeur: string | null | undefined): boolean {
  if (!valeur) return false;
  let agent = "";
  for (const brut of valeur.split(",")) {
    const t = brut.trim();
    const m = /^([a-z0-9-]+)\s*:\s*(.*)$/i.exec(t);
    let directive = t;
    if (m && m[1]!.toLowerCase() !== "unavailable_after") {
      agent = m[1]!.toLowerCase();
      directive = m[2]!;
    }
    const cible = agent === "" || agent === "googlebot" || agent === "*";
    if (cible && interditIndexation(directive)) return true;
  }
  return false;
}

/** Canonique de la page, entités décodées, résolue sur l'URL de la page. `null` si absente. */
export function extraireCanonique(html: string, pageUrl: string): string | null {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attributs(m[0]);
    const rel = (a["rel"] ?? "").toLowerCase().split(/\s+/);
    if (rel.includes("canonical") && a["href"]) return normaliserUrl(a["href"], pageUrl);
  }
  return null;
}

/** Liens internes (même hôte) d'une page, normalisés, dédoublonnés, plafonnés. */
export function extraireLiensInternes(html: string, pageUrl: string, max = 200): string[] {
  const hote = new URL(pageUrl).host.toLowerCase();
  const vus = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    const href = attributs(m[0])["href"];
    if (!href || href.startsWith("#")) continue;
    const n = normaliserUrl(href, pageUrl);
    if (!n || new URL(n).host.toLowerCase() !== hote) continue;
    vus.add(n);
    if (vus.size >= max) break;
  }
  return [...vus];
}

export interface ReponsePage {
  /** Statut HTTP ; `null` = injoignable (réseau, délai). */
  readonly statut: number | null;
  readonly xRobotsTag?: string | null;
  readonly typeContenu?: string | null;
  readonly html?: string;
}

/** Classe une URL du plan. `autorisee` : robots.txt laisse passer Googlebot. */
export function classer(url: string, r: ReponsePage, autorisee: boolean): Motif | "ok" {
  if (r.statut === null) return "injoignable";
  if ([301, 302, 303, 307, 308].includes(r.statut)) return "redirection";
  if (r.statut !== 200) return "statut_non_200";
  if (enteteNoindex(r.xRobotsTag)) return "noindex_entete";
  const estHtml = (r.typeContenu ?? "text/html").toLowerCase().includes("html");
  if (estHtml) {
    const html = r.html ?? "";
    if (metaNoindex(html)) return "noindex_meta";
    if (!autorisee) return "bloquee_robots";
    const canon = extraireCanonique(html, url);
    if (canon === null) return "canonique_absente";
    if (canon !== normaliserUrl(url)) return "canonique_differente";
    return "ok";
  }
  return autorisee ? "ok" : "bloquee_robots";
}

export interface Ecart {
  readonly url: string;
  readonly motif: Motif;
  /** Lien interne seulement : la cible cassée ou redirigée. */
  readonly cible?: string;
  /** Détail court sans donnée (statut, canonique relevée). */
  readonly detail?: string;
  readonly sousPlan?: string;
}

export const ECARTS_MAX = 500;

export function cleEcart(e: Ecart): string {
  return `${e.motif}|${e.url}|${e.cible ?? ""}`;
}

/** Écarts présents aujourd'hui et absents de la liste précédente (« nouvelle incohérence »). */
export function nouveauxEcarts(
  aujourdhui: ReadonlyArray<Ecart>,
  clesPrecedentes: ReadonlyArray<string>,
): Ecart[] {
  const avant = new Set(clesPrecedentes);
  return aujourdhui.filter((e) => !avant.has(cleEcart(e)));
}
