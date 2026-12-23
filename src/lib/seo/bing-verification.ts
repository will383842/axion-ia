/**
 * État « site vérifié chez Bing », fondé sur `GetUserSites` (P-bing-8).
 *
 * La balise `msvalidate.01` n'est qu'une méthode de vérification parmi d'autres : se fier à la
 * variable qui la pose affichait un faux rouge. Lecture seule ; la clé ne sort jamais dans un journal.
 */

export interface BingWmtSite {
  readonly url: string;
  readonly verifie: boolean;
}

/**
 * Sites du compte et leur vérification (`GetUserSites`).
 * `null` si clé absente, erreur ou forme inconnue. Délai court : appelé au rendu de la console.
 */
export async function bingWmtGetUserSites(): Promise<ReadonlyArray<BingWmtSite> | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;
  const url = `https://ssl.bing.com/webmaster/api.svc/json/GetUserSites?apikey=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) {
      console.error(`[bing-verification] GetUserSites ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { d?: unknown };
    if (!Array.isArray(data.d)) return null;
    const sites: BingWmtSite[] = [];
    for (const r of data.d as Array<Record<string, unknown> | null>) {
      if (typeof r?.["Url"] !== "string") continue;
      sites.push({ url: r["Url"], verifie: r["IsVerified"] === true });
    }
    return sites;
  } catch (err) {
    console.error(
      `[bing-verification] GetUserSites error: ${err instanceof Error ? err.name : "erreur"}`,
    );
    return null;
  }
}

export interface EtatVerificationBing {
  readonly ok: boolean;
  /** Vrai quand l'API n'a pas pu être lue : ni « en règle », ni « à configurer ». */
  readonly nonLu: boolean;
  readonly detail: string;
}

function hote(adresse: string): string | null {
  try {
    return new URL(adresse).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function etatVerificationBing(
  sites: ReadonlyArray<BingWmtSite> | null,
  siteUrl: string,
): EtatVerificationBing {
  if (sites === null) {
    return {
      ok: false,
      nonLu: true,
      detail:
        "Vérification non lue : clé Bing absente ou API sans réponse. À contrôler dans Bing Webmaster Tools.",
    };
  }
  const attendu = hote(siteUrl);
  const ok = attendu !== null && sites.some((s) => s.verifie && hote(s.url) === attendu);
  return {
    ok,
    nonLu: false,
    detail: ok
      ? "Site vérifié chez Bing (lu dans Bing Webmaster Tools)."
      : "Bing Webmaster Tools n'indique pas ce site comme vérifié.",
  };
}
