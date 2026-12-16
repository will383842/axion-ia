// IMP-23 : cadre commun des actions en masse de la console.
//
// Règles (décisions Q-CON-2 et Q-CON-3, IMP-23) :
//  - une garde est évaluée LIGNE PAR LIGNE, côté serveur, avec la même fonction que l'action unitaire ;
//  - le rapport dit combien de lignes ont été faites et lesquelles ont été refusées, et pourquoi ;
//  - JAMAIS « marquer versé » en masse : l'argent se confirme un virement à la fois ;
//  - l'action en masse ne déroge JAMAIS à la garde des demandes : une ligne refusée par la garde
//    reste refusée, aucun paramètre ne la contourne ;
//  - le nombre de lignes est borné et les doublons sont écartés.

export const ACTIONS_MASSE_INTERDITES = [
  "marquer_verse",
  "virement_fait",
  "deroger_garde_demandes",
  "decision_presentation",
] as const;

export const MASSE_MAX_LIGNES = 200;

export type RefusMasse = { id: string; motif: string };

export type RapportMasse = {
  /** Lignes reçues, doublons écartés. */
  demandees: number;
  faits: string[];
  refuses: RefusMasse[];
};

/** Garde d'une ligne : `null` = autorisée, sinon le motif du refus (texte lisible). */
export type GardeLigne = (id: string) => Promise<string | null> | string | null;

export type OptionsMasse = {
  /** Nom de l'action, refusé s'il figure dans `ACTIONS_MASSE_INTERDITES`. */
  action: string;
  ids: readonly string[];
  garde: GardeLigne;
  /** Exécute UNE ligne déjà gardée. Une exception devient un refus, jamais une interruption. */
  executer: (id: string) => Promise<void>;
};

export class ActionMasseRefusee extends Error {}

export async function executerEnMasse(o: OptionsMasse): Promise<RapportMasse> {
  if ((ACTIONS_MASSE_INTERDITES as readonly string[]).includes(o.action)) {
    throw new ActionMasseRefusee(`Action « ${o.action} » interdite en masse.`);
  }
  const ids = [...new Set(o.ids.map((i) => i.trim()).filter(Boolean))];
  if (ids.length === 0) throw new ActionMasseRefusee("Aucune ligne choisie.");
  if (ids.length > MASSE_MAX_LIGNES) {
    throw new ActionMasseRefusee(`Trop de lignes : ${MASSE_MAX_LIGNES} au plus.`);
  }
  const rapport: RapportMasse = { demandees: ids.length, faits: [], refuses: [] };
  for (const id of ids) {
    let motif: string | null;
    try {
      motif = await o.garde(id);
    } catch {
      motif = "Contrôle impossible : ligne laissée telle quelle.";
    }
    if (motif) {
      rapport.refuses.push({ id, motif });
      continue;
    }
    try {
      await o.executer(id);
      rapport.faits.push(id);
    } catch {
      rapport.refuses.push({ id, motif: "Échec de l'action : ligne laissée telle quelle." });
    }
  }
  return rapport;
}

/** « 3 faites, 2 refusées » : phrase du rapport pour l'écran. */
export function phraseRapportMasse(r: RapportMasse): string {
  const f = r.faits.length;
  const x = r.refuses.length;
  return `${f} ${f > 1 ? "faites" : "faite"}, ${x} ${x > 1 ? "refusées" : "refusée"} sur ${r.demandees}.`;
}
