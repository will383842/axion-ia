/**
 * Tâche `jsonld-validateur` (P-dc-1) : une fois par jour, lit le HTML servi d'une page témoin par gabarit
 * et valide son JSON-LD. ÉTEINTE PAR DÉFAUT : sans `JSONLD_VALIDATEUR_ENABLED="true"` EXACT, elle saute
 * avant toute requête. Aucune migration : instantané dans `ContentGenConfig`, clé `seo:jsonld-validateur`.
 * Débit borné : une requête à la fois, pause entre deux, délai de 10 s.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SITE_URL } from "@/lib/seo";
import { TEMOINS, absencesDe, type Temoin } from "./temoins";
import { validerHtml, type Constat, type Verdict } from "./valider-html";

export const CLE_CONFIG_JSONLD = "seo:jsonld-validateur";
export const DELAI_REQUETE_MS = 10_000;
export const PAUSE_ENTRE_REQUETES_MS = 300;
const OCTETS_MAX = 3_000_000;
const AGENT = "Mozilla/5.0 (compatible; AxionIA-SEO-JsonLd/1.0; +https://axion-ia.com)";

export function jsonldValidateurActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["JSONLD_VALIDATEUR_ENABLED"] === "true";
}

export interface LigneGabarit {
  readonly gabarit: string;
  readonly chemin: string | null;
  readonly verdict: Verdict | "injoignable";
  readonly types: ReadonlyArray<string>;
  readonly constats: ReadonlyArray<Constat>;
}
export interface InstantaneJsonLd {
  readonly leJour: string;
  readonly lignes: ReadonlyArray<LigneGabarit>;
}

export type IssueJsonLd =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly gabarits: number; readonly erreurs: number };

export interface DepsJsonLd {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly pause?: (ms: number) => Promise<void>;
  readonly base?: string;
  readonly temoins?: ReadonlyArray<Temoin>;
}

async function lire(
  f: typeof fetch,
  url: string,
): Promise<{ statut: number | null; texte: string }> {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT, accept: "text/html,application/xml" },
      signal: AbortSignal.timeout(DELAI_REQUETE_MS),
    });
    const texte = r.status === 200 ? (await r.text()).slice(0, OCTETS_MAX) : "";
    return { statut: r.status, texte };
  } catch {
    return { statut: null, texte: "" };
  }
}

/** Première adresse du plan du site commençant par chaque préfixe demandé. */
async function resoudrePrefixes(
  f: typeof fetch,
  base: string,
  prefixes: ReadonlyArray<string>,
): Promise<Map<string, string>> {
  const trouves = new Map<string, string>();
  if (prefixes.length === 0) return trouves;
  const index = await lire(f, `${base}/sitemap-index.xml`);
  const sousPlans = [...index.texte.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
    .map((m) => m[1]!)
    .slice(0, 60);
  for (const sp of sousPlans) {
    if (trouves.size >= prefixes.length) break;
    const xml = await lire(f, sp);
    for (const m of xml.texte.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      let chemin: string;
      try {
        chemin = new URL(m[1]!).pathname;
      } catch {
        continue;
      }
      for (const p of prefixes) {
        // Une vraie page fille, pas le préfixe lui-même.
        if (!trouves.has(p) && chemin.startsWith(p) && chemin.length > p.length)
          trouves.set(p, chemin);
      }
    }
  }
  return trouves;
}

export async function tacheJsonldValidateur(deps: DepsJsonLd): Promise<IssueJsonLd> {
  const env = deps.env ?? process.env;
  if (!jsonldValidateurActif(env)) return { issue: "saute", motif: "eteint" };
  const f = deps.fetchImpl ?? fetch;
  const pause = deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = (deps.base ?? SITE_URL).replace(/\/$/, "");
  const temoins = deps.temoins ?? TEMOINS;
  const jour = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
    (deps.maintenant ?? (() => new Date()))(),
  );

  const prefixes = [...new Set(temoins.flatMap((t) => (t.prefixe ? [t.prefixe] : [])))];
  const resolus = await resoudrePrefixes(f, base, prefixes);
  const lignes: LigneGabarit[] = [];
  for (const t of temoins) {
    const chemin = t.chemin ?? (t.prefixe ? (resolus.get(t.prefixe) ?? null) : null);
    if (chemin === null) {
      lignes.push({
        gabarit: t.gabarit,
        chemin: null,
        verdict: "injoignable",
        types: [],
        constats: [],
      });
      continue;
    }
    const r = await lire(f, `${base}${chemin}`);
    if (r.statut !== 200) {
      lignes.push({
        gabarit: t.gabarit,
        chemin,
        verdict: "injoignable",
        types: [],
        constats: [],
      });
    } else {
      const v = validerHtml(r.texte, {
        ...(t.attendus ? { attendus: t.attendus } : {}),
        ...(t.forum ? { forum: true } : {}),
        absencesVoulues: absencesDe(t.gabarit),
      });
      lignes.push({
        gabarit: t.gabarit,
        chemin,
        verdict: v.verdict,
        types: v.types,
        constats: v.constats,
      });
    }
    await pause(PAUSE_ENTRE_REQUETES_MS);
  }

  const instantane: InstantaneJsonLd = { leJour: jour, lignes };
  const json = JSON.parse(JSON.stringify(instantane)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_JSONLD },
    update: { value: json },
    create: {
      key: CLE_CONFIG_JSONLD,
      value: json,
      description: "Validation quotidienne du JSON-LD servi, par gabarit (P-dc-1)",
    },
  });
  return {
    issue: "fait",
    gabarits: lignes.length,
    erreurs: lignes.filter((l) => l.verdict === "erreur").length,
  };
}

/** Relecture tolérante de l'instantané (valeur brute de la base). */
export function lireInstantane(valeur: unknown): InstantaneJsonLd | null {
  if (typeof valeur !== "object" || valeur === null) return null;
  const v = valeur as Partial<InstantaneJsonLd>;
  if (typeof v.leJour !== "string" || !Array.isArray(v.lignes)) return null;
  return { leJour: v.leJour, lignes: v.lignes };
}
