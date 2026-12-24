/**
 * Sous-domaines exposés (R17) : relevé MENSUEL par les journaux publics de certificats (crt.sh,
 * puis Cert Spotter en repli, sans clé) et le DNS. Le résultat vit seulement en base (clé
 * `seo:hote:sous-domaines`), lu par la console d'administration : jamais journalisé, jamais dans
 * un courriel, jamais écrit dans le dépôt. Sources en panne = « indisponible », liste précédente gardée.
 * Les sous-domaines voulus viennent de `HOTE_SOUS_DOMAINES_VOULUS` (liste à virgules, hors dépôt).
 * Aucun nom d'hôte ne part vers Sentry ; seules les adresses publiques sont interrogées.
 */
import { resolve4, resolve6 } from "node:dns/promises";
import * as Sentry from "@sentry/nextjs";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { lireBorne } from "../sondes/http";
import { adressePublique, lirePageEpinglee } from "./adresse";
import { analyserRobots, estAutorise } from "./robots-txt";

export const CLE_CONFIG_SOUS_DOMAINES = "seo:hote:sous-domaines";
export const NOMS_MAX = 50;
export const JOURS_ENTRE_RELEVES_SOUS_DOMAINES = 30;
const TIMEOUT_MS = 8_000;
const CORPS_MAX = 5_000_000;
const PAGE_MAX = 500_000;
const PAGES_CERTSPOTTER_MAX = 20;

export type Protection =
  | "noindex"
  | "disallow"
  | "acces_restreint"
  | "redirige"
  | "expose"
  | "sans_adresse"
  | "adresse_privee"
  | "indisponible";

export interface SousDomaine {
  readonly nom: string;
  /** `null` = liste des voulus non renseignée. */
  readonly voulu: boolean | null;
  readonly protection: Protection;
}

export interface ReleveSousDomaines {
  readonly etat: "ok" | "indisponible";
  /** Jour du dernier relevé réussi ; `null` = jamais. */
  readonly releveLe: string | null;
  readonly noms: ReadonlyArray<SousDomaine>;
  /** Noms vus dans les certificats ; au-delà de `NOMS_MAX`, la liste est coupée. */
  readonly total?: number;
}

export interface DepsSousDomaines {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: Date;
  readonly fetchImpl?: typeof fetch;
  /** Adresses du nom (vide = aucune) ; lève si le résolveur est en panne. */
  readonly resoudre?: (nom: string) => Promise<ReadonlyArray<string>>;
  /** GET sur l'adresse vérifiée (défaut : https épinglé). */
  readonly lirePage?: (nom: string, ip: string, chemin: string) => Promise<Response>;
}

