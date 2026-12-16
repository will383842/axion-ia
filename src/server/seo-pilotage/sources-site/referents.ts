/**
 * Classement des origines de visite (lot 31). Les référents IA viennent de la liste UNIQUE
 * `REFERENTS_IA` (rien n'est redéfini ici) ; les noms que Plausible donne à ses sources
 * reconnues (« ChatGPT », « Perplexity »…) sont ajoutés pour les visites sans référent lisible.
 * `utm_source=chatgpt.com` arrive dans `visit:source` : même classement que le référent.
 */
import { classerReferentIA } from "../adaptateur/axion-lib-analytics-referents-ia-pur";

import type { OrigineVisite } from "./types";

const NOMS_IA: Readonly<Record<string, string>> = {
  chatgpt: "chatgpt",
  perplexity: "perplexity",
  claude: "claude",
  gemini: "gemini",
  "google gemini": "gemini",
  copilot: "copilot",
  "microsoft copilot": "copilot",
};

const MOTEURS: Readonly<Record<string, "google" | "bing">> = {
  google: "google",
  bing: "bing",
  "microsoft bing": "bing",
};

/** `{ origine, ia? }` d'une ligne `[source, référent]`, ou `null` si ni moteur ni IA. L'IA prime sur « Google ». */
export function classerOrigine(
  source: string,
  referent: string,
): { origine: OrigineVisite; ia?: string } | null {
  const ia =
    classerReferentIA(referent) ??
    classerReferentIA(source) ??
    (NOMS_IA[source.trim().toLowerCase()] ? { id: NOMS_IA[source.trim().toLowerCase()]! } : null);
  if (ia) return { origine: "ia", ia: ia.id };
  const m = MOTEURS[source.trim().toLowerCase()];
  return m ? { origine: m } : null;
}

/** Chemin seul d'une page : sans domaine, requête ni fragment ; borné ; `null` si illisible. */
export function cheminSeul(brut: string): string | null {
  const s = brut.trim();
  if (s.length === 0) return null;
  let chemin = s;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      chemin = new URL(s).pathname;
    } catch {
      return null;
    }
  }
  chemin = chemin.split(/[?#]/)[0] ?? "";
  if (!chemin.startsWith("/")) return null;
  return chemin.slice(0, 300);
}
