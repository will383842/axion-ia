/**
 * Sentinelle anti-piratage (R11) : sur les chemins DÉJÀ sondés chaque jour (aucune URL de plus ;
 * les corps sont ceux de l'exploration, seules les pages stratégiques sont relues en Googlebot),
 * cherche les signes d'un site détourné : lien sortant ou `<script src>` hors liste blanche, mots
 * de spam, page qui change selon le visiteur (Googlebot ou navigateur), bouton « Retour »
 * détourné. LECTURE SEULE : elle constate et alerte (GRAVE), elle ne corrige jamais rien.
 *
 * Le résultat ne porte que des chemins du site, des noms d'hôte et des codes fixes : jamais de
 * contenu de page. Une page illisible n'est pas un constat (un doute se tait).
 */
import { requeteBornee, texteBorne, type Fetcher } from "./http";

export const UA_GOOGLEBOT =
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
export const UA_NAVIGATEUR =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/**
 * Liste blanche des hôtes de scripts : MIROIR de `script-src` dans `src/lib/csp.ts` (la CSP est
 * publique). `*.x` couvre les sous-domaines. Le test `sentinelle.spec.ts` vérifie la parité.
 */
export const HOTES_SCRIPTS_AUTORISES: ReadonlyArray<string> = [
  "challenges.cloudflare.com",
  "plausible.axion-ia.com",
  "www.clarity.ms",
  "*.clarity.ms",
  "snap.licdn.com",
  "connect.facebook.net",
  "assets.calendly.com",
];
/**
 * Hôtes de liens sortants admis en plus (le site lui-même et ses sous-domaines sont toujours admis).
 * Relevés dans le code du site : pied de page (`Footer.tsx` : LinkedIn, Facebook), réservation
 * (Calendly), photos (Unsplash), sources citées par les pages (textes officiels, Wikipédia,
 * éditeurs d'IA). Les articles viennent de la base et citent des sources variables : cette liste
 * ne décide PAS seule d'une alerte (voir `liensSignales`).
 */
export const HOTES_LIENS_EXTRA: ReadonlyArray<string> = [
  "www.linkedin.com",
  "linkedin.com",
  "www.facebook.com",
  "facebook.com",
  "calendly.com",
  "*.calendly.com",
  "unsplash.com",
  "*.unsplash.com",
  "*.wikipedia.org",
  "*.gouv.fr",
  "*.europa.eu",
  "www.insee.fr",
  "www.cnil.fr",
  "www.francecompetences.fr",
  "www.bpifrance.fr",
  "github.com",
  "www.anthropic.com",
  "docs.anthropic.com",
  "openai.com",
  "learn.microsoft.com",
  "developers.google.com",
  "cloud.google.com",
];

/** Suffixes d'hôte très prisés des réseaux de spam : un lien vers eux est un signal à lui seul. */
const SUFFIXES_SPAM: ReadonlyArray<string> = [
  "xyz",
  "top",
  "click",
  "loan",
  "win",
  "bid",
  "icu",
  "cyou",
  "buzz",
  "rest",
  "monster",
  "tk",
  "gq",
];
const MOTS_HOTE_SPAM: ReadonlyArray<string> = [
  "viagra",
  "cialis",
  "casino",
  "poker",
  "porn",
  "xxx",
  "escort",
  "payday",
  "replica",
  "betting",
];

export const MOTS_SPAM: ReadonlyArray<string> = [
  "viagra",
  "cialis",
  "casino en ligne",
  "online casino",
  "paris sportifs",
  "poker",
  "porn",
  "xxx",
  "escort",
  "payday loan",
  "replica watches",
  "crédit rapide sans justificatif",
  "buy cheap",
];

export type CodeConstat =
  "lien_hors_liste" | "script_hors_liste" | "spam" | "cloaking" | "retour_detourne";

export interface Constat {
  readonly chemin: string;
  readonly code: CodeConstat;
  /** Nom d'hôte ou mot de la liste fixe ; jamais de texte libre de la page. */
  readonly detail: string;
}

export function hoteAutorise(hote: string, liste: ReadonlyArray<string>, site: string): boolean {
  const h = hote.toLowerCase();
  if (h === site || h.endsWith(`.${site}`)) return true;
  return liste.some((a) => (a.startsWith("*.") ? h.endsWith(a.slice(1)) : h === a));
}

function hoteDe(url: string, site: string): string | null {
  try {
    const u = new URL(url, `https://${site}/`);
    return u.protocol === "http:" || u.protocol === "https:" ? u.hostname : null;
  } catch {
    return null;
  }
}

