/**
 * Extraits des sources du catalogue : ce qui a réellement été LU dans chaque page. Réglage
 * CONTENU_SOURCES_AVEC_EXTRAIT (éteint par défaut) : voir `sourcesAvecExtraitActif`.
 *
 * Stockage : ContentGenConfig, une clé `extrait_source_<id>` par source.
 */

import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { hote, suivreRedirectionsSures, urlHttpsPublique } from "../fact-check/hote-public";
import { nombresDe } from "../fact-check/nombres";

const PREFIXE = "extrait_source_";
const DELAI_MS = 10_000;
const OCTETS_MAX = 500 * 1024;
const PHRASES_MAX = 8;
const CARACTERES_MAX = 1500;
const VALIDITE_MS = 90 * 86_400_000;
const CACHE_MS = 10 * 60_000;
const EN_PARALLELE = 5;

export function sourcesAvecExtraitActif(
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return env["CONTENU_SOURCES_AVEC_EXTRAIT"] === "true";
}

export interface ExtraitSource {
  readonly url: string;
  readonly extrait: string;
  readonly luLe: string;
  readonly empreinte: string;
}

export interface DepsLecture {
  readonly resoudre?: (hote: string) => Promise<ReadonlyArray<string>>;
  readonly requeter?: (url: string, signal: AbortSignal) => Promise<Response>;
  readonly delaiMs?: number;
}

const resoudreDns = async (h: string) => (await lookup(h, { all: true })).map((a) => a.address);
const requeterHttp = (url: string, signal: AbortSignal) =>
  fetch(url, {
    redirect: "manual",
    signal,
    headers: { "user-agent": "Axion-IA-lecture-sources/1.0", accept: "text/html" },
  });

/** Corps lu en entier, ou `null` s'il dépasse le plafond. */
async function lireCorps(r: Response): Promise<Uint8Array | null> {
  const lecteur = r.body?.getReader();
  if (!lecteur) return null;
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await lecteur.read();
    if (done) return Buffer.concat(morceaux);
    total += value.byteLength;
    if (total > OCTETS_MAX) {
      await lecteur.cancel().catch(() => undefined);
      return null;
    }
    morceaux.push(value);
  }
}

function decoder(octets: Uint8Array, type: string): string {
  const jeu = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(jeu).decode(octets);
  } catch {
    return new TextDecoder().decode(octets);
  }
}

const ENTITES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  laquo: "«",
  raquo: "»",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  ccedil: "ç",
  ocirc: "ô",
  ugrave: "ù",
  icirc: "î",
  euro: "€",
};

const decoderEntites = (t: string): string =>
  t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (brut, nom: string) => {
    if (nom[0] !== "#") return ENTITES[nom.toLowerCase()] ?? brut;
    const code = /^#x/i.test(nom) ? parseInt(nom.slice(2), 16) : Number(nom.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : brut;
  });

/** Phrases de la page, chiffrées d'abord, dans les bornes. `null` si rien d'exploitable. */
function extraireDuHtml(html: string): string | null {
  const blocs = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|svg|nav|header|footer|aside|form|head)\b[\s\S]*?<\/\1>/gi,
      " ",
    )
    .replace(
      /<\/?(p|li|h[1-6]|td|tr|div|br|section|article|blockquote|ul|ol|table)\b[^>]*>/gi,
      "\n",
    )
    .replace(/<[^>]*>/g, " ");
  const phrases = [
    ...new Set(
      decoderEntites(blocs)
        .split("\n")
        .flatMap((b) => b.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/))
        .map((p) => p.trim())
        .filter((p) => p.length >= 40 && /[.!?»]$/.test(p)),
    ),
  ];
  const chiffree = (p: string) => nombresDe(p).some((n) => n.notable || n.annee);
  const ordre = [...phrases.filter(chiffree), ...phrases.filter((p) => !chiffree(p))];
  const retenues: string[] = [];
  let longueur = 0;
  for (const p of ordre) {
    if (retenues.length >= PHRASES_MAX) break;
    if (longueur + p.length + 1 > CARACTERES_MAX) continue;
    retenues.push(p);
    longueur += p.length + 1;
  }
  return retenues.length > 0 ? retenues.join(" ") : null;
}

