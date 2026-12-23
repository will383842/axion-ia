/**
 * Appel du modèle de langue pour l'amélioration des textes d'une page de collaborateur.
 * Une erreur rend un code court (`http_<statut>`, `delai`, `cles_epuisees`, `refus`, `tronque`, `inconnue`), jamais le corps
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
  /** Effort de réflexion (`output_config.effort`). Absent : le défaut du modèle, corps inchangé. */
  effort?: "low" | "medium" | "high";
  /** Schéma JSON fermé de la réponse (`output_config.format`). Absent : texte libre. */
  schema?: Record<string, unknown>;
  /** Image jointe, placée AVANT le texte. */
  image?: { mediaType: "image/webp"; base64: string };
  /** Délai de l'appel en ms (hors corps de la requête). Absent : 60 000, comportement inchangé. */
  delaiMs?: number;
}

export interface ReponseModele {
  texte: string;
  jetonsEntree: number;
  jetonsSortie: number;
}

/** Corps de la requête. Sans les trois paramètres facultatifs, il est identique à celui de RED-1b. */
function construireCorps(a: AppelModele): string {
  const message = a.image
    ? [
        {
          type: "image",
          source: { type: "base64", media_type: a.image.mediaType, data: a.image.base64 },
        },
        { type: "text", text: a.message },
      ]
    : a.message;
  const corps: Record<string, unknown> = {
    model: a.modele,
    max_tokens: a.maxTokens,
    system: a.systeme,
    messages: [{ role: "user", content: message }],
  };
  if (a.effort !== undefined || a.schema !== undefined) {
    corps.output_config = {
      ...(a.effort !== undefined ? { effort: a.effort } : {}),
      ...(a.schema !== undefined ? { format: { type: "json_schema", schema: a.schema } } : {}),
    };
  }
  return JSON.stringify(corps);
}

export async function appelerModele(a: AppelModele): Promise<ReponseModele> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), a.delaiMs ?? DELAI_MS);
  try {
    const r = await appelerAnthropicAvecCles(async (cle) => {
      const rep = await fetch(URL_API, {
        method: "POST",
        headers: {
          "x-api-key": cle,
          "anthropic-version": VERSION_API,
          "Content-Type": "application/json",
        },
        body: construireCorps(a),
        signal: controleur.signal,
      });
      if (!rep.ok) throw new ErreurModele(`http_${rep.status}`);
      return rep;
    });
    const json = (await r.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
      stop_reason?: string;
      stop_details?: { category?: unknown };
    };
    if (json.stop_reason === "refusal") {
      // Seule la catégorie est journalisée : jamais l'explication, qui peut citer la page.
      const categorie =
        typeof json.stop_details?.category === "string" ? json.stop_details.category : "inconnue";
      console.warn("[pages-collaborateurs] refus du modèle", { categorie });
      throw new ErreurModele("refus");
    }
    if (json.stop_reason === "max_tokens") throw new ErreurModele("tronque");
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
