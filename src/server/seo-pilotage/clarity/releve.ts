/**
 * R19 : lecture de l'API d'export de Microsoft Clarity (lecture SEULE), UN appel par passage.
 * Documentation : learn.microsoft.com/clarity/setup-and-installation/clarity-data-export-api
 * (10 appels par projet et par jour ; `numOfDays` = 1, 2 ou 3 ; 3 dimensions au plus ; 1 000 lignes
 * au plus, sans pagination). Le contenu reçu est une DONNÉE : seuls des nombres et des chemins
 * publics nettoyés en sortent. Motifs d'échec fixes : jamais le jeton, l'adresse ni le corps.
 */
import { routing } from "../adaptateur/axion-i18n-routing";
import { regexConsole } from "../adaptateur/axion-lib-prefixe-admin";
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

/**
 * `absente` = pas dans la réponse (rien n'est su) ; `partielle` = lignes illisibles ou plafond
 * atteint (le total est un minimum) ; `lue` = lue en entier, y compris sans aucune ligne.
 */
export type EtatMesure = "lue" | "partielle" | "absente";
export type EtatsMesures = Readonly<Record<Mesure, EtatMesure>>;

export interface Lecture {
  readonly pages: PageClarity[];
  readonly tronque: boolean;
  readonly etats: EtatsMesures;
  /** Lignes lues puis écartées : autre hôte, console, adresse à jeton ou rubrique inconnue. */
  readonly ecartees: number;
}
export type ResultatClarity =
  | ({ readonly statut: "ok" } & Lecture)
  | { readonly statut: "indisponible"; readonly raison: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rubriques jamais gardées : espaces de personnes et adresses à jeton. */
export const SEGMENTS_ECARTES: ReadonlySet<string> = new Set([
  "apercu-contenu",
  "apporteur",
  "booking",
  "document",
  "espace-formateur",
  "espace-client",
  "espace-ressources",
  "formateur",
  "mes-donnees",
  "my-data",
  "portail",
  "questionnaire",
  "verifier-attestation",
]);
/** Rubriques publiques absentes de `routing.pathnames`. */
const SEGMENTS_HORS_ROUTING = [
  "apporteur-affaires",
  "apporteur-affaires-independant-formation-ia-entreprise",
  "ce-que-l-ia-fait",
  "devenir-commercial-ia",
  "guide-reseau",
  "ils-parlent-de-nous",
  "indeed",
  "leboncoin",
  "memo-isere",
  "mes-ressources",
  "pour",
  "secteurs",
  "tour-france-ia",
];
const SEGMENTS_PUBLICS: ReadonlySet<string> = new Set(
  [
    ...SEGMENTS_HORS_ROUTING,
    ...Object.values(routing.pathnames)
      .flatMap((p) => (typeof p === "string" ? [p] : Object.values(p)))
      .map((p) => p.split("/")[1] ?? ""),
  ].filter((s) => s !== "" && !s.startsWith("[") && !SEGMENTS_ECARTES.has(s)),
);

/**
 * Liste FERMÉE : une rubrique inconnue n'est pas gardée. C'est la protection de l'adresse de la
 * console quand `ADMIN_URL_PREFIX` manque sur le worker (`regexConsole()` rend alors `null`).
 */
export function estSegmentPublic(segment: string): boolean {
  return SEGMENTS_PUBLICS.has(segment);
}

/** Vrai si un segment ressemble à une donnée de personne ou à un jeton. */
function segmentSensible(s: string): boolean {
  if (s.includes("@") || UUID.test(s)) return true;
  if (/\d{6,}/.test(s) || /^[0-9a-f]{16,}$/i.test(s)) return true;
  // Jeton opaque : long, avec chiffres ET majuscules (les slugs du site sont en minuscules).
  if (s.length >= 16 && /\d/.test(s) && /[A-Z]/.test(s)) return true;
  return s.length >= 24 && !s.includes("-") && /\d/.test(s);
}

/** Adresse web complète ; `null` = non reconnue (à distinguer de « reconnue puis écartée »). */
function analyserAdresse(adresse: unknown): URL | null {
  if (typeof adresse !== "string") return null;
  try {
    const url = new URL(adresse);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** Chemin public sans paramètres ni ancre ; `null` = à ne pas garder. */
export function nettoyerChemin(adresse: unknown): string | null {
  const url = analyserAdresse(adresse);
  if (!url || !HOTES.has(url.hostname)) return null;
  const chemin = url.pathname;
  if (urlPorteUnSecret(chemin) || urlEstConsoleAdmin(chemin)) return null;
  if (regexConsole()?.test(chemin)) return null;
  const segments = chemin.split("/").filter(Boolean);
  const rubrique = /^(?:fr|en)$/.test(segments[0] ?? "") ? segments[1] : segments[0];
  if (rubrique !== undefined && !estSegmentPublic(rubrique)) return null;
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
export function analyserReponse(corps: unknown): Lecture | null {
  if (!Array.isArray(corps)) return null;
  const pages = new Map<string, Record<Mesure, Compte | null>>();
  const etats: Record<Mesure, EtatMesure> = {
    rage: "absente",
    morts: "absente",
    retours: "absente",
    erreurs: "absente",
  };
  let tronque = false;
  let ecartees = 0;
  for (const mesure of LISTE_MESURES) {
    const bloc = (corps as Array<{ metricName?: unknown; information?: unknown } | null>).find(
      (b) => b?.metricName === MESURES_CLARITY[mesure],
    );
    if (!bloc || !Array.isArray(bloc.information)) continue;
    const plafond = bloc.information.length >= LIGNES_MAX_CLARITY;
    if (plafond) tronque = true;
    const lisibles = bloc.information.flatMap((l: unknown) => {
      if (typeof l !== "object" || l === null) return [];
      const ligne = l as Record<string, unknown>;
      const adresse = adresseDe(ligne);
      const compte = compteDe(ligne);
      return compte && analyserAdresse(adresse) ? [{ adresse, compte }] : [];
    });
    // Des lignes, mais aucune avec une adresse ET des nombres lisibles : les champs ont changé.
    if (bloc.information.length > 0 && lisibles.length === 0) return null;
    etats[mesure] = plafond || lisibles.length < bloc.information.length ? "partielle" : "lue";
    for (const { adresse, compte } of lisibles) {
      const chemin = nettoyerChemin(adresse);
      if (!chemin) {
        ecartees += 1;
        continue;
      }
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
  if (LISTE_MESURES.every((m) => etats[m] === "absente")) return null;
  return { pages: [...pages].map(([chemin, m]) => ({ chemin, ...m })), tronque, etats, ecartees };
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
