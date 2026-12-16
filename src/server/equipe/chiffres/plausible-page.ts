/**
 * Visites d'UNE page sur 28 jours, lues chez Plausible (fiche H1). Même configuration et même
 * appel que `lirePlausible` : clé, identifiant du site, adresse, délai de 5 s. « indisponible »,
 * jamais zéro, quand la source manque ou échoue.
 */
type Env = Record<string, string | undefined>;
type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

const DELAI_MS = 5_000;

export type VisitesPage =
  { statut: "ok"; visiteurs: number; visites: number } | { statut: "indisponible" };

export async function lireVisitesPage(
  chemin: string,
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
): Promise<VisitesPage> {
  const cle = env["PLAUSIBLE_API_KEY"];
  const site = env["PLAUSIBLE_SITE_ID"];
  if (!cle || !site) return { statut: "indisponible" };
  const api = (env["NEXT_PUBLIC_PLAUSIBLE_API_URL"] ?? "https://plausible.axion-ia.com").replace(
    /\/+$/,
    "",
  );
  try {
    const res = await appel(`${api}/api/v2/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${cle}`, "content-type": "application/json" },
      body: JSON.stringify({
        site_id: site,
        metrics: ["visitors", "visits"],
        date_range: "28d",
        filters: [["is", "event:page", [chemin]]],
      }),
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (!res.ok) return { statut: "indisponible" };
    const json = (await res.json()) as { results?: Array<{ metrics?: unknown }> };
    const metrics = json.results?.[0]?.metrics;
    // Aucune ligne = aucune visite enregistrée sur la période (réponse valide), pas une panne.
    if (json.results !== undefined && json.results.length === 0) {
      return { statut: "ok", visiteurs: 0, visites: 0 };
    }
    if (!Array.isArray(metrics)) return { statut: "indisponible" };
    const [visiteurs, visites] = metrics;
    if (typeof visiteurs !== "number" || typeof visites !== "number")
      return { statut: "indisponible" };
    return { statut: "ok", visiteurs, visites };
  } catch {
    return { statut: "indisponible" };
  }
}