// ── Pages qui ne comptent pas comme lues ───────────────────────────────────────────────────────

/** Signes d'une page de consentement, anti-robot ou sans JavaScript. */
const MOTIFS_PAGE_DE_BLOCAGE: ReadonlyArray<RegExp> = [
  /\b(accept(er|ez|ons)?|refus(er|ez)|param[eé]tr(er|ez)|g[eé]rer|manage|reject)\b[^.!?]{0,40}\bcookies\b/i,
  /\b(nous utilisons|ce site utilise|we use|this (web)?site uses)\b[^.!?]{0,40}\bcookies\b/i,
  /captcha/i,
  /\b(activez|activer|enable)\b[^.!?]{0,30}\bjavascript\b/i,
  /\bjavascript\b[^.!?]{0,20}(d[eé]sactiv[eé]|disabled|requis|required|n[eé]cessaire)/i,
  /verify(ing)? (that )?you are (a )?human/i,
  /access denied|acc[eè]s refus[eé]/i,
];

export function ressembleAPageDeBlocage(texte: string): boolean {
  return MOTIFS_PAGE_DE_BLOCAGE.some((m) => m.test(texte));
}

/** Suffixes publics à deux étages présents au catalogue ou courants. */
const SUFFIXES_DOUBLES = new Set(["gouv.fr", "asso.fr", "co.uk", "org.uk", "gov.uk", "ac.uk"]);

function domaineEnregistrable(url: string): string {
  const etages = hote(url).toLowerCase().replace(/\.$/, "").split(".");
  const n = SUFFIXES_DOUBLES.has(etages.slice(-2).join(".")) ? 3 : 2;
  return etages.slice(-n).join(".");
}

/** La redirection a-t-elle mené ailleurs : autre domaine, ou racine au lieu de la page demandée ? */
export function redirectionHorsPage(demandee: string, finale: string): boolean {
  if (domaineEnregistrable(demandee) !== domaineEnregistrable(finale)) return true;
  return new URL(demandee).pathname !== "/" && new URL(finale).pathname === "/";
}

/** Lit une page et en rend l'extrait. Toute difficulté (refus, délai, taille, type) rend `null`. */
export async function lireExtrait(url: string, deps: DepsLecture = {}): Promise<string | null> {
  if (!urlHttpsPublique(url)) return null;
  const signal = AbortSignal.timeout(deps.delaiMs ?? DELAI_MS);
  const requeter = deps.requeter ?? requeterHttp;
  try {
    const { reponse, urlFinale } = await suivreRedirectionsSures(url, {
      resoudre: deps.resoudre ?? resoudreDns,
      requeter: (u) => requeter(u, signal),
    });
    const type = reponse.headers.get("content-type") ?? "";
    if (
      reponse.status !== 200 ||
      !/^\s*(text\/html|application\/xhtml\+xml)/i.test(type) ||
      redirectionHorsPage(url, urlFinale)
    ) {
      await reponse.body?.cancel().catch(() => undefined);
      return null;
    }
    const octets = await lireCorps(reponse);
    const extrait = octets ? extraireDuHtml(decoder(octets, type)) : null;
    return extrait && !ressembleAPageDeBlocage(extrait) ? extrait : null;
  } catch {
    return null;
  }
}

// ── Cache mémoire ──────────────────────────────────────────────────────────────────────────────

const cache = new Map<string, ExtraitSource>();
let hydrateLe = 0;
let enCours: Promise<void> | null = null;

export function viderCacheExtraits(): void {
  cache.clear();
  hydrateLe = 0;
  enCours = null;
}

function lireValeur(v: unknown): ExtraitSource | null {
  if (typeof v !== "object" || v === null) return null;
  const e = v as Partial<ExtraitSource>;
  if (typeof e.url !== "string" || typeof e.extrait !== "string" || typeof e.luLe !== "string") {
    return null;
  }
  return { url: e.url, extrait: e.extrait, luLe: e.luLe, empreinte: e.empreinte ?? "" };
}

