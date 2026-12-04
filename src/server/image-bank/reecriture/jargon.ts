// G9-11, plan §5 : détecteur du jargon refusé dans les fiches de la galerie.
//
// Deux régimes : champs courts (titre, alt, méta, légende, résumé) = zéro jargon ;
// description et FAQ = chaque terme une seule fois, et traduit aussitôt.

interface TermeJargon {
  terme: string;
  motif: string;
  /** Les sigles se lisent en majuscules : « le roi » n'est pas « le ROI ». */
  respecterCasse?: boolean;
}

const TERMES: ReadonlyArray<TermeJargon> = [
  { terme: "automatisation", motif: "automatisations?" },
  { terme: "automatiser", motif: "automatis(?:er|ez|é|ée|és|ées|e|es|ent|ons|ant)" },
  { terme: "intégration", motif: "int[ée]grations?" },
  { terme: "intégrer", motif: "int[ée]gr(?:er|ez|é|ée|és|ées|e|es|ent|ons|ant)" },
  { terme: "workflow", motif: "workflows?" },
  { terme: "agent IA", motif: "agents?\\s+(?:d['’]\\s*)?IA" },
  { terme: "LLM", motif: "LLMs?", respecterCasse: true },
  { terme: "modèle de langage", motif: "mod[èe]les?\\s+de\\s+langage" },
  { terme: "prompt", motif: "prompts?|prompting" },
  { terme: "API", motif: "APIs?", respecterCasse: true },
  { terme: "CRM", motif: "CRM", respecterCasse: true },
  { terme: "ERP", motif: "ERP", respecterCasse: true },
  { terme: "SaaS", motif: "saas" },
  { terme: "ROI", motif: "ROI", respecterCasse: true },
  { terme: "KPI", motif: "KPIs?", respecterCasse: true },
  { terme: "quick win", motif: "quick[\\s-]?wins?" },
  { terme: "processus métier", motif: "processus\\s+m[ée]tiers?" },
  { terme: "implémentation", motif: "impl[ée]ment(?:ations?|er|ez|é|ée|és|ées|e|es|ent|ons|ant)" },
  {
    terme: "déploiement",
    motif: "d[ée]ploiements?|d[ée]ploy(?:er|ez|é|ée|és|ées|ons|ant)|d[ée]ploie\\w*",
  },
  { terme: "scalabilité", motif: "scalabilit[ée]|scalables?" },
  { terme: "data", motif: "data" },
  { terme: "pipeline", motif: "pipelines?" },
  { terme: "onboarding", motif: "onboarding" },
  { terme: "cas d'usage", motif: "cas\\s+d['’]\\s*usages?" },
  {
    terme: "transformation digitale ou numérique",
    motif: "transformations?\\s+(?:digitale|num[ée]rique)s?",
  },
  { terme: "maturité IA", motif: "maturit[ée]\\s+IA" },
  { terme: "IA générative", motif: "IA\\s+g[ée]n[ée]ratives?" },
  { terme: "machine learning", motif: "machine[\\s-]learning" },
  { terme: "chatbot", motif: "chat[\\s-]?bots?" },
  { terme: "benchmark", motif: "benchmark(?:s|ing)?" },
  { terme: "no-code", motif: "no[\\s-]code" },
  { terme: "chamboulement", motif: "chamboulements?" },
];

export const JARGON_TERMES: ReadonlyArray<string> = TERMES.map((t) => t.terme);

const MOTIFS = TERMES.map((t) => ({
  terme: t.terme,
  regex: new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${t.motif})(?![\\p{L}\\p{N}])`,
    t.respecterCasse ? "gu" : "giu",
  ),
}));

/** Une traduction suit aussitôt : parenthèse ou « c'est-à-dire ». */
const TRADUIT = /^\s*(?:\(|,?\s*c['’]est[\s-]à[\s-]dire)/i;

export interface OccurrenceJargon {
  terme: string;
  extrait: string;
  traduit: boolean;
}

export function trouverJargon(texte: string): OccurrenceJargon[] {
  const normalise = texte.normalize("NFC");
  return MOTIFS.flatMap(({ terme, regex }) =>
    [...normalise.matchAll(regex)].map((m) => ({
      terme,
      extrait: m[0],
      traduit: TRADUIT.test(normalise.slice((m.index ?? 0) + m[0].length)),
    })),
  );
}

/**
 * Régime « description et FAQ » : sur l'ensemble des textes reçus, un terme est
 * toléré une seule fois, et seulement s'il est traduit aussitôt.
 */
export function jargonNonTolere(textes: ReadonlyArray<string>): OccurrenceJargon[] {
  const vus = new Set<string>();
  return textes.flatMap(trouverJargon).filter((o) => {
    const deja = vus.has(o.terme);
    vus.add(o.terme);
    return deja || !o.traduit;
  });
}
