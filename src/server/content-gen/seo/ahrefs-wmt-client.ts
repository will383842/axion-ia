/**
 * Client Ahrefs Webmaster Tools — LECTURE SEULE (fiche R22, première tranche).
 *
 * Lit : liens entrants, liens cassés, note de santé du site.
 * Variable optionnelle `AHREFS_WMT_TOKEN` (déclarée dans `src/env.ts`, lue ici comme
 * `bing-wmt-client.ts` lit la sienne). Jeton absent : aucun appel réseau, jamais de
 * levée, résultat `{ ok: false, raison: "jeton_absent" }`.
 *
 * L'appel HTTP est injectable (`options.fetchImpl`) pour les tests. Le jeton n'est
 * jamais journalisé. Les chemins d'API et les champs de réponse n'ont pas pu être
 * relus depuis cet environnement : à confirmer au premier relevé réel ; toute forme
 * inattendue rend `{ ok: false, raison: "reponse_inattendue" }`.
 */

const AHREFS_API = "https://api.ahrefs.com/v3";
const DELAI_MS = 15_000;

export type AhrefsRaison = "jeton_absent" | "http" | "reponse_inattendue" | "reseau";

export type AhrefsResultat<T> =
  | { readonly ok: true; readonly donnees: T }
  | { readonly ok: false; readonly raison: AhrefsRaison; readonly statut?: number };

export interface AhrefsOptions {
  /** Appel HTTP injectable (tests). Défaut : `fetch` global. */
  readonly fetchImpl?: typeof fetch;
  /** Jeton explicite (tests). Défaut : `process.env.AHREFS_WMT_TOKEN`. */
  readonly jeton?: string | undefined;
  /** Domaine suivi. Défaut : `NEXT_PUBLIC_SITE_URL`, sinon https://axion-ia.com. */
  readonly site?: string;
}

export interface AhrefsLien {
  readonly urlSource: string;
  readonly urlCible: string;
}

export interface AhrefsLienCasse extends AhrefsLien {
  readonly codeHttp: number;
}

export interface AhrefsSante {
  readonly note: number;
}

function jetonDe(options: AhrefsOptions): string | undefined {
  const j = "jeton" in options ? options.jeton : process.env["AHREFS_WMT_TOKEN"];
  return j && j.length > 0 ? j : undefined;
}

function siteDe(options: AhrefsOptions): string {
  const brut = options.site ?? process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com";
  return brut.replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

async function lire<T>(
  chemin: string,
  params: Record<string, string>,
  options: AhrefsOptions,
  lecteur: (corps: Record<string, unknown>) => T | null,
): Promise<AhrefsResultat<T>> {
  const jeton = jetonDe(options);
  if (!jeton) return { ok: false, raison: "jeton_absent" };
  const appel = options.fetchImpl ?? fetch;
  const query = new URLSearchParams({ target: siteDe(options), ...params });
  try {
    const res = await appel(`${AHREFS_API}${chemin}?${query.toString()}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${jeton}`, Accept: "application/json" },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!res.ok) return { ok: false, raison: "http", statut: res.status };
    const corps = (await res.json()) as unknown;
    if (!corps || typeof corps !== "object") return { ok: false, raison: "reponse_inattendue" };
    const donnees = lecteur(corps as Record<string, unknown>);
    return donnees === null ? { ok: false, raison: "reponse_inattendue" } : { ok: true, donnees };
  } catch {
    // Jamais l'objet d'erreur : l'appel porte le jeton.
    return { ok: false, raison: "reseau" };
  }
}

function lignes(
  corps: Record<string, unknown>,
  cle: string,
): Array<Record<string, unknown>> | null {
  const v = corps[cle];
  return Array.isArray(v) ? (v as Array<Record<string, unknown>>) : null;
}

/** Liens entrants (source → page du site). */
export function ahrefsLireLiensEntrants(options: AhrefsOptions = {}) {
  return lire<ReadonlyArray<AhrefsLien>>(
    "/site-explorer/all-backlinks",
    { select: "url_from,url_to", limit: "1000" },
    options,
    (corps) => {
      const l = lignes(corps, "backlinks");
      if (!l) return null;
      const out: AhrefsLien[] = [];
      for (const r of l) {
        if (typeof r["url_from"] === "string" && typeof r["url_to"] === "string") {
          out.push({ urlSource: r["url_from"], urlCible: r["url_to"] });
        }
      }
      return out;
    },
  );
}

/** Liens cassés : liens entrants dont la cible répond une erreur. */
export function ahrefsLireLiensCasses(options: AhrefsOptions = {}) {
  return lire<ReadonlyArray<AhrefsLienCasse>>(
    "/site-explorer/broken-backlinks",
    { select: "url_from,url_to,http_code", limit: "1000" },
    options,
    (corps) => {
      const l = lignes(corps, "backlinks");
      if (!l) return null;
      const out: AhrefsLienCasse[] = [];
      for (const r of l) {
        if (
          typeof r["url_from"] === "string" &&
          typeof r["url_to"] === "string" &&
          typeof r["http_code"] === "number"
        ) {
          out.push({ urlSource: r["url_from"], urlCible: r["url_to"], codeHttp: r["http_code"] });
        }
      }
      return out;
    },
  );
}

/** Note de santé du site (0 à 100). */
export function ahrefsLireSante(options: AhrefsOptions = {}) {
  return lire<AhrefsSante>("/site-audit/health-score", {}, options, (corps) => {
    const n = corps["health_score"];
    return typeof n === "number" && Number.isFinite(n) ? { note: n } : null;
  });
}