export function hotesDeLiens(html: string, site: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"']+)["']/gi)) {
    const h = hoteDe(m[1] ?? "", site);
    if (h) out.add(h);
  }
  return [...out].sort();
}

export function hotesDeScripts(html: string, site: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi)) {
    const h = hoteDe(m[1] ?? "", site);
    if (h) out.add(h);
  }
  return [...out].sort();
}

/** Style en ligne qui masque un lien (texte caché, hors écran, taille nulle). */
const STYLE_CACHE =
  /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d])|(?:left|top|text-indent)\s*:\s*-\d{3,}|opacity\s*:\s*0(?![.\d])|(?:width|height)\s*:\s*0(?:px)?\s*[;"']/i;

function hoteSuspect(h: string): boolean {
  const bas = h.toLowerCase();
  const tld = bas.split(".").pop() ?? "";
  if (SUFFIXES_SPAM.includes(tld)) return true;
  const nu = bas.replace(/[-.]/g, "");
  return MOTS_HOTE_SPAM.some((m) => nu.includes(m));
}

/**
 * Liens sortants dignes d'une alerte GRAVE. Un lien vers un hôte INCONNU ne suffit pas : les
 * articles viennent de la base et citent des sources variables, d'où des faux positifs en série.
 * Signal fiable = hôte inconnu ET (dans le pied de page, qui est du code fixe et ne cite jamais
 * de source libre, OU lien masqué par un style en ligne, OU hôte à motif de spam).
 */
export function liensSignales(
  html: string,
  site: string,
  liste: ReadonlyArray<string>,
): Array<{ hote: string; raison: "pied" | "cache" | "spam" }> {
  const pied = html.slice(html.toLowerCase().lastIndexOf("<footer"));
  const estDansPied = html.toLowerCase().lastIndexOf("<footer") >= 0;
  const out = new Map<string, "pied" | "cache" | "spam">();
  for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
    const attrs = m[1] ?? "";
    const href = /\shref\s*=\s*["']([^"']+)["']/i.exec(` ${attrs}`)?.[1];
    const h = href ? hoteDe(href, site) : null;
    if (!h || hoteAutorise(h, liste, site) || out.has(h)) continue;
    const dansPied = estDansPied && pied.includes(m[0]);
    if (hoteSuspect(h)) out.set(h, "spam");
    else if (
      STYLE_CACHE.test(attrs.match(/style\s*=\s*"([^"]*)"|style\s*=\s*'([^']*)'/i)?.[0] ?? "")
    )
      out.set(h, "cache");
    else if (dansPied) out.set(h, "pied");
  }
  return [...out]
    .map(([hote, raison]) => ({ hote, raison }))
    .sort((a, b) => a.hote.localeCompare(b.hote));
}

function texteVisible(html: string): string {
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .toLowerCase();
}

export function motsDeSpam(html: string): string[] {
  const t = texteVisible(html);
  return MOTS_SPAM.filter((m) => new RegExp(`(?<![\\p{L}\\d])${m}(?![\\p{L}\\d])`, "u").test(t));
}

/** Corps des `<script>` en ligne (les blocs de données JSON-LD et autres ne sont pas du code). */
function scriptsEnLigne(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (
      /\ssrc\s*=/i.test(m[1] ?? "") ||
      /type\s*=\s*["'](?:application|importmap|speculationrules)/i.test(m[1] ?? "")
    )
      continue;
    out.push(m[2] ?? "");
  }
  return out;
}

