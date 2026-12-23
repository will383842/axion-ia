/**
 * Sous-domaines exposés (R17) : relevé MENSUEL par les journaux publics de certificats (crt.sh,
 * puis Cert Spotter en repli, sans clé) et le DNS. Le résultat vit seulement en base (clé
 * `seo:hote:sous-domaines`), lu par la console d'administration : jamais journalisé, jamais dans
 * un courriel, jamais écrit dans le dépôt. Sources en panne = « indisponible », liste précédente gardée.
 * Les sous-domaines voulus viennent de `HOTE_SOUS_DOMAINES_VOULUS` (liste à virgules, hors dépôt).
 */
import { resolve4, resolve6 } from "node:dns/promises";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { analyserRobots, estAutorise } from "./robots-txt";

export const CLE_CONFIG_SOUS_DOMAINES = "seo:hote:sous-domaines";
export const NOMS_MAX = 50;
export const JOURS_ENTRE_RELEVES_SOUS_DOMAINES = 30;
const TIMEOUT_MS = 8_000;
const CORPS_MAX = 5_000_000;
const PAGES_CERTSPOTTER_MAX = 20;

export type Protection =
  | "noindex"
  | "disallow"
  | "acces_restreint"
  | "redirige"
  | "expose"
  | "sans_adresse"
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
}

export interface DepsSousDomaines {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: Date;
  readonly fetchImpl?: typeof fetch;
  /** Vrai si le nom a une adresse ; faux s'il n'en a pas ; lève si le résolveur est en panne. */
  readonly resoudre?: (nom: string) => Promise<boolean>;
}

async function lireJson(f: typeof fetch, url: string): Promise<unknown[] | null> {
  try {
    const r = await f(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const texte = await r.text();
    if (texte.length > CORPS_MAX) return null;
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

/** Noms du domaine vus dans les certificats (sans joker ni apex) ; `null` = sources en panne. */
export async function lireNomsCertificats(
  apex: string,
  f: typeof fetch = fetch,
): Promise<string[] | null> {
  let bruts: unknown[];
  const crt = await lireJson(f, `https://crt.sh/?q=%25.${apex}&output=json`);
  if (crt) {
    bruts = crt.flatMap((l) =>
      String((l as { name_value?: unknown }).name_value ?? "").split("\n"),
    );
  } else {
    const spotter = await lireCertSpotter(apex, f);
    if (!spotter) return null;
    bruts = spotter.flatMap((l) => (l as { dns_names?: unknown[] }).dns_names ?? []);
  }
  const valide = /^([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+$/;
  const noms = bruts
    .map((n) => String(n).trim().toLowerCase())
    .filter((n) => n.endsWith(`.${apex}`) && valide.test(n.slice(0, -apex.length)));
  return [...new Set(noms)].sort().slice(0, NOMS_MAX);
}

async function resoudreReel(nom: string): Promise<boolean> {
  let panne: unknown = null;
  for (const resoudre of [resolve4, resolve6]) {
    try {
      if ((await resoudre(nom)).length > 0) return true;
    } catch (e) {
      const c = (e as { code?: unknown }).code;
      if (c !== "ENODATA" && c !== "ENOTFOUND") panne = e;
    }
  }
  if (panne) throw panne;
  return false;
}

async function protection(
  nom: string,
  f: typeof fetch,
  resoudre: (n: string) => Promise<boolean>,
): Promise<Protection> {
  const lire = (chemin: string): Promise<Response> =>
    f(`https://${nom}${chemin}`, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  try {
    if (!(await resoudre(nom))) return "sans_adresse";
    const r = await lire("/");
    if (r.status === 401 || r.status === 403) return "acces_restreint";
    if (r.status >= 300 && r.status < 400) {
      const cible = r.headers.get("location") ?? "";
      const hote = new URL(cible, `https://${nom}/`).hostname;
      return hote.endsWith(".cloudflareaccess.com") ? "acces_restreint" : "redirige";
    }
    if (/noindex/i.test(r.headers.get("x-robots-tag") ?? "")) return "noindex";
    const html = (await r.text()).slice(0, 500_000);
    if (/<meta\b[^>]*\bname=["']robots["'][^>]*noindex/i.test(html)) return "noindex";
    const robots = await lire("/robots.txt");
    if (robots.ok) {
      const { groupes } = analyserRobots((await robots.text()).slice(0, 500_000));
      if (!estAutorise(groupes, "Googlebot", "/")) return "disallow";
    }
    return "expose";
  } catch {
    return "indisponible";
  }
}

export function lireReleveSousDomaines(value: unknown): ReleveSousDomaines | null {
  const v = value as Partial<ReleveSousDomaines> | null | undefined;
  return v && Array.isArray(v.noms) && (v.etat === "ok" || v.etat === "indisponible")
    ? { etat: v.etat, releveLe: v.releveLe ?? null, noms: v.noms }
    : null;
}

export async function etapeSousDomaines(apex: string, d: DepsSousDomaines): Promise<void> {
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
    const sortie: SousDomaine[] = [];
    // Par paquets : borne la durée du passage sans marteler nos propres hôtes.
    for (let i = 0; i < noms.length; i += 5) {
      sortie.push(
        ...(await Promise.all(
          noms.slice(i, i + 5).map(async (nom) => ({
            nom,
            voulu: voulus ? voulus.has(nom) : null,
            protection: await protection(nom, f, d.resoudre ?? resoudreReel),
          })),
        )),
      );
    }
    releve = { etat: "ok", releveLe: d.maintenant.toISOString().slice(0, 10), noms: sortie };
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
