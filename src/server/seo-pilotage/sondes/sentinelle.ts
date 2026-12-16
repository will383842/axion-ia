/**
 * Sentinelle anti-piratage (R11) : sur les chemins DÉJÀ sondés chaque jour (aucune URL de plus),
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
/** Hôtes de liens sortants admis en plus (le site lui-même et ses sous-domaines sont toujours admis). */
export const HOTES_LIENS_EXTRA: ReadonlyArray<string> = [];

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
  for (const h of hotesDeLiens(d.htmlNavigateur, d.site)) {
    if (!hoteAutorise(h, liens, d.site)) ajoute("lien_hors_liste", h);
  }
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
  readonly statut: "ok" | "signale";
  readonly explorees: number;
  readonly constats: ReadonlyArray<Constat>;
}

export interface DepsSentinelle {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly chemins: ReadonlyArray<string>;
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
  let explorees = 0;
  for (const chemin of deps.chemins) {
    const url = `https://${deps.hote}${chemin}`;
    const navigateur = await lire(deps.fetcher, url, UA_NAVIGATEUR, deps.delaiMs);
    if (navigateur === null) continue; // page muette : un doute se tait
    const googlebot = await lire(deps.fetcher, url, UA_GOOGLEBOT, deps.delaiMs);
    explorees += 1;
    constats.push(
      ...analyserPage({
        chemin,
        site: deps.hote,
        htmlNavigateur: navigateur,
        htmlGooglebot: googlebot,
      }),
    );
    if (deps.pause) await deps.pause();
  }
  return {
    statut: constats.length > 0 ? "signale" : "ok",
    explorees,
    constats: constats.slice(0, CONSTATS_MAX),
  };
}
