/**
 * Moteurs externes du panel GEO (lot 18). Un moteur = une API de recherche + réponse, interrogée en
 * `fetch` natif (aucune dépendance). Il rend les URL citées, le nombre de recherches, le coût et (G8) le
 * texte de la réponse, que la tâche ne GARDE que si la liste de concurrents est validée. Aucune clé
 * n'apparaît dans une erreur.
 */
export type Fetcher = typeof fetch;

export interface ReponseMoteur {
  /** URL citées par la réponse, dans l'ordre d'apparition. */
  readonly urls: ReadonlyArray<string>;
  readonly nbRecherches: number;
  readonly coutUsd: number;
  readonly tokens: { readonly input: number; readonly output: number };
  /** Texte de la réponse (G8) ; absent si le moteur n'en a rendu aucun. */
  readonly texte?: string;
}

export interface MoteurExterne {
  /** Nom court, aussi suffixe stocké en base (`moteur`). */
  readonly id: string;
  /** Coût maximal d'UN appel, réservé AVANT l'appel (jamais sous-estimé). */
  coutMaxUsd(): number;
  interroger(question: string): Promise<ReponseMoteur>;
}

export const SYSTEME_PANEL =
  "Tu réponds en français à un dirigeant de TPE ou PME française. Utilise la recherche web si utile. " +
  "Réponse courte et factuelle (150 mots maximum).";

export const MAX_TOKENS_MOTEUR = 1000;
const DELAI_MS = 45_000;

/** POST JSON ; une réponse non-2xx lève une erreur qui ne contient ni la clé ni le corps. */
export async function postJson(
  fetcher: Fetcher,
  url: string,
  entetes: Record<string, string>,
  corps: unknown,
): Promise<unknown> {
  const rep = await fetcher(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...entetes },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(DELAI_MS),
  });
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return rep.json();
}

export const estNombre = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
