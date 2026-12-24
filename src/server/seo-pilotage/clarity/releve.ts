/**
 * R19 : lecture de l'API d'export de Microsoft Clarity (lecture SEULE), UN appel par passage.
 * Documentation : learn.microsoft.com/clarity/setup-and-installation/clarity-data-export-api
 * (10 appels par projet et par jour ; `numOfDays` = 1, 2 ou 3 ; 3 dimensions au plus ; 1 000 lignes
 * au plus, sans pagination). Le contenu reçu est une DONNÉE : seuls des nombres et des chemins
 * publics nettoyés en sortent. Motifs d'échec fixes : jamais le jeton, l'adresse ni le corps.
 */
import {
  urlEstConsoleAdmin,
  urlPorteUnSecret,
} from "../adaptateur/axion-lib-analytics-routes-privees";

export const ADRESSE_EXPORT_CLARITY =
  "https://www.clarity.ms/export-data/api/v1/project-live-insights";
export const JOURS_CLARITY = 3;
export const LIGNES_MAX_CLARITY = 1000;
const DELAI_MS = 20_000;
const HOTES = new Set(["axion-ia.com", "www.axion-ia.com"]);

export type Env = Readonly<Record<string, string | undefined>>;
export type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

/** Noms des mesures, tels que les liste le serveur MCP officiel de Microsoft (1.0.5). */
export const MESURES_CLARITY = {
  rage: "RageClickCount",
  morts: "DeadClickCount",
  retours: "QuickbackClick",
  erreurs: "ScriptErrorCount",
} as const;
export type Mesure = keyof typeof MESURES_CLARITY;
export const LISTE_MESURES = Object.keys(MESURES_CLARITY) as Mesure[];

/** `touchees` = sessions où le signal est apparu ; `evenements` = nombre de fois. */
export interface Compte {
  readonly sessions: number;
  readonly touchees: number;
  readonly evenements: number;
}
export type PageClarity = { readonly chemin: string } & Readonly<Record<Mesure, Compte | null>>;

export type ResultatClarity =
  | { readonly statut: "ok"; readonly pages: PageClarity[]; readonly tronque: boolean }
  | { readonly statut: "indisponible"; readonly raison: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vrai si un segment ressemble à une donnée de personne ou à un jeton. */
function segmentSensible(s: string): boolean {
  if (s.includes("@") || UUID.test(s)) return true;
  if (/\d{6,}/.test(s) || /^[0-9a-f]{16,}$/i.test(s)) return true;
  // Jeton opaque : long, avec chiffres ET majuscules (les slugs du site sont en minuscules).
  if (s.length >= 16 && /\d/.test(s) && /[A-Z]/.test(s)) return true;
  return s.length >= 24 && !s.includes("-") && /\d/.test(s);
}

/** Chemin public sans paramètres ni ancre ; `null` = à ne pas garder. */
export function nettoyerChemin(adresse: unknown): string | null {
  if (typeof adresse !== "string") return null;
  let url: URL;
  try {
    url = new URL(adresse);
  } catch {
    return null;
  }
  if (!HOTES.has(url.hostname)) return null;
  const chemin = url.pathname;
  if (urlPorteUnSecret(chemin) || urlEstConsoleAdmin(chemin)) return null;
  const propre = chemin
    .split("/")
    .map((s) => {
      let clair: string;
      try {
        clair = decodeURIComponent(s);
      } catch {
        return ":id";
      }
      return segmentSensible(clair) ? ":id" : s;
    })
    .join("/");
  return propre.slice(0, 200);
}

const nombre = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** La clé de la dimension porte le nom de la dimension ; sa casse n'est pas garantie. */
const adresseDe = (ligne: Record<string, unknown>): unknown =>
  Object.entries(ligne).find(([k]) => k.toLowerCase() === "url")?.[1];

function compteDe(ligne: Record<string, unknown>): Compte | null {
  const sessions = nombre(ligne["sessionsCount"]);
  const part = nombre(ligne["sessionsWithMetricPercentage"]);
  const evenements = nombre(ligne["subTotal"]);
  if (sessions === null || part === null || evenements === null || part > 100) return null;
  return { sessions, touchees: Math.round((sessions * part) / 100), evenements };
}

/** Réponse de l'API → pages publiques ; `null` = forme non reconnue (rien n'est inventé). */
export function analyserReponse(corps: unknown): { pages: PageClarity[]; tronque: boolean } | null {
  if (!Array.isArray(corps)) return null;
  const pages = new Map<string, Record<Mesure, Compte | null>>();
  let tronque = false;
  let reconnues = 0;
  for (const mesure of LISTE_MESURES) {
    const bloc = (corps as Array<{ metricName?: unknown; information?: unknown } | null>).find(
      (b) => b?.metricName === MESURES_CLARITY[mesure],
    );
    if (!bloc || !Array.isArray(bloc.information)) continue;
    const lignes = bloc.information.filter(
      (l): l is Record<string, unknown> => typeof l === "object" && l !== null,
    );
    if (bloc.information.length >= LIGNES_MAX_CLARITY) tronque = true;
    const comptes = lignes.map((l) => ({ ligne: l, compte: compteDe(l) }));
    // Des lignes, mais aucune lisible : les noms de champs ont changé.
    if (lignes.length > 0 && !comptes.some((c) => c.compte)) return null;
    reconnues += 1;
    for (const { ligne, compte } of comptes) {
      const chemin = nettoyerChemin(adresseDe(ligne));
      if (!chemin || !compte) continue;
      const page = pages.get(chemin) ?? { rage: null, morts: null, retours: null, erreurs: null };
      const avant = page[mesure];
      page[mesure] = avant
        ? {
            sessions: avant.sessions + compte.sessions,
            touchees: avant.touchees + compte.touchees,
            evenements: avant.evenements + compte.evenements,
          }
        : compte;
      pages.set(chemin, page);
    }
  }
  if (reconnues === 0) return null;
  return { pages: [...pages].map(([chemin, m]) => ({ chemin, ...m })), tronque };
}

export async function lireClarity(
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
): Promise<ResultatClarity> {
  const non = (raison: string): ResultatClarity => ({ statut: "indisponible", raison });
  const jeton = env["CLARITY_EXPORT_TOKEN"]?.trim();
  if (!jeton) return non("jeton_absent");
  let reponse: Response;
  try {
    reponse = await appel(`${ADRESSE_EXPORT_CLARITY}?numOfDays=${JOURS_CLARITY}&dimension1=URL`, {
      headers: { Authorization: `Bearer ${jeton}` },
      signal: AbortSignal.timeout(DELAI_MS),
    });
  } catch {
    return non("clarity_injoignable");
  }
  if (reponse.status === 401 || reponse.status === 403) return non("jeton_refuse");
  if (reponse.status === 400) return non("requete_refusee");
  if (reponse.status === 429) return non("quota_depasse");
  if (!reponse.ok) return non("clarity_injoignable");
  let corps: unknown;
  try {
    corps = await reponse.json();
  } catch {
    return non("reponse_illisible");
  }
  const lu = analyserReponse(corps);
  return lu ? { statut: "ok", ...lu } : non("format_inconnu");
}
