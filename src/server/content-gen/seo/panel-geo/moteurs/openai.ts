/** OpenAI : API Responses + outil `web_search`. Les URL gardées sont les `url_citation` du message. */
import {
  estNombre,
  MAX_TOKENS_MOTEUR,
  postJson,
  SYSTEME_PANEL,
  type Fetcher,
  type MoteurExterne,
} from "./types";

export const MODELE_OPENAI_DEFAUT = "gpt-4.1-mini";
const MAX_RECHERCHES = 2;
// Tarifs indicatifs en $ (à vérifier à l'allumage) : jetons par million, recherche à l'appel.
const ENTREE_PAR_M = 0.4;
const SORTIE_PAR_M = 1.6;
const PAR_RECHERCHE = 0.03;
const ENTREE_MAX = 30_000; // contexte de recherche ajouté par appel d'outil, borne haute

interface SortieOpenai {
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: unknown;
      annotations?: Array<{ type?: string; url?: unknown }>;
    }>;
  }>;
  usage?: { input_tokens?: unknown; output_tokens?: unknown };
}

export function moteurOpenai(
  cle: string,
  fetcher: Fetcher = fetch,
  modele = MODELE_OPENAI_DEFAUT,
): MoteurExterne {
  return {
    id: "openai",
    coutMaxUsd: () =>
      (ENTREE_MAX * ENTREE_PAR_M + MAX_TOKENS_MOTEUR * SORTIE_PAR_M) / 1e6 +
      MAX_RECHERCHES * PAR_RECHERCHE,
    async interroger(question) {
      const rep = (await postJson(
        fetcher,
        "https://api.openai.com/v1/responses",
        { authorization: `Bearer ${cle}` },
        {
          model: modele,
          instructions: SYSTEME_PANEL,
          input: question,
          max_output_tokens: MAX_TOKENS_MOTEUR,
          max_tool_calls: MAX_RECHERCHES,
          tools: [
            {
              type: "web_search",
              user_location: { type: "approximate", country: "FR", timezone: "Europe/Paris" },
            },
          ],
          store: false,
        },
      )) as SortieOpenai;
      const sortie = Array.isArray(rep.output) ? rep.output : [];
      const urls: string[] = [];
      const morceaux: string[] = [];
      for (const it of sortie) {
        if (it.type !== "message") continue;
        for (const c of it.content ?? []) {
          if (c.type === "output_text" && typeof c.text === "string") morceaux.push(c.text);
          for (const a of c.annotations ?? [])
            if (a.type === "url_citation" && typeof a.url === "string") urls.push(a.url);
        }
      }
      const nbRecherches = sortie.filter((i) => i.type === "web_search_call").length;
      const e = rep.usage?.input_tokens;
      const s = rep.usage?.output_tokens;
      if (!estNombre(e) || !estNombre(s))
        throw new Error(
          "Usage absent de la réponse : coût non établi, réservation maximale conservée",
        );
      return {
        urls,
        nbRecherches,
        coutUsd: (e * ENTREE_PAR_M + s * SORTIE_PAR_M) / 1e6 + nbRecherches * PAR_RECHERCHE,
        tokens: { input: e, output: s },
        ...(morceaux.length > 0 ? { texte: morceaux.join("\n") } : {}),
      };
    },
  };
}
