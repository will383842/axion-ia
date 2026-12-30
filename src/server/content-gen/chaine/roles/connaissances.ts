/**
 * Base de connaissances interne (offre, métiers, méthodes) passée au stratège et au rédacteur.
 * Module pur : la lecture de la base est un port (`branchement/connaissances-io.ts`). Ces passages ne
 * sont NI des preuves NI des sources externes : ils n'entrent jamais dans le dossier, et les contrôles
 * de chiffres ne les lisent pas. Sans connaissances, les prompts sont inchangés, octet pour octet.
 */

import { encadrerDonnees } from "./commun";

export interface PassageInterne {
  readonly type: string;
  readonly titre: string;
  readonly extrait: string;
}

export interface ConnaissancesInternes {
  readonly passages: ReadonlyArray<PassageInterne>;
  /** Mode de recherche réellement utilisé (journal). */
  readonly mode: string;
  /** Base en erreur : l'article continue sans elle. */
  readonly erreur?: string;
  /** Fiche de la Journée IA (consigne), `""` quand le sujet ne la touche pas. */
  readonly ficheJourneeIA: string;
}

export type PortConnaissances = (demande: {
  readonly sujet: string;
  readonly secteur: string | null;
}) => Promise<ConnaissancesInternes>;

export const STATUT_CONNAISSANCES =
  "Connaissances internes sur l'offre, les métiers et les méthodes (bloc connaissances-internes) : sers-t'en pour comprendre et expliquer. Ce ne sont NI des preuves NI des sources : ne les cite pas comme telles et n'en reprends aucun chiffre, client, prix ou résultat.";

export function blocsConnaissances(c: ConnaissancesInternes | undefined): string[] {
  if (c === undefined || c.passages.length === 0) return [];
  const texte = c.passages.map((p) => `[${p.type}] ${p.titre}\n${p.extrait}`).join("\n\n");
  return [STATUT_CONNAISSANCES, encadrerDonnees("connaissances-internes", texte)];
}

export function systemeAvecFiche(system: string, c: ConnaissancesInternes | undefined): string {
  return c?.ficheJourneeIA ? `${system}${c.ficheJourneeIA}` : system;
}

export function ligneJournalConnaissances(c: ConnaissancesInternes): string {
  const fiche = c.ficheJourneeIA ? " ; fiche Journée IA jointe" : "";
  if (c.erreur !== undefined) {
    return `connaissances internes : base en erreur (${c.erreur.slice(0, 200)}), article écrit sans elle${fiche}`;
  }
  if (c.passages.length === 0) {
    return `connaissances internes : 0 passage (mode ${c.mode}), article écrit sans la base${fiche}`;
  }
  return `connaissances internes : ${c.passages.length} passage(s), mode ${c.mode}${fiche}`;
}
