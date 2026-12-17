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

/** Plafond de chemins par appel : sous le plafond de 30 purges de l'edge par appel de la route. */
export const TAILLE_LOT_DISTANT = 25;

/**
 * Invalidation de chemins quelconques depuis le worker ou une commande (hors contexte Next), par lots, avec
 * l'étiquette de la carte à chaque lot. Ne lève jamais ; rend `true` si tous les lots ont répondu 2xx.
 * Recette 3823 D6 : éteindre `equipe.page_provisoire` ou `equipe.provisoire_sur_carte` doit retirer la personne de
 * la carte et de sa page sans attendre l'ISR d'une heure.
 */
export async function revaliderCheminsDepuisLeWorker(
  chemins: ReadonlyArray<string>,
): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!base || !secret) {
    journaliser("env_absente");
    return false;
  }
  const uniques = [...new Set(chemins)];
  const lots: string[][] = [];
  for (let i = 0; i < Math.max(uniques.length, 1); i += TAILLE_LOT_DISTANT) {
    lots.push(uniques.slice(i, i + TAILLE_LOT_DISTANT));
  }
  let toutBon = true;
  for (const lot of lots) {
    const controle = new AbortController();
    const minuteur = setTimeout(() => controle.abort(), 10_000);
    try {
      const res = await fetch(`${base.replace(/\/$/, "")}/api/internal/revalidate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Revalidate-Secret": secret },
        body: JSON.stringify({ paths: lot, tags: [ETIQUETTE_CARTE_COLLABORATEURS] }),
        signal: controle.signal,
      });
      if (!res.ok) {
        journaliser(`http_${res.status}`);
        toutBon = false;
      }
    } catch (err) {
      journaliser(err instanceof Error && err.name === "AbortError" ? "delai" : "reseau");
      toutBon = false;
    } finally {
      clearTimeout(minuteur);
    }
  }
  return toutBon;
}
