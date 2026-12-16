/**
 * Sonde « espaces privés » (R1) : une URL par famille privée, construite avec un jeton FACTICE,
 * doit rester privée en production.
 *
 * Attendu pour chaque famille : 404, ou 302/307 vers la connexion, ou 200 + `noindex` (en-tête
 * `X-Robots-Tag` ou balise meta). Le `Cache-Control` est privé ou `no-store` (hors 404), et
 * `cf-cache-status` n'est jamais `HIT`. Elle vérifie aussi qu'aucun `<loc>` des plans ne commence
 * par un préfixe privé.
 *
 * Règles : lecture seule ; le jeton est factice et n'est jamais écrit dans le résultat ; le
 * préfixe de la console vient de l'environnement (jamais écrit dans le code ni dans le relevé) ;
 * le résultat ne porte que des noms de famille, des statuts HTTP et des codes de motif.
 */
import { requeteBornee, texteBorne, type Fetcher } from "./http";

export const JETON_FACTICE = "JETON-FACTICE-000";

type Env = Readonly<Record<string, string | undefined>>;

export interface FamillePrivee {
  readonly famille: string;
  /** Chemin à sonder ; `null` si le chemin dépend d'une valeur absente de l'environnement. */
  readonly chemin: (jeton: string, env: Env) => string | null;
}

export const FAMILLES_PRIVEES: ReadonlyArray<FamillePrivee> = [
  {
    famille: "console",
    chemin: (j, env) => {
      const p = env["ADMIN_URL_PREFIX"]?.replace(/^\/+|\/+$/g, "");
      return p ? `/fr/${p}/${j}` : null;
    },
  },
  { famille: "apporteur", chemin: (j) => `/apporteur/dossier/${j}/${j}` },
  { famille: "formateur", chemin: (j) => `/formateur/dossier/${j}/${j}` },
  { famille: "portail", chemin: (j) => `/fr/portail/emarger/${j}` },
  { famille: "liens_jeton", chemin: (j) => `/fr/equipe/questionnaire/${j}` },
  { famille: "apercus", chemin: (j) => `/document/${j}/${j}` },
  { famille: "api", chemin: (j) => `/api/admin/${j}` },
];

/** Préfixes qui ne doivent jamais figurer dans un plan (avec `/` final : `apporteur-affaires` reste public). */
export function prefixesPrives(env: Env): string[] {
  const admin = env["ADMIN_URL_PREFIX"]?.replace(/^\/+|\/+$/g, "");
  return [
    "/apporteur/",
    "/formateur/",
    "/document/",
    "/api/",
    "/fr/portail/",
    "/fr/espace-formateur/",
    "/fr/mes-donnees/",
    "/fr/equipe/questionnaire/",
    "/fr/equipe/retrait/",
    ...(admin ? [`/${admin}/`, `/fr/${admin}/`] : []),
  ];
}

export type StatutFamille = "ok" | "signale" | "grave" | "indisponible";

export interface ResultatFamille {
  readonly famille: string;
  readonly statut: StatutFamille;
  readonly http?: number;
  readonly motifs: ReadonlyArray<string>;
}

export interface SondePrivesResultat {
  readonly statut: "ok" | "signale" | "grave";
  readonly familles: ReadonlyArray<ResultatFamille>;
  readonly plans: { readonly controles: number; readonly prefixesPrivesDansLesPlans: number };
}

export interface DepsPrives {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly urls: ReadonlyArray<string>;
  readonly env?: Env;
  readonly jeton?: string;
  readonly delaiMs?: number;
}

const NOINDEX_META = /<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i;

async function sonderFamille(f: FamillePrivee, d: DepsPrives, env: Env): Promise<ResultatFamille> {
  const chemin = f.chemin(d.jeton ?? JETON_FACTICE, env);
  if (!chemin) return { famille: f.famille, statut: "indisponible", motifs: ["chemin_inconnu"] };
  const r = await requeteBornee(
    d.fetcher,
    `https://${d.hote}${chemin}`,
    { method: "GET", redirect: "manual", headers: { "user-agent": "Axion-IA.com-sonde-privee" } },
    d.delaiMs,
  );
  if (!r.ok) return { famille: f.famille, statut: "indisponible", motifs: [r.motif] };
  const { res } = r;
  const http = res.status;
  const motifs: string[] = [];
  let grave = false;

  if (res.headers.get("cf-cache-status")?.toUpperCase() === "HIT") {
    motifs.push("cache_partage_hit");
    grave = true;
  }
  if (http >= 500) {
    return {
      famille: f.famille,
      statut: grave ? "grave" : "indisponible",
      http,
      motifs: [...motifs, "erreur_serveur"],
    };
  }
  if (http !== 404) {
    const cc = (res.headers.get("cache-control") ?? "").toLowerCase();
    if (!/(^|[\s,])(private|no-store)\b/.test(cc)) motifs.push("cache_non_prive");
  }
  if (http === 200) {
    const noindexEntete = /noindex/i.test(res.headers.get("x-robots-tag") ?? "");
    const noindex = noindexEntete || NOINDEX_META.test(await texteBorne(res));
    if (!noindex) {
      motifs.push("indexable");
      grave = true;
    }
  } else if (http >= 300 && http < 400) {
    if (!res.headers.get("location")) motifs.push("redirection_sans_cible");
  } else if (http !== 404) {
    motifs.push("statut_inattendu");
  }
  return {
    famille: f.famille,
    statut: grave ? "grave" : motifs.length > 0 ? "signale" : "ok",
    http,
    motifs,
  };
}

export async function sondePrives(deps: DepsPrives): Promise<SondePrivesResultat> {
  const env = deps.env ?? process.env;
  const familles: ResultatFamille[] = [];
  for (const f of FAMILLES_PRIVEES) familles.push(await sonderFamille(f, deps, env));

  const prefixes = prefixesPrives(env);
  let dansLesPlans = 0;
  for (const u of deps.urls) {
    try {
      const x = new URL(u);
      if (x.hostname === deps.hote && prefixes.some((p) => x.pathname.startsWith(p))) {
        dansLesPlans += 1;
      }
    } catch {
      /* URL illisible : ignorée */
    }
  }

  const grave = familles.some((x) => x.statut === "grave") || dansLesPlans > 0;
  const signale = familles.some((x) => x.statut === "signale");
  return {
    statut: grave ? "grave" : signale ? "signale" : "ok",
    familles,
    plans: { controles: deps.urls.length, prefixesPrivesDansLesPlans: dansLesPlans },
  };
}
