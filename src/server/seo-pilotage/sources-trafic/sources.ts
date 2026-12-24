/**
 * R18 — classement des sources de trafic « autres moteurs » et « IA ». Module PUR : des noms de
 * sources et des nombres, jamais une URL complète, une requête ni une donnée personnelle.
 * Les référents IA viennent de la liste UNIQUE `REFERENTS_IA` ; les moteurs reprennent les
 * domaines de `src/lib/tracking-referer.ts` (bing, ddg, qwant, ecosia) plus yahoo.
 */
import { classerReferentIA } from "../adaptateur/axion-lib-analytics-referents-ia-pur";

export type MoteurSuivi = "bing" | "ddg" | "qwant" | "ecosia" | "yahoo" | "apple";
export const MOTEURS_SUIVIS: readonly MoteurSuivi[] = [
  "bing",
  "ddg",
  "qwant",
  "ecosia",
  "yahoo",
  "apple",
];

/** Une source suivie : un moteur (`bing`…) ou une IA (`ia:chatgpt`…). */
export type SourceTrafic = MoteurSuivi | `ia:${string}`;

const DOMAINES: ReadonlyArray<{ id: MoteurSuivi; domaines: readonly string[] }> = [
  { id: "bing", domaines: ["bing.com"] },
  { id: "ddg", domaines: ["duckduckgo.com"] },
  { id: "qwant", domaines: ["qwant.com"] },
  { id: "ecosia", domaines: ["ecosia.org"] },
  { id: "yahoo", domaines: ["yahoo.com", "yahoo.fr"] },
  // Safari et Spotlight ne transmettent pas toujours de référent : ces visites restent « direct ».
  { id: "apple", domaines: ["apple.com"] },
];
const NOMS: Readonly<Record<string, MoteurSuivi>> = {
  bing: "bing",
  "microsoft bing": "bing",
  duckduckgo: "ddg",
  qwant: "qwant",
  ecosia: "ecosia",
  yahoo: "yahoo",
  "yahoo!": "yahoo",
};
const NOMS_IA: Readonly<Record<string, string>> = {
  chatgpt: "chatgpt",
  perplexity: "perplexity",
  claude: "claude",
  gemini: "gemini",
  "google gemini": "gemini",
  copilot: "copilot",
  "microsoft copilot": "copilot",
};

function hoteDe(brut: string): string {
  return brut
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .split(/[/?#]/)[0]!
    .replace(/:\d+$/, "");
}

/** Source suivie d'une ligne `(source, référent)` de Plausible, ou `null`. L'IA prime sur le moteur (bing.com/chat). */
export function classerSource(source: string, referent: string): SourceTrafic | null {
  const ia = classerReferentIA(referent) ?? classerReferentIA(source);
  if (ia) return `ia:${ia.id}`;
  const nomIA = NOMS_IA[source.trim().toLowerCase()];
  if (nomIA) return `ia:${nomIA}`;
  const nom = NOMS[source.trim().toLowerCase()];
  if (nom) return nom;
  for (const h of [hoteDe(referent), hoteDe(source)]) {
    if (!h) continue;
    for (const m of DOMAINES) {
      if (m.domaines.some((d) => h === d || h.endsWith(`.${d}`))) return m.id;
    }
  }
  return null;
}

export const estIA = (s: SourceTrafic): boolean => s.startsWith("ia:");
