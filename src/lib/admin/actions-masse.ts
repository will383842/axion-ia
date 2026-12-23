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

/** Casse, accents, séparateurs et camelCase ramenés à une forme unique avant la comparaison. */
function normaliserAction(nom: string): string {
  return nom
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}
const INTERDITES_NORMALISEES = new Set(ACTIONS_MASSE_INTERDITES.map(normaliserAction));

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
  if (INTERDITES_NORMALISEES.has(normaliserAction(o.action))) {
    throw new ActionMasseRefusee(`Action « ${o.action} » interdite en masse.`);
  }
  if (o.ids.length > MASSE_MAX_LIGNES * 5) {
    throw new ActionMasseRefusee(`Trop de lignes : ${MASSE_MAX_LIGNES} au plus.`);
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
    // Seul `null` autorise : tout le reste (texte vide, undefined, false) est un refus.
    if (motif !== null) {
      rapport.refuses.push({ id, motif: motif || "Refusé par la garde." });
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
