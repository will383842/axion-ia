/**
 * Formules refusées par la direction pour les textes publics (décisions de vocabulaire du
 * 16/12/2026). Module PUR : une liste, un détecteur, une phrase de consigne.
 *
 * Le détecteur ne BLOQUE rien : il sert de signal (avertissement) au contrôle de doctrine, pour
 * qu'un fait réel cité tel quel (une source, une citation validée) ne soit jamais refusé.
 */

import { normaliserPourControle } from "@/lib/contenu/interdits-publication";

export interface FormuleRefusee {
  /** Forme écrite, telle qu'elle apparaîtrait dans un texte. */
  readonly formule: string;
  /** Pourquoi elle est refusée. */
  readonly raison: string;
}

export const FORMULES_REFUSEES: readonly FormuleRefusee[] = [
  { formule: "mesurer, tester, trancher", raison: "fait peur au lecteur" },
  { formule: "rien n'engage la suite", raison: "fait peur au lecteur" },
  { formule: "former sur de vrais dossiers", raison: "formule refusée" },
  { formule: "patron", raison: "fait penser à la seule TPE ; dire « dirigeant »" },
  { formule: "heures perdues", raison: "ne parle à personne" },
  { formule: "temps perdu", raison: "ne parle à personne" },
  { formule: "rendre du temps", raison: "ne parle à personne" },
  { formule: "devis, relances, comptes rendus", raison: "trio répété partout" },
  { formule: "de 0 à 236 collaborateurs", raison: "formule refusée" },
  { formule: "l'IA vous sauve", raison: "jamais pour une entreprise en difficulté" },
];

function echapper(t: string): string {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Formules refusées trouvées dans le texte (HTML toléré, accents et apostrophes normalisés). */
export function formulesRefuseesTrouvees(
  texte: string,
): ReadonlyArray<{ formule: FormuleRefusee; occurrences: number }> {
  const t = normaliserPourControle(texte).replace(/[’`]/g, "'");
  const out: Array<{ formule: FormuleRefusee; occurrences: number }> = [];
  for (const formule of FORMULES_REFUSEES) {
    const motif = normaliserPourControle(formule.formule).replace(/[’`]/g, "'");
    const re = new RegExp(`(?<![a-z0-9])${echapper(motif)}(?![a-z0-9])`, "g");
    const n = t.match(re)?.length ?? 0;
    if (n > 0) out.push({ formule, occurrences: n });
  }
  return out;
}

/** Consigne commune, courte : ce que le rédacteur n'écrit pas, et ce qui parle au lecteur. */
export const CONSIGNE_FORMULES_REFUSEES = `Formules à ne pas écrire : « mesurer, tester, trancher » ; « rien n'engage la suite » ; « former sur de vrais dossiers » ; « patron » (écrire « dirigeant ») ; « heures perdues », « temps perdu », « rendre du temps » ; l'énumération « devis, relances, comptes rendus » ; « de 0 à 236 collaborateurs » ; « chez vous » dans un titre. Un fait réel cité tel quel reste permis.
Axion-IA.com est une entreprise avec des équipes, jamais un homme seul. Aucun concurrent nommé. Ce qui parle : l'argent de l'entreprise (marge, résultat, bilan, masse salariale, trésorerie, chiffre d'affaires) ; partir des comptes du dirigeant n'est qu'UN message parmi d'autres ; jamais « l'IA vous sauve ». Titres courts, à la troisième personne.`;
