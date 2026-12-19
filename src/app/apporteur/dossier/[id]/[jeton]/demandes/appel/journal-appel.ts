// Lecture du journal `TeamMemberDemandeAppel` pour la carte « appel réel » : PUR (aucun accès base, aucune horloge).
// La requête est faite par `lecture.ts` (une seule pour toutes les demandes) ; ici on ne garde que les lignes qui comptent.
//
// Une ligne ne compte pas si elle a été REMPLACÉE (son id est le `remplaceId` d'une autre ligne) ou si le contrôle l'a
// écartée. La liste fermée des valeurs de `controle` n'est écrite nulle part dans le code (aucun écrivain n'existe) :
// on écarte donc les valeurs qui disent « refusé » ; à resserrer en liste fermée quand l'écrivain arrive.
import type { NatureJournal } from "./contrat-appel";

export interface LigneJournal {
  id: string;
  demandeId: string;
  nature: string;
  faitAt: Date;
  remplaceId: string | null;
  controle: string | null;
}

export interface JournalDemande {
  /** Heure du PREMIER essai retenu, ou `null`. */
  premierEssaiAt: Date | null;
  /** Heure du premier contact retenu, ou `null`. */
  contactAt: Date | null;
}

const ECARTE = /rejet|ecart|écart|refus|non[_ -]?retenu|invalid|annul/i;

const valide = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime());

export function retenue(l: LigneJournal, remplacees: ReadonlySet<string>): boolean {
  if (remplacees.has(l.id)) return false;
  if (typeof l.controle === "string" && ECARTE.test(l.controle)) return false;
  return valide(l.faitAt);
}

/** Par demande : première heure d'essai et de contact parmi les lignes retenues. */
export function journalParDemande(lignes: readonly LigneJournal[]): Map<string, JournalDemande> {
  const remplacees = new Set(lignes.map((l) => l.remplaceId).filter((x): x is string => !!x));
  const parDemande = new Map<string, JournalDemande>();
  for (const l of lignes) {
    if (!retenue(l, remplacees)) continue;
    const nature = l.nature as NatureJournal;
    if (nature !== "essai" && nature !== "contact") continue;
    const j = parDemande.get(l.demandeId) ?? { premierEssaiAt: null, contactAt: null };
    const cle = nature === "essai" ? "premierEssaiAt" : "contactAt";
    const actuel = j[cle];
    if (!actuel || l.faitAt.getTime() < actuel.getTime()) j[cle] = l.faitAt;
    parDemande.set(l.demandeId, j);
  }
  return parDemande;
}
