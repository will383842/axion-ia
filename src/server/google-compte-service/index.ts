/**
 * P-gsc-10 : compte de service Google (Search Console et Indexing API) à la place du jeton personnel.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_GOOGLE_COMPTE_SERVICE_ENABLED="true"` exact, rien n'est lu ici et les
 * clients gardent le jeton personnel. ALLUMÉ, il n'y a JAMAIS de retour au jeton personnel : une clé
 * absente, invalide ou refusée donne une erreur claire et une alerte technique (une par cause et par jour).
 *
 * Clé : `GSC_SA_JSON`, le fichier JSON de Google, tel quel ou en base64. Ni la clé, ni l'adresse du
 * compte, ni un corps de réponse de Google ne passent dans un message, un journal ou une alerte.
 * Portées : lecture seule pour la Search Console ; `indexing` pour l'Indexing API, sur un autre jeton.
 * Jeton en mémoire seulement, renouvelé 5 minutes avant sa fin, un seul renouvellement à la fois.
 *
 * ⚠️ `scripts/seo/controle-compte-service.mjs` charge ce fichier directement avec Node, sans
 * installation : seulement des imports `node:` en tête, et aucune syntaxe TypeScript à transformer.
 */
import { createHash, createPrivateKey, sign, type KeyObject } from "node:crypto";

type Env = Readonly<Record<string, string | undefined>>;

const URL_JETON = "https://oauth2.googleapis.com/token";
const URL_PROPRIETES = "https://www.googleapis.com/webmasters/v3/sites";
const PORTEES = {
  lecture: "https://www.googleapis.com/auth/webmasters.readonly",
  indexation: "https://www.googleapis.com/auth/indexing",
} as const;
export type PorteeGoogle = keyof typeof PORTEES;

const DUREE_S = 3600;
const MARGE_MS = 5 * 60_000;
const DELAI_MS = 10_000;

export class CompteServiceError extends Error {
  readonly motif: string;
  readonly statut: number | null;
  constructor(motif: string, message: string, statut: number | null = null) {
    super(`Compte de service Google : ${message}`);
    this.name = "CompteServiceError";
    this.motif = motif;
    this.statut = statut;
  }
}

export function compteServiceActif(env: Env = process.env): boolean {
  return env["SEO_GOOGLE_COMPTE_SERVICE_ENABLED"] === "true";
}

interface Identifiants {
  readonly email: string;
  readonly cle: KeyObject;
  readonly idCle: string | null;
  /** Empreinte de la clé posée : une clé remplacée n'hérite jamais du jeton de l'ancienne. */
  readonly empreinte: string;
}

/** Lève une `CompteServiceError` sans détail : l'erreur d'origine peut citer le contenu de la clé. */
function lireIdentifiants(env: Env): Identifiants {
  const brut = env["GSC_SA_JSON"]?.trim();
  if (!brut) throw new CompteServiceError("cle_absente", "la clé GSC_SA_JSON n'est pas posée.");
  let o: Record<string, unknown> | null;
  try {
    const texte = brut.startsWith("{") ? brut : Buffer.from(brut, "base64").toString("utf8");
    o = JSON.parse(texte.trim()) as Record<string, unknown> | null;
  } catch {
    o = null;
  }
  const email = o?.["client_email"];
  const pem = o?.["private_key"];
  if (
    o?.["type"] !== "service_account" ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/.test(email) ||
    typeof pem !== "string"
  ) {
    throw new CompteServiceError(
      "cle_invalide",
      "GSC_SA_JSON n'est pas le fichier JSON d'un compte de service.",
    );
  }
  let cle: KeyObject | null;
  try {
    cle = createPrivateKey(pem.replace(/\\n/g, "\n"));
  } catch {
    cle = null;
  }
  if (cle?.asymmetricKeyType !== "rsa") {
    throw new CompteServiceError(
      "cle_invalide",
      "la clé privée de GSC_SA_JSON est abîmée ou incomplète.",
    );
  }
  const idCle = o["private_key_id"];
  return {
    email,
    cle,
    idCle: typeof idCle === "string" ? idCle : null,
    empreinte: createHash("sha256").update(brut).digest("hex"),
  };
}

function assertion(i: Identifiants, portee: PorteeGoogle, maintenantMs: number): string {
  const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString("base64url");
  const iat = Math.floor(maintenantMs / 1000);
  const entete = { alg: "RS256", typ: "JWT", ...(i.idCle ? { kid: i.idCle } : {}) };
  const corps = `${b64(entete)}.${b64({
    iss: i.email,
    scope: PORTEES[portee],
    aud: URL_JETON, // jamais le `token_uri` du fichier
    iat,
    exp: iat + DUREE_S,
  })}`;
  return `${corps}.${sign("RSA-SHA256", Buffer.from(corps), i.cle).toString("base64url")}`;
}

/** Code court de Google (`invalid_grant`…) ; tout autre texte est ignoré. */
const codeSur = (v: unknown): string | null =>
  typeof v === "string" && /^[A-Za-z_]{1,60}$/.test(v) ? v : null;

