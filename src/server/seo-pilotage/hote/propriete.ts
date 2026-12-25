/**
 * Propriété Search Console (lot 25) : `sites.list`, LECTURE SEULE, appelée directement (le client
 * du lot 24 peut ne pas être fusionné). Rend la propriété configurée et son `permissionLevel`.
 * Jamais de jeton ni d'identifiant dans le résultat ni dans les journaux.
 */

import {
  compteServiceActif,
  jetonCompteService,
  suivreRefusGoogle,
} from "../adaptateur/axion-server-google-compte-service";
import { resoudreSiteUrl } from "../adaptateur/propriete";

const API_SITES = "https://www.googleapis.com/webmasters/v3/sites";
const URL_JETON = "https://oauth2.googleapis.com/token";

export type EtatPropriete =
  | { readonly etat: "ok"; readonly permissionLevel: string }
  | { readonly etat: "ecart"; readonly motif: "propriete_absente" | "droit_insuffisant" }
  | { readonly etat: "indisponible" };

export interface DepsPropriete {
  readonly fetchImpl?: typeof fetch;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** P-gsc-12 : autre propriété (défaut : `GSC_PROPERTY_URL`). */
  readonly propriete?: string;
}

const DROITS_SUFFISANTS = new Set(["siteOwner", "siteFullUser", "siteRestrictedUser"]);

/** Jeton personnel (défaut), ou compte de service s'il est allumé (P-gsc-10), jamais l'un pour l'autre. */
async function lireJeton(
  env: Readonly<Record<string, string | undefined>>,
  f: typeof fetch,
): Promise<string | null> {
  if (compteServiceActif(env)) return jetonCompteService("lecture", { env, fetchImpl: f });
  const id = env["GSC_OAUTH_CLIENT_ID"];
  const secret = env["GSC_OAUTH_CLIENT_SECRET"];
  const refresh = env["GSC_OAUTH_REFRESH_TOKEN"];
  if (!id || !secret || !refresh) return null;
  const t = await f(URL_JETON, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secret,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }).toString(),
  });
  if (!t.ok) return null;
  const jeton = ((await t.json()) as { access_token?: unknown }).access_token;
  return typeof jeton === "string" ? jeton : null;
}

export async function lirePropriete(deps: DepsPropriete = {}): Promise<EtatPropriete> {
  const env = deps.env ?? process.env;
  const f = deps.fetchImpl ?? fetch;
  const site = resoudreSiteUrl(deps.propriete, env);
  if (!site) return { etat: "indisponible" };
  try {
    const jeton = await lireJeton(env, f);
    if (jeton === null) return { etat: "indisponible" };
    const r = await f(API_SITES, { headers: { Authorization: `Bearer ${jeton}` } });
    if (!r.ok) {
      await suivreRefusGoogle(r, "lecture", jeton, env);
      return { etat: "indisponible" };
    }
    const liste =
      ((await r.json()) as { siteEntry?: Array<{ siteUrl?: unknown; permissionLevel?: unknown }> })
        .siteEntry ?? [];
    const ligne = liste.find((s) => s.siteUrl === site);
    if (!ligne || typeof ligne.permissionLevel !== "string") {
      return { etat: "ecart", motif: "propriete_absente" };
    }
    if (!DROITS_SUFFISANTS.has(ligne.permissionLevel)) {
      return { etat: "ecart", motif: "droit_insuffisant" };
    }
    return { etat: "ok", permissionLevel: ligne.permissionLevel };
  } catch {
    return { etat: "indisponible" };
  }
}
