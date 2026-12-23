/**
 * Formules refusées par la direction pour les textes publics (décisions de vocabulaire du
 * 16/12/2026). Module PUR : une liste, un détecteur, une phrase de consigne.
 *
 * Dans le CORPS, le détecteur ne bloque rien : il sert d'avertissement au contrôle de doctrine,
 * pour qu'un fait réel cité tel quel (une source, une citation validée) ne soit jamais refusé.
 * Dans les endroits où le lecteur et les moteurs lisent d'abord (titre, metaTitle, méta-description,
 * intertitres), la même liste EMPÊCHE la publication automatique (cf. `fautesFormulesRefusees`
 * de `quality/doctrine-surface.ts`) : la fiche retourne en attente, motif écrit.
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
  { formule: "devis, relances, comptes rendus", raison: "trio répété partout" },
  { formule: "devis, relances et comptes rendus", raison: "trio répété partout" },
  { formule: "devis, relances et reporting", raison: "trio répété partout" },
  { formule: "relances et comptes rendus", raison: "trio répété partout" },
  {
    formule: "temps perdu en tâches administratives",
    raison: "angle abandonné (décision Will 17/12)",
  },
  { formule: "de 0 à 236 collaborateurs", raison: "formule refusée" },
  { formule: "interlocuteur unique", raison: "décision du 22/12 : ne pas parler de nous ainsi" },
  { formule: "heures perdues", raison: "décision du 22/12 : angle abandonné" },
  { formule: "l'IA vous sauve", raison: "jamais pour une entreprise en difficulté" },
];

/**
 * Parmi les formules refusées, celles qui touchent au FOND et restent BLOQUANTES même pour la publication
 * souple du blog : une promesse (« l'IA vous sauve ») et une formule chiffrée (« de 0 à 236
 * collaborateurs »). Les autres (ton, vocabulaire) passent en avertissement. Toute nouvelle formule de
 * promesse ou chiffrée doit être ajoutée ici.
 */
export const FORMULES_REFUSEES_BLOQUANTES: ReadonlySet<string> = new Set([
  "l'IA vous sauve",
  "de 0 à 236 collaborateurs",
]);

/** Vrai si le code de faute (`formule-refusee:<formule>`) désigne une formule de FOND (bloquante). */
export function formuleRefuseeEstBloquante(codeFaute: string): boolean {
  const prefixe = "formule-refusee:";
  return (
    codeFaute.startsWith(prefixe) &&
    FORMULES_REFUSEES_BLOQUANTES.has(codeFaute.slice(prefixe.length))
  );
}

/** Refusée seulement dans un titre (titre, metaTitle, intertitres) : en corps, « chez vous » reste libre. */
export const FORMULES_REFUSEES_TITRE: readonly FormuleRefusee[] = [
  { formule: "chez vous", raison: "refusée dans un titre" },
];

function echapper(t: string): string {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Formules refusées trouvées dans le texte (HTML toléré, accents et apostrophes normalisés). */
export function formulesRefuseesTrouvees(
  texte: string,
  liste: readonly FormuleRefusee[] = FORMULES_REFUSEES,
): ReadonlyArray<{ formule: FormuleRefusee; occurrences: number }> {
  const t = normaliserPourControle(texte).replace(/[’`]/g, "'");
  const out: Array<{ formule: FormuleRefusee; occurrences: number }> = [];
  for (const formule of liste) {
    const motif = normaliserPourControle(formule.formule).replace(/[’`]/g, "'");
    const re = new RegExp(`(?<![a-z0-9])${echapper(motif)}(?![a-z0-9])`, "g");
    const n = t.match(re)?.length ?? 0;
    if (n > 0) out.push({ formule, occurrences: n });
  }
  return out;
}

/** Consigne commune, courte : ce que le rédacteur n'écrit pas, et ce qui parle au lecteur. */
export const CONSIGNE_FORMULES_REFUSEES = `Formules à ne pas écrire : « mesurer, tester, trancher » ; « rien n'engage la suite » ; « former sur de vrais dossiers » ; « patron » (écrire « dirigeant ») ; « temps perdu en tâches administratives » ; l'énumération « devis, relances, comptes rendus » (et ses variantes « devis, relances et reporting », « relances et comptes rendus ») ; « de 0 à 236 collaborateurs » ; « interlocuteur unique » ; « heures perdues » ; « chez vous » dans un titre. Un fait réel cité tel quel reste permis.
Axion-IA.com est une entreprise avec des équipes, jamais un homme seul. Aucun concurrent nommé. Ce qui parle : l'argent de l'entreprise (marge, résultat, bilan, masse salariale, trésorerie, chiffre d'affaires) ; partir des comptes du dirigeant n'est qu'UN message parmi d'autres ; jamais « l'IA vous sauve ». Titres courts, à la troisième personne.`;