async function chargerCache(): Promise<void> {
  try {
    const { prisma } = await import("@/lib/prisma");
    const lignes = await prisma.contentGenConfig.findMany({
      where: { key: { startsWith: PREFIXE } },
      select: { key: true, value: true },
    });
    const urls = new Map(ALL_EXTERNAL_LINKS.map((l) => [l.id, l.url]));
    cache.clear();
    for (const ligne of lignes) {
      const id = ligne.key.slice(PREFIXE.length);
      const e = lireValeur(ligne.value);
      // Une source dont l'adresse a changé au catalogue doit être relue.
      if (e && (urls.get(id) ?? e.url) === e.url) cache.set(id, e);
    }
    hydrateLe = Date.now();
  } catch (err) {
    console.warn(
      "[extraits-sources] lecture impossible :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/** Remplit le cache (valable 10 minutes). Ne lève jamais. */
export function hydraterExtraits(): Promise<void> {
  if (Date.now() - hydrateLe < CACHE_MS) return Promise.resolve();
  enCours ??= chargerCache().finally(() => {
    enCours = null;
  });
  return enCours;
}

/** Pour les appelants synchrones : relance la lecture en arrière-plan si le cache est périmé. */
export function hydraterSiPerime(): void {
  void hydraterExtraits();
}

/** Extrait valide (moins de 90 jours) d'une source, depuis le cache. */
export function extraitDe(id: string): string | null {
  const e = cache.get(id);
  if (!e || !e.extrait.trim()) return null;
  const age = Date.now() - Date.parse(e.luLe);
  return age <= VALIDITE_MS ? e.extrait : null;
}

export function cacheExtraitsCharge(): boolean {
  return hydrateLe > 0;
}

/** Avertit (sans lever) quand aucune source lue n'est disponible. */
export function avertirSiAucuneSourceLue(nombre: number): void {
  if (nombre > 0) return;
  const cause = cacheExtraitsCharge()
    ? "aucun extrait valide en base"
    : "cache des extraits pas encore chargé";
  console.warn(`[extraits-sources] 0 source lue : ${cause}.`);
}

/**
 * Attend le chargement du cache et rend le nombre de sources lues disponibles (pour le worker de
 * génération). Réglage éteint : 0, sans lecture en base. Ne lève jamais.
 */
export async function attendreExtraits(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<number> {
  if (!sourcesAvecExtraitActif(env)) return 0;
  await hydraterExtraits();
  const nombre = [...cache.keys()].filter((id) => extraitDe(id)).length;
  avertirSiAucuneSourceLue(nombre);
  return nombre;
}

/** Retire les caractères nuls et les demi-codes Unicode isolés (refusés par la base). */
export function nettoyerTexte(texte: string): string {
  return texte.replaceAll("\u0000", "").replace(/\p{Surrogate}/gu, "");
}

/**
 * Relit les sources du catalogue et enregistre les extraits obtenus. Un échec laisse l'ancien
 * extrait en place : il expire de lui-même au bout de 90 jours.
 */
export async function rafraichirExtraits(
  deps: DepsLecture = {},
  liens: ReadonlyArray<{ readonly id: string; readonly url: string }> = ALL_EXTERNAL_LINKS,
): Promise<{ lus: number; total: number; erreurs: number }> {
  const { prisma } = await import("@/lib/prisma");
  const file = [...liens];
  let lus = 0;
  let erreurs = 0;
  const travailler = async () => {
    for (let lien = file.shift(); lien; lien = file.shift()) {
      // Une erreur sur une source ne fait perdre ni le bilan ni le reste de la file.
      try {
        const lu = await lireExtrait(lien.url, deps);
        const extrait = lu ? nettoyerTexte(lu) : "";
        if (!extrait) continue;
        const value = {
          url: lien.url,
          extrait,
          luLe: new Date().toISOString(),
          empreinte: createHash("sha256").update(extrait).digest("hex"),
        };
        const key = `${PREFIXE}${lien.id}`;
        await prisma.contentGenConfig.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        });
        cache.set(lien.id, value);
        lus += 1;
      } catch (err) {
        erreurs += 1;
        console.warn(
          `[extraits-sources] source ${lien.id} non enregistrée :`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  };
  await Promise.all(Array.from({ length: EN_PARALLELE }, travailler));
  return { lus, total: liens.length, erreurs };
}
