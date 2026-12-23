/** Perplexity : API Sonar. Les URL gardées sont la liste `citations` (jamais `search_results`). */
import {
  estNombre,
  MAX_TOKENS_MOTEUR,
  postJson,
  SYSTEME_PANEL,
  type Fetcher,
  type MoteurExterne,
} from "./types";

export const MODELE_PERPLEXITY_DEFAUT = "sonar";
// Tarifs indicatifs en $ (à vérifier à l'allumage).
const PAR_M = 1;
const PAR_REQUETE = 0.014;
const ENTREE_MAX = 4_000;

interface SortiePerplexity {
  choices?: Array<{ message?: { content?: unknown } }>;
  citations?: unknown;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
}

export function moteurPerplexity(
  cle: string,
  fetcher: Fetcher = fetch,
  modele = MODELE_PERPLEXITY_DEFAUT,
): MoteurExterne {
  return {
    id: "perplexity",
    coutMaxUsd: () => ((ENTREE_MAX + MAX_TOKENS_MOTEUR) * PAR_M) / 1e6 + PAR_REQUETE,
    async interroger(question) {
      const rep = (await postJson(
        fetcher,
        "https://api.perplexity.ai/chat/completions",
        { authorization: `Bearer ${cle}` },
        {
          model: modele,
          max_tokens: MAX_TOKENS_MOTEUR,
          messages: [
            { role: "system", content: SYSTEME_PANEL },
            { role: "user", content: question },
          ],
          web_search_options: { user_location: { country: "FR" } },
        },
      )) as SortiePerplexity;
      const urls = Array.isArray(rep.citations)
        ? rep.citations.filter((u): u is string => typeof u === "string")
        : [];
      const contenu = rep.choices?.[0]?.message?.content;
      const e = rep.usage?.prompt_tokens;
      const s = rep.usage?.completion_tokens;
      if (!estNombre(e) || !estNombre(s))
        throw new Error(
          "Usage absent de la réponse : coût non établi, réservation maximale conservée",
        );
      return {
        urls,
        nbRecherches: 1,
        coutUsd: ((e + s) * PAR_M) / 1e6 + PAR_REQUETE,
        tokens: { input: e, output: s },
        ...(typeof contenu === "string" && contenu.trim() ? { texte: contenu } : {}),
      };
    },
  };
}
