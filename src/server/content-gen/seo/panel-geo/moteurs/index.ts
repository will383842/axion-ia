/**
 * Moteurs externes du panel GEO. ÉTEINTS par défaut : un moteur n'existe que si sa clé dédiée est
 * présente et non vide (`PANEL_GEO_OPENAI_API_KEY`, `PANEL_GEO_PERPLEXITY_API_KEY`,
 * `PANEL_GEO_GEMINI_API_KEY`). Sans clé : « indisponible », aucun appel, aucune réservation.
 */
import { moteurGemini } from "./gemini";
import { moteurOpenai } from "./openai";
import { moteurPerplexity } from "./perplexity";
import type { Fetcher, MoteurExterne } from "./types";

export type { MoteurExterne, ReponseMoteur, Fetcher } from "./types";

const FABRIQUES: ReadonlyArray<{
  readonly id: string;
  readonly variable: string;
  readonly creer: (cle: string, f: Fetcher) => MoteurExterne;
}> = [
  { id: "openai", variable: "PANEL_GEO_OPENAI_API_KEY", creer: (c, f) => moteurOpenai(c, f) },
  {
    id: "perplexity",
    variable: "PANEL_GEO_PERPLEXITY_API_KEY",
    creer: (c, f) => moteurPerplexity(c, f),
  },
  { id: "gemini", variable: "PANEL_GEO_GEMINI_API_KEY", creer: (c, f) => moteurGemini(c, f) },
];

export function moteursExternes(
  env: Readonly<Record<string, string | undefined>>,
  fetcher: Fetcher = fetch,
): { actifs: MoteurExterne[]; indisponibles: string[] } {
  const actifs: MoteurExterne[] = [];
  const indisponibles: string[] = [];
  for (const f of FABRIQUES) {
    const cle = env[f.variable]?.trim();
    if (cle) actifs.push(f.creer(cle, fetcher));
    else indisponibles.push(f.id);
  }
  return { actifs, indisponibles };
}
