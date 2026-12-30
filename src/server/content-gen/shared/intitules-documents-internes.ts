/**
 * Intitulés des documents internes d'Axion-IA, DÉRIVÉS des valeurs `source` des fichiers kb
 * (les mêmes six inventaires que `chatbot/ingestion/seed-sources.ts`). Une nouvelle fiche kb
 * citant « Axion-IA.com — <intitulé> » est donc couverte sans toucher au motif.
 *
 * Serveur uniquement.
 */
import { KB_AUDITS, type KbFact } from "@/server/content-gen/kb/audits";
import { KB_INTERVENTIONS_FORMATIONS } from "@/server/content-gen/kb/interventions-formations";
import { KB_UN_A_UN } from "@/server/content-gen/kb/un-a-un";
import { KB_IMPLEMENTATIONS } from "@/server/content-gen/kb/implementations";
import { KB_SITES_WEB_AUGMENTES } from "@/server/content-gen/kb/sites-web-augmentes";
import { KB_VILLES_ALL } from "@/server/content-gen/kb/villes-facts";

/** Une source kb qui commence par « Axion-IA » (trait d'union U+002D, U+2010 ou U+2011). */
export const DEBUT_SOURCE_AXION_RE = /^\s*Axion[-\u2010\u2011]IA\b/i;

const SOURCE_AXION_RE = /^\s*Axion[-\u2010\u2011]IA(?:\.com)?\s*[—–\u2010\u2011,:;-]\s*(.+?)\s*$/i;

/**
 * Intitulés retirés des fiches kb (étiquettes reprises le 29/12/2026). Des textes déjà publiés
 * peuvent encore les citer : ils restent masqués. Ne rien retirer de cette liste.
 */
const INTITULES_HISTORIQUES: ReadonlyArray<string> = [
  "Bilan performances techniques projets web 2026",
  "Bilan programme Un-à-un 2026",
  "Bilan projets implémentations 2026",
  "Bilan qualité formations 2026",
  "Composition équipe audit",
  "Déclencheurs audit observés 2026",
  "Mesure d'impact pré/post programme Un-à-un 2026",
  "Reporting activité 2026",
  "Retours participants formations 2026",
  "Retours programme Un-à-un 2026",
  "Référentiel projets implémentations 2026",
  "Étude adoption outils IA post-déploiement 2026",
  "Étude comparée formats accompagnement IA 2026",
  "Étude d'impact programme Un-à-un 2026",
  "Étude de cas chatbot + CRM lead qualification 2026",
  "Étude de cas implémentation immobilier 2026",
];

/** Intitulés (sans le préfixe « Axion-IA.com — »), uniques, du plus long au plus court. */
export function intitulesDocumentsInternes(
  faits: ReadonlyArray<KbFact> = [
    ...KB_AUDITS,
    ...KB_INTERVENTIONS_FORMATIONS,
    ...KB_UN_A_UN,
    ...KB_IMPLEMENTATIONS,
    ...KB_SITES_WEB_AUGMENTES,
    ...KB_VILLES_ALL,
  ],
): string[] {
  const out = new Set<string>();
  for (const f of faits) {
    const m = SOURCE_AXION_RE.exec(f.source ?? "");
    const titre = m?.[1];
    if (titre && titre.length >= 4 && !/[<>]/.test(titre)) out.add(titre);
  }
  for (const titre of INTITULES_HISTORIQUES) out.add(titre);
  return [...out].sort((a, b) => b.length - a.length);
}
