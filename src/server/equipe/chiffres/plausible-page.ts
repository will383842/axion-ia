/**
 * Visites d'UNE page sur 28 jours, lues chez Plausible (fiche H1). Même configuration et même
 * appel que `lirePlausible` : clé, identifiant du site, adresse, délai de 5 s. « indisponible »,
 * jamais zéro, quand la source manque ou échoue.
 */
import { configPlausible, interrogerPlausible } from "@/server/seo-pilotage/sources-site/plausible";

type Env = Record<string, string | undefined>;
type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

export type VisitesPage =
  { statut: "ok"; visiteurs: number; visites: number } | { statut: "indisponible" };

export async function lireVisitesPage(
  chemin: string,
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
): Promise<VisitesPage> {
  const config = configPlausible(env);
  if (!config) return { statut: "indisponible" };
  try {
    const results = (await interrogerPlausible(
      config,
      {
        site_id: config.site,
        metrics: ["visitors", "visits"],
        date_range: "28d",
        filters: [["is", "event:page", [chemin]]],
      },
      { appel },
    )) as Array<{ metrics?: unknown }> | undefined;
    const metrics = results?.[0]?.metrics;
    // Aucune ligne = aucune visite enregistrée sur la période (réponse valide), pas une panne.
    if (results !== undefined && results.length === 0) {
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
