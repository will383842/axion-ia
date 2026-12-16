import { ETIQUETTE_CARTE_COLLABORATEURS } from "./carte-etiquette";
import { cheminsPublicsFiche } from "./chemins-publics";
import { cheminsHubDuMembre } from "./hubs-type-lecture";

/**
 * Invalidation d'une fiche depuis le worker : `revalidatePath` n'y a pas de contexte de requête,
 * on passe donc par la route interne (POST). Ne lève jamais ; rend `true` si la route a répondu 2xx.
 */
export async function revaliderFicheDepuisLeWorker(
  slug: string,
  extras: ReadonlyArray<string> = [],
): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!base || !secret) {
    journaliser("env_absente");
    return false;
  }
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), 10_000);
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/internal/revalidate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Revalidate-Secret": secret },
      body: JSON.stringify({
        paths: cheminsPublicsFiche(slug, [...(await cheminsHubDuMembre(slug)), ...extras]),
        tags: [ETIQUETTE_CARTE_COLLABORATEURS],
      }),
      signal: controle.signal,
    });
    if (!res.ok) journaliser(`http_${res.status}`);
    return res.ok;
  } catch (err) {
    journaliser(err instanceof Error && err.name === "AbortError" ? "delai" : "reseau");
    return false;
  } finally {
    clearTimeout(minuteur);
  }
}

function journaliser(raison: string): void {
  console.error(JSON.stringify({ event: "equipe_revalidation_distante_echec", raison }));
}