interface Jeton {
  readonly jeton: string;
  readonly expireLe: number;
}

async function demanderJeton(
  i: Identifiants,
  portee: PorteeGoogle,
  fetchImpl: typeof fetch,
  maintenantMs: number,
): Promise<Jeton> {
  let res: Response;
  try {
    res = await fetchImpl(URL_JETON, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: assertion(i, portee, maintenantMs),
      }).toString(),
      signal: AbortSignal.timeout(DELAI_MS),
    });
  } catch {
    throw new CompteServiceError("reseau", "Google injoignable pour obtenir un jeton.");
  }
  const corps = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    // Panne passagère : une cause à part, sinon elle ferait taire l'alerte d'un vrai refus ce jour-là.
    if (res.status === 429 || res.status >= 500) {
      throw new CompteServiceError(
        "jeton_indisponible",
        `Google indisponible pour obtenir un jeton (${res.status}).`,
        res.status,
      );
    }
    const code = codeSur(corps?.["error"]);
    throw new CompteServiceError(
      "jeton_refuse",
      `jeton refusé par Google (${res.status}${code ? `, ${code}` : ""}).`,
      res.status,
    );
  }
  const jeton = corps?.["access_token"];
  if (typeof jeton !== "string" || !jeton) {
    throw new CompteServiceError("reponse", "réponse de Google sans jeton.");
  }
  const duree = corps?.["expires_in"];
  const dureeS = typeof duree === "number" && Number.isFinite(duree) ? duree : DUREE_S;
  return { jeton, expireLe: maintenantMs + dureeS * 1000 };
}

/** Mémoire du processus : par portée, le jeton gardé et la demande en vol, chacun lié à sa clé. */
interface Memoire {
  garde: (Jeton & { readonly empreinte: string }) | null;
  enCours: { readonly empreinte: string; readonly demande: Promise<string> } | null;
}
const memoire: Record<PorteeGoogle, Memoire> = {
  lecture: { garde: null, enCours: null },
  indexation: { garde: null, enCours: null },
};
/** Cause → dernier jour signalé. */
let signales: Record<string, string> = {};

/** Tests seulement. */
export function reinitialiserCompteService(): void {
  for (const m of Object.values(memoire)) {
    m.garde = null;
    m.enCours = null;
  }
  signales = {};
}

/** Alerte technique, une par cause et par jour (mémoire, puis Redis). Ne bloque ni ne lève jamais. */
function signaler(motif: string, detail: string): void {
  const jour = new Date().toISOString().slice(0, 10);
  if (signales[motif] === jour) return;
  signales[motif] = jour;
  console.error(`[google-compte-service] ${detail}`);
  void import("@/server/notifications")
    .then(({ notify }) =>
      notify({
        category: "MONITORING_ALERT",
        payload: {
          kind: "google_compte_service",
          details: {
            titre: "Compte de service Google : accès en panne",
            detail: `${detail} Aucun retour au jeton personnel : les données Google ne sont plus relevées. Marche à suivre : R37, « Compte de service Google ».`,
          },
        },
        dedupKey: `google-compte-service:${motif}:${jour}`,
      }),
    )
    .then((r) => {
      // Envoi raté : la prochaine panne retentera, au lieu de se taire jusqu'à demain.
      if (Object.values(r.channels).includes("failed")) signales[motif] = "";
    })
    .catch(() => undefined);
}

/** Vrai si la clé posée est exploitable ; sinon alerte et faux. À n'appeler qu'allumé. */
export function compteServiceUtilisable(env: Env = process.env): boolean {
  try {
    lireIdentifiants(env);
    return true;
  } catch (err) {
    if (err instanceof CompteServiceError) signaler(err.motif, err.message);
    return false;
  }
}

export interface DepsCompteService {
  readonly fetchImpl?: typeof fetch;
  readonly env?: Env;
  readonly maintenant?: () => number;
}

/** Jeton d'accès de la portée demandée. Lève une `CompteServiceError` au message sûr, après alerte. */
export async function jetonCompteService(
  portee: PorteeGoogle,
  deps: DepsCompteService = {},
): Promise<string> {
  try {
    const maintenant = (deps.maintenant ?? Date.now)();
    const i = lireIdentifiants(deps.env ?? process.env);
    const { empreinte } = i;
    const m = memoire[portee];
    if (m.garde?.empreinte === empreinte && m.garde.expireLe - MARGE_MS > maintenant) {
      return m.garde.jeton;
    }
    if (m.enCours?.empreinte === empreinte) return await m.enCours.demande;
    const demande = demanderJeton(i, portee, deps.fetchImpl ?? fetch, maintenant)
      .then((j) => {
        m.garde = { ...j, empreinte };
        return j.jeton;
      })
      .finally(() => {
        m.enCours = null;
      });
    m.enCours = { empreinte, demande };
    return await demande;
  } catch (err) {
    if (err instanceof CompteServiceError) signaler(err.motif, err.message);
    throw err;
  }
}