const ACTION_UTILISATEUR =
  /\bonClick\b|\bonSubmit\b|\bonKey\w*\b|["'](?:click|submit|keydown|keyup|pointerdown|touchstart|touchend|mousedown)["']|\.on(?:click|submit)\s*=|\bon(?:click|submit)\s*=/;

/**
 * Détournement du bouton « Retour » : le code empile une entrée d'historique (`pushState`) ET
 * écoute `popstate` (ou `onpopstate`) sans qu'aucune action de l'utilisateur (clic, envoi, touche)
 * n'y figure. Un code qui n'empile qu'à l'action d'un utilisateur (ex. `VslFormulaire.tsx`) est légitime.
 */
export function detourneRetour(code: string): boolean {
  return (
    /history\s*\.\s*pushState\s*\(/.test(code) &&
    /popstate/i.test(code) &&
    !ACTION_UTILISATEUR.test(code)
  );
}

/** Empreinte de ce qui trahit un habillage par visiteur : titre, hôtes sortants, hôtes de scripts. */
export function empreinte(html: string, site: string): string {
  const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim().toLowerCase() ?? "";
  return JSON.stringify([titre, hotesDeLiens(html, site), hotesDeScripts(html, site)]);
}

export interface AnalyseDeps {
  readonly chemin: string;
  readonly site: string;
  readonly htmlNavigateur: string;
  readonly htmlGooglebot?: string | null;
  readonly hotesLiens?: ReadonlyArray<string>;
  readonly hotesScripts?: ReadonlyArray<string>;
}

/** Analyse PURE d'une page : la liste des constats (vide = rien à signaler). */
export function analyserPage(d: AnalyseDeps): Constat[] {
  const liste = [...(d.hotesScripts ?? HOTES_SCRIPTS_AUTORISES)];
  const liens = [...(d.hotesLiens ?? []), ...HOTES_LIENS_EXTRA, ...liste];
  const constats: Constat[] = [];
  const ajoute = (code: CodeConstat, detail: string) =>
    constats.push({ chemin: d.chemin, code, detail });
  for (const l of liensSignales(d.htmlNavigateur, d.site, liens)) ajoute("lien_hors_liste", l.hote);
  for (const h of hotesDeScripts(d.htmlNavigateur, d.site)) {
    if (!hoteAutorise(h, liste, d.site)) ajoute("script_hors_liste", h);
  }
  for (const m of motsDeSpam(d.htmlNavigateur)) ajoute("spam", m);
  if (
    typeof d.htmlGooglebot === "string" &&
    empreinte(d.htmlGooglebot, d.site) !== empreinte(d.htmlNavigateur, d.site)
  ) {
    ajoute("cloaking", "empreinte_differente");
  }
  if (scriptsEnLigne(d.htmlNavigateur).some(detourneRetour)) ajoute("retour_detourne", "pushState");
  return constats;
}

export interface SondeSentinelleResultat {
  /** « indisponible » : rien n'a pu être lu, ou Googlebot illisible partout (cloaking invérifiable). */
  readonly statut: "ok" | "signale" | "indisponible";
  readonly explorees: number;
  /** Pages lues en Googlebot / pages où la lecture a été tentée. */
  readonly googlebotLues: number;
  readonly googlebotTentees: number;
  readonly constats: ReadonlyArray<Constat>;
}

export interface DepsSentinelle {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly chemins: ReadonlyArray<string>;
  /** Corps déjà lus par la sonde d'exploration (même passage) : aucune relecture en navigateur. */
  readonly corps?: ReadonlyMap<string, string>;
  /** Seules ces pages sont relues en Googlebot (cloaking) ; absent = aucune relecture. */
  readonly strategiques?: ReadonlyArray<string>;
  readonly pause?: () => Promise<void>;
  readonly delaiMs?: number;
}

const CONSTATS_MAX = 50;

async function lire(f: Fetcher, url: string, ua: string, delaiMs?: number): Promise<string | null> {
  const r = await requeteBornee(f, url, { headers: { "user-agent": ua } }, delaiMs);
  if (!r.ok || !r.res.ok) return null;
  return texteBorne(r.res);
}

export async function sondeSentinelle(deps: DepsSentinelle): Promise<SondeSentinelleResultat> {
  const constats: Constat[] = [];
  const strat = new Set(deps.strategiques ?? []);
  let explorees = 0;
  let googlebotLues = 0;
  let googlebotTentees = 0;
  for (const chemin of deps.chemins) {
    const url = `https://${deps.hote}${chemin}`;
    let relu = false;
    let navigateur = deps.corps?.get(chemin) ?? null;
    if (navigateur === null) {
      navigateur = await lire(deps.fetcher, url, UA_NAVIGATEUR, deps.delaiMs);
      relu = true;
    }
    if (navigateur === null) continue; // page muette : un doute se tait
    let googlebot: string | null = null;
    if (strat.has(chemin)) {
      googlebotTentees += 1;
      googlebot = await lire(deps.fetcher, url, UA_GOOGLEBOT, deps.delaiMs);
      if (googlebot !== null) googlebotLues += 1;
      relu = true;
    }
    explorees += 1;
    constats.push(
      ...analyserPage({
        chemin,
        site: deps.hote,
        htmlNavigateur: navigateur,
        htmlGooglebot: googlebot,
      }),
    );
    if (relu && deps.pause) await deps.pause();
  }
  const aveugle = explorees === 0 || (googlebotTentees > 0 && googlebotLues === 0);
  return {
    statut: constats.length > 0 ? "signale" : aveugle ? "indisponible" : "ok",
    explorees,
    googlebotLues,
    googlebotTentees,
    constats: constats.slice(0, CONSTATS_MAX),
  };
}
