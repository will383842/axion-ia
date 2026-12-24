/**
 * Tâche `jsonld-validateur` (P-dc-1) : une fois par jour, lit le HTML servi d'une page témoin par gabarit
 * et valide son JSON-LD. ÉTEINTE PAR DÉFAUT : sans `JSONLD_VALIDATEUR_ENABLED="true"` EXACT, elle saute
 * avant toute requête. Aucune migration : instantané dans `ContentGenConfig`, clé `seo:jsonld-validateur`.
 * Débit borné : une requête à la fois, pause entre deux, délai de 10 s.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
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
  | {
      readonly issue: "fait";
      readonly gabarits: number;
      readonly erreurs: number;
      readonly pagesNonLues: number;
    };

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

export interface ResolutionPlans {
  readonly trouves: Map<string, string>;
  /** Plans (index ou sous-plans) dont la lecture a échoué : non 200, délai dépassé ou erreur réseau. */
  readonly nonLus: number;
}

/**
 * Première adresse du plan du site satisfaisant le motif de chaque témoin (clé = gabarit).
 * Une pause sépare aussi deux lectures de plans.
 */
export async function resoudrePrefixes(
  f: typeof fetch,
  base: string,
  motifs: ReadonlyMap<string, RegExp>,
  pause: (ms: number) => Promise<void> = async () => {},
): Promise<ResolutionPlans> {
  const trouves = new Map<string, string>();
  let nonLus = 0;
  if (motifs.size === 0) return { trouves, nonLus };
  const index = await lire(f, `${base}/sitemap-index.xml`);
  if (index.statut !== 200) nonLus++;
  const sousPlans = [...index.texte.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
    .map((m) => m[1]!)
    .slice(0, 60);
  for (const sp of sousPlans) {
    if (trouves.size >= motifs.size) break;
    await pause(PAUSE_ENTRE_REQUETES_MS);
    const xml = await lire(f, sp);
    if (xml.statut !== 200) {
      nonLus++;
      continue;
    }
    for (const m of xml.texte.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      let chemin: string;
      try {
        chemin = new URL(m[1]!).pathname;
      } catch {
        continue;
      }
      for (const [gabarit, motif] of motifs) {
        if (!trouves.has(gabarit) && motif.test(chemin)) trouves.set(gabarit, chemin);
      }
    }
  }
  return { trouves, nonLus };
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

  const motifs = new Map(temoins.flatMap((t) => (t.motif ? [[t.gabarit, t.motif] as const] : [])));
  const { trouves: resolus, nonLus: plansNonLus } = await resoudrePrefixes(f, base, motifs, pause);
  let pagesNonLues = plansNonLus;
  const lignes: LigneGabarit[] = [];
  for (const t of temoins) {
    const chemin = t.chemin ?? (t.motif ? (resolus.get(t.gabarit) ?? null) : null);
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
      pagesNonLues++;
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
        ...(deps.maintenant ? { maintenant: deps.maintenant() } : {}),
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
  if (pagesNonLues > 0)
    console.warn(`[jsonld-validateur] ${pagesNonLues} page(s) ou plan(s) non lus (statut ≠ 200).`);
  return {
    issue: "fait",
    gabarits: lignes.length,
    erreurs: lignes.filter((l) => l.verdict === "erreur").length,
    pagesNonLues,
  };
}

/** Relecture tolérante de l'instantané (valeur brute de la base). */
export function lireInstantane(valeur: unknown): InstantaneJsonLd | null {
  if (typeof valeur !== "object" || valeur === null) return null;
  const v = valeur as Partial<InstantaneJsonLd>;
  if (typeof v.leJour !== "string" || !Array.isArray(v.lignes)) return null;
  return { leJour: v.leJour, lignes: v.lignes };
}