async function lireJson(f: typeof fetch, url: string): Promise<unknown[] | null> {
  try {
    const r = await f(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const { texte, coupe } = await lireBorne(r, CORPS_MAX);
    if (coupe) return null;
    const j: unknown = JSON.parse(texte);
    return Array.isArray(j) ? j : null;
  } catch {
    return null;
  }
}

/**
 * Cert Spotter rend les certificats par pages, les plus anciens d'abord : on suit `after` jusqu'à la
 * page vide. Une page en panne, ou plus de pages que le plafond = `null` (jamais une liste partielle).
 */
async function lireCertSpotter(apex: string, f: typeof fetch): Promise<unknown[] | null> {
  const base = `https://api.certspotter.com/v1/issuances?domain=${apex}&include_subdomains=true&expand=dns_names`;
  const tout: unknown[] = [];
  let apres = "";
  for (let i = 0; i < PAGES_CERTSPOTTER_MAX; i++) {
    const page = await lireJson(f, apres ? `${base}&after=${encodeURIComponent(apres)}` : base);
    if (!page) return null;
    tout.push(...page);
    const id = (page.at(-1) as { id?: unknown } | undefined)?.id;
    if (typeof id !== "string" || id === apres) return tout;
    apres = id;
  }
  return null;
}

const champ = (l: unknown, cle: string): unknown =>
  typeof l === "object" && l !== null ? (l as Record<string, unknown>)[cle] : undefined;

/** Noms du domaine (sans joker ni apex) ; les éléments mal formés sont ignorés. */
function nomsDuDomaine(apex: string, bruts: unknown[]): string[] {
  const valide = /^([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+$/;
  const noms = bruts
    .filter((n): n is string => typeof n === "string")
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n.endsWith(`.${apex}`) && valide.test(n.slice(0, -apex.length)));
  return [...new Set(noms)].sort();
}

/**
 * TOUS les noms vus dans les certificats ; `null` = sources en panne ou aucun nom (un domaine qui a
 * des certificats n'en a jamais zéro : c'est la source qui se trompe).
 */
export async function lireNomsCertificats(
  apex: string,
  f: typeof fetch = fetch,
): Promise<string[] | null> {
  const crt = await lireJson(f, `https://crt.sh/?q=%25.${apex}&output=json`);
  if (crt) {
    const noms = nomsDuDomaine(
      apex,
      crt.flatMap((l) => {
        const v = champ(l, "name_value");
        return typeof v === "string" ? v.split("\n") : [];
      }),
    );
    if (noms.length > 0) return noms;
  }
  const spotter = await lireCertSpotter(apex, f);
  if (!spotter) return null;
  const noms = nomsDuDomaine(
    apex,
    spotter.flatMap((l) => {
      const v = champ(l, "dns_names");
      return Array.isArray(v) ? v : [];
    }),
  );
  return noms.length > 0 ? noms : null;
}

async function resoudreReel(nom: string): Promise<string[]> {
  let panne: unknown = null;
  const adresses: string[] = [];
  for (const resoudre of [resolve4, resolve6]) {
    try {
      adresses.push(...(await resoudre(nom)));
    } catch (e) {
      const c = (e as { code?: unknown }).code;
      if (c !== "ENODATA" && c !== "ENOTFOUND") panne = e;
    }
  }
  if (panne && adresses.length === 0) throw panne;
  return adresses;
}

async function protection(nom: string, d: DepsSousDomaines): Promise<Protection> {
  try {
    const adresses = await (d.resoudre ?? resoudreReel)(nom);
    const ip = adresses[0];
    if (ip === undefined) return "sans_adresse";
    if (!adresses.every(adressePublique)) return "adresse_privee";
    const lire = (chemin: string): Promise<Response> =>
      d.lirePage ? d.lirePage(nom, ip, chemin) : lirePageEpinglee(nom, ip, chemin, TIMEOUT_MS);
    const r = await lire("/");
    const abandonner = (): void => void r.body?.cancel().catch(() => undefined);
    if (r.status === 401 || r.status === 403) return (abandonner(), "acces_restreint");
    if (r.status >= 300 && r.status < 400) {
      abandonner();
      const cible = r.headers.get("location") ?? "";
      const hote = new URL(cible, `https://${nom}/`).hostname;
      return hote.endsWith(".cloudflareaccess.com") ? "acces_restreint" : "redirige";
    }
    if (/noindex/i.test(r.headers.get("x-robots-tag") ?? "")) return (abandonner(), "noindex");
    const { texte: html } = await lireBorne(r, PAGE_MAX);
    if (/<meta\b[^>]*\bname=["']robots["'][^>]*noindex/i.test(html)) return "noindex";
    const robots = await lire("/robots.txt");
    if (robots.ok) {
      const { groupes } = analyserRobots((await lireBorne(robots, PAGE_MAX)).texte);
      if (!estAutorise(groupes, "Googlebot", "/")) return "disallow";
    } else void robots.body?.cancel().catch(() => undefined);
    return "expose";
  } catch {
    return "indisponible";
  }
}

export function lireReleveSousDomaines(value: unknown): ReleveSousDomaines | null {
  const v = value as Partial<ReleveSousDomaines> | null | undefined;
  return v && Array.isArray(v.noms) && (v.etat === "ok" || v.etat === "indisponible")
    ? {
        etat: v.etat,
        releveLe: v.releveLe ?? null,
        noms: v.noms,
        ...(typeof v.total === "number" ? { total: v.total } : {}),
      }
    : null;
}

/**
 * Portée Sentry isolée, sans fil d'Ariane ni trace : les requêtes (et leurs noms d'hôte) faites ici
 * ne sont jointes à aucun événement.
 */
function horsSentry<T>(travail: () => Promise<T>): Promise<T> {
  return Sentry.withIsolationScope((portee) => {
    portee.clearBreadcrumbs();
    return Sentry.suppressTracing(travail);
  });
}

export async function etapeSousDomaines(apex: string, d: DepsSousDomaines): Promise<void> {
  return horsSentry(() => releverSousDomaines(apex, d));
}

async function releverSousDomaines(apex: string, d: DepsSousDomaines): Promise<void> {
  const where = { key: CLE_CONFIG_SOUS_DOMAINES };
  const ligne = await d.prisma.contentGenConfig.findUnique({ where });
  const precedent = lireReleveSousDomaines(ligne?.value);
  if (precedent?.etat === "ok" && precedent.releveLe) {
    const age = (d.maintenant.getTime() - Date.parse(precedent.releveLe)) / 86_400_000;
    if (age < JOURS_ENTRE_RELEVES_SOUS_DOMAINES) return;
  }
  const f = d.fetchImpl ?? fetch;
  const noms = await lireNomsCertificats(apex, f);
  let releve: ReleveSousDomaines;
  if (noms === null) {
    releve = {
      etat: "indisponible",
      releveLe: precedent?.releveLe ?? null,
      noms: precedent?.noms ?? [],
      ...(precedent?.total !== undefined ? { total: precedent.total } : {}),
    };
  } else {
    const brut = d.env["HOTE_SOUS_DOMAINES_VOULUS"]?.trim();
    const voulus = brut
      ? new Set(
          ["www", ...brut.split(",")].map((x) => {
            const n = x.trim().toLowerCase();
            return n.endsWith(`.${apex}`) ? n : `${n}.${apex}`;
          }),
        )
      : null;
    const total = noms.length;
    const retenus = noms.slice(0, NOMS_MAX);
    const sortie: SousDomaine[] = [];
    // Par paquets : borne la durée du passage sans marteler nos propres hôtes.
    for (let i = 0; i < retenus.length; i += 5) {
      sortie.push(
        ...(await Promise.all(
          retenus.slice(i, i + 5).map(async (nom) => ({
            nom,
            voulu: voulus ? voulus.has(nom) : null,
            protection: await protection(nom, d),
          })),
        )),
      );
    }
    releve = { etat: "ok", releveLe: d.maintenant.toISOString().slice(0, 10), noms: sortie, total };
  }
  const value = JSON.parse(JSON.stringify(releve)) as object;
  await d.prisma.contentGenConfig.upsert({
    where,
    update: { value },
    create: {
      ...where,
      value,
      description: "Sous-domaines relevés chaque mois (R17), console d'administration seulement",
    },
  });
}
