/**
 * Gemini : ancrage « Recherche Google ». Les URL gardées sont les `groundingChunks` de la réponse.
 * Limite connue : l'API rend souvent un lien de redirection `vertexaisearch.cloud.google.com` dont le
 * titre est le domaine de la source ; on le ramène à `https://<domaine>/` (le domaine seul est fiable).
 */
import {
  estNombre,
  MAX_TOKENS_MOTEUR,
  postJson,
  SYSTEME_PANEL,
  type Fetcher,
  type MoteurExterne,
} from "./types";

export const MODELE_GEMINI_DEFAUT = "gemini-2.5-flash";
// Tarifs indicatifs en $ (à vérifier à l'allumage) : ancrage par requête facturée.
const ENTREE_PAR_M = 0.3;
const SORTIE_PAR_M = 2.5;
const PAR_ANCRAGE = 0.035;
// Borne haute : prompt + contexte injecté par l'outil d'ancrage (toolUsePromptTokenCount).
const ENTREE_MAX = 12_000;
const HOTE_REDIRECTION = "vertexaisearch.cloud.google.com";

interface SortieGemini {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: unknown }> };
    groundingMetadata?: {
      webSearchQueries?: unknown;
      groundingChunks?: Array<{ web?: { uri?: unknown; title?: unknown } }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: unknown;
    candidatesTokenCount?: unknown;
    // Facturés mais rendus à part : réflexion (tarif de sortie) et contexte injecté par l'ancrage (entrée).
    thoughtsTokenCount?: unknown;
    toolUsePromptTokenCount?: unknown;
  };
}

function urlDuChunk(web: { uri?: unknown; title?: unknown } | undefined): string | null {
  if (!web || typeof web.uri !== "string") return null;
  let hote: string;
  try {
    hote = new URL(web.uri).hostname;
  } catch {
    return null;
  }
  if (hote !== HOTE_REDIRECTION) return web.uri;
  const titre = typeof web.title === "string" ? web.title.trim().toLowerCase() : "";
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(titre) ? `https://${titre}/` : null;
}

export function moteurGemini(
  cle: string,
  fetcher: Fetcher = fetch,
  modele = MODELE_GEMINI_DEFAUT,
): MoteurExterne {
  return {
    id: "gemini",
    coutMaxUsd: () =>
      (ENTREE_MAX * ENTREE_PAR_M + MAX_TOKENS_MOTEUR * SORTIE_PAR_M) / 1e6 + PAR_ANCRAGE,
    async interroger(question) {
      const rep = (await postJson(
        fetcher,
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`,
        { "x-goog-api-key": cle },
        {
          systemInstruction: { parts: [{ text: SYSTEME_PANEL }] },
          contents: [{ role: "user", parts: [{ text: question }] }],
          tools: [{ google_search: {} }],
          // Réflexion coupée : inutile au panel, et facturée au tarif de sortie.
          generationConfig: {
            maxOutputTokens: MAX_TOKENS_MOTEUR,
            thinkingConfig: { thinkingBudget: 0 },
          },
        },
      )) as SortieGemini;
      const meta = rep.candidates?.[0]?.groundingMetadata;
      const urls: string[] = [];
      for (const c of meta?.groundingChunks ?? []) {
        const u = urlDuChunk(c.web);
        if (u) urls.push(u);
      }
      const texte = (rep.candidates?.[0]?.content?.parts ?? [])
        .map((x) => (typeof x.text === "string" ? x.text : ""))
        .join("")
        .trim();
      const nbRecherches =
        Array.isArray(meta?.webSearchQueries) && meta.webSearchQueries.length > 0 ? 1 : 0;
      const u = rep.usageMetadata;
      const p = u?.promptTokenCount;
      const c = u?.candidatesTokenCount;
      // Absents = 0 (jamais facturés alors) ; présents mais non numériques = usage illisible.
      const outil = u?.toolUsePromptTokenCount === undefined ? 0 : u.toolUsePromptTokenCount;
      const pensees = u?.thoughtsTokenCount === undefined ? 0 : u.thoughtsTokenCount;
      if (!estNombre(outil) || !estNombre(pensees))
        throw new Error(
          "Usage illisible dans la réponse : coût non établi, réservation maximale conservée",
        );
      const e = estNombre(p) ? p + outil : p;
      const s = estNombre(c) ? c + pensees : c;
      if (!estNombre(e) || !estNombre(s))
        throw new Error(
          "Usage absent de la réponse : coût non établi, réservation maximale conservée",
        );
      return {
        urls,
        nbRecherches,
        // L'ancrage est facturé par requête, une seule par appel quelles que soient les recherches.
        coutUsd: (e * ENTREE_PAR_M + s * SORTIE_PAR_M) / 1e6 + (nbRecherches > 0 ? PAR_ANCRAGE : 0),
        tokens: { input: e, output: s },
        ...(texte ? { texte } : {}),
      };
    },
  };
}
