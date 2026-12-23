/**
 * Propriété Search Console (lot 25) : `sites.list`, LECTURE SEULE, appelée directement (le client
 * du lot 24 peut ne pas être fusionné). Rend la propriété configurée et son `permissionLevel`.
 * Jamais de jeton ni d'identifiant dans le résultat ni dans les journaux.
 */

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

export async function lirePropriete(deps: DepsPropriete = {}): Promise<EtatPropriete> {
  const env = deps.env ?? process.env;
  const f = deps.fetchImpl ?? fetch;
  const site = resoudreSiteUrl(deps.propriete, env);
  const id = env["GSC_OAUTH_CLIENT_ID"];
  const secret = env["GSC_OAUTH_CLIENT_SECRET"];
  const refresh = env["GSC_OAUTH_REFRESH_TOKEN"];
  if (!site || !id || !secret || !refresh) return { etat: "indisponible" };
  try {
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
    if (!t.ok) return { etat: "indisponible" };
    const jeton = ((await t.json()) as { access_token?: unknown }).access_token;
    if (typeof jeton !== "string") return { etat: "indisponible" };
    const r = await f(API_SITES, { headers: { Authorization: `Bearer ${jeton}` } });
    if (!r.ok) return { etat: "indisponible" };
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
