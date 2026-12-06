/**
 * Appel du modèle de langue pour l'amélioration des textes d'une page de collaborateur.
 * Une erreur rend un code court (`http_<statut>`, `delai`, `cles_epuisees`, `inconnue`), jamais le corps
 * de la réponse ni `e.message`. Sans `temperature` : Sonnet 5.5 et Opus 5.5 la refusent.
 */
import { ProviderError } from "../providers/IProvider";
import { appelerAnthropicAvecCles } from "../providers/anthropic-rotation-partagee";

const URL_API = "https://api.anthropic.com/v1/messages";
const VERSION_API = "2023-06-01";
const DELAI_MS = 60_000;

/** Erreur d'appel : un code court, aucun contenu. */
export class ErreurModele extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "ErreurModele";
  }
}

export interface AppelModele {
  modele: string;
  systeme: string;
  message: string;
  /** 4000 pour la rédaction, 1500 pour le contrôle. */
  maxTokens: number;
}

export interface ReponseModele {
  texte: string;
  jetonsEntree: number;
  jetonsSortie: number;
}

export async function appelerModele(a: AppelModele): Promise<ReponseModele> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_MS);
  try {
    const r = await appelerAnthropicAvecCles(async (cle) => {
      const rep = await fetch(URL_API, {
        method: "POST",
        headers: {
          "x-api-key": cle,
          "anthropic-version": VERSION_API,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: a.modele,
          max_tokens: a.maxTokens,
          system: a.systeme,
          messages: [{ role: "user", content: a.message }],
        }),
        signal: controleur.signal,
      });
      if (!rep.ok) throw new ErreurModele(`http_${rep.status}`);
      return rep;
    });
    const json = (await r.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    return {
      texte: (json.content ?? [])
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join(""),
      jetonsEntree: json.usage?.input_tokens ?? 0,
      jetonsSortie: json.usage?.output_tokens ?? 0,
    };
  } catch (e) {
    if (e instanceof ErreurModele) throw e;
    if (e instanceof Error && e.name === "AbortError") throw new ErreurModele("delai");
    if (e instanceof ProviderError) throw new ErreurModele("cles_epuisees");
    throw new ErreurModele("inconnue");
  } finally {
    clearTimeout(minuteur);
  }
}