/**
 * Après une réponse de l'API. Éteint : ne fait rien. Allumé : un 401 jette le jeton refusé (et lui
 * seul) ; un 401 ou un 403 hors quota alerte. Le corps est lu sur une copie : l'appelant garde le sien.
 */
export async function suivreRefusGoogle(
  res: Response,
  portee: PorteeGoogle,
  jeton: string,
  env: Env = process.env,
): Promise<void> {
  if (!compteServiceActif(env) || (res.status !== 401 && res.status !== 403)) return;
  const api = portee === "lecture" ? "la Search Console" : "l'Indexing API";
  if (res.status === 401) {
    if (memoire[portee].garde?.jeton === jeton) memoire[portee].garde = null;
    signaler(`api_401:${portee}`, `Compte de service Google : jeton refusé par ${api} (401).`);
    return;
  }
  const corps = (await res
    .clone()
    .json()
    .catch(() => null)) as {
    error?: { status?: unknown; errors?: ReadonlyArray<{ reason?: unknown }> };
  } | null;
  const erreurs = corps?.error?.errors;
  const codes = [
    ...(Array.isArray(erreurs) ? erreurs.map((e) => codeSur(e?.reason)) : []),
    codeSur(corps?.error?.status),
  ].filter((c): c is string => c !== null);
  if (codes.some((c) => /quota|limitExceeded|RESOURCE_EXHAUSTED/i.test(c))) return;
  signaler(
    `api_403:${portee}`,
    `Compte de service Google : accès refusé par ${api} (403${codes[0] ? `, ${codes[0]}` : ""}). Vérifier les droits du compte sur la propriété et que l'API est activée.`,
  );
}

/** La portée est en lecture seule : soumettre un plan du site est refusé sans appel, et signalé. */
export function signalerEcritureRefusee(): void {
  signaler(
    "ecriture",
    "Compte de service Google : la soumission d'un plan du site demande un droit d'écriture, non accordé. Éteindre GSC_SITEMAP_SUBMIT_ENABLED ou soumettre le plan à la main.",
  );
}

export interface ControleABlanc {
  /** Le compte voit la propriété `GSC_PROPERTY_URL` et peut la lire. */
  readonly voit: boolean;
  /** Le niveau permet aussi l'Indexing API (propriétaire). */
  readonly indexation: boolean;
  readonly message: string;
}

const NIVEAUX: Readonly<Record<string, string>> = {
  siteOwner: "Propriétaire",
  siteFullUser: "Autorisation complète",
  siteRestrictedUser: "Autorisation limitée",
};

/**
 * Contrôle à blanc, lancé à la main, utilisable AVANT l'allumage : un jeton de lecture, puis la liste
 * des propriétés du compte. N'écrit rien, n'alerte pas, ne touche pas au jeton gardé en mémoire.
 */
export async function controlerCompteService(
  deps: DepsCompteService = {},
): Promise<ControleABlanc> {
  const non = (message: string): ControleABlanc => ({ voit: false, indexation: false, message });
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const domaine = (p: string): string => (/^sc-domain:/i.test(p) ? p.toLowerCase() : p);
  const propriete = env["GSC_PROPERTY_URL"]?.trim();
  if (!propriete) return non("La propriété à contrôler (GSC_PROPERTY_URL) n'est pas posée.");
  let jeton: string;
  try {
    const maintenant = (deps.maintenant ?? Date.now)();
    jeton = (await demanderJeton(lireIdentifiants(env), "lecture", fetchImpl, maintenant)).jeton;
  } catch (err) {
    return non(err instanceof CompteServiceError ? err.message : "Contrôle impossible (jeton).");
  }
  let liste: unknown;
  try {
    const res = await fetchImpl(URL_PROPRIETES, {
      method: "GET",
      headers: { Authorization: `Bearer ${jeton}` },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!res.ok) {
      return non(
        `La Search Console refuse le compte (${res.status}). Vérifier que l'API Search Console est activée dans le projet Google.`,
      );
    }
    liste = ((await res.json()) as { siteEntry?: unknown } | null)?.siteEntry ?? [];
  } catch {
    return non("Search Console injoignable ou réponse illisible.");
  }
  const ligne = (Array.isArray(liste) ? liste : []).find(
    (l: { siteUrl?: unknown } | null) =>
      typeof l?.siteUrl === "string" && domaine(l.siteUrl) === domaine(propriete),
  ) as { permissionLevel?: unknown } | undefined;
  if (!ligne) {
    return non(
      "Le compte fonctionne mais ne voit pas la propriété : l'ajouter dans la Search Console (Paramètres, Utilisateurs et autorisations).",
    );
  }
  const code = String(ligne.permissionLevel);
  const niveau = Object.hasOwn(NIVEAUX, code) ? NIVEAUX[code] : undefined;
  if (!niveau) return non("Le compte est inscrit sur la propriété, mais sans droit de lecture.");
  const indexation = code === "siteOwner";
  return {
    voit: true,
    indexation,
    message: `Le compte voit la propriété (niveau : ${niveau}). Indexing API : ${indexation ? "niveau suffisant" : "il faudrait le niveau « Propriétaire »"}.`,
  };
}
