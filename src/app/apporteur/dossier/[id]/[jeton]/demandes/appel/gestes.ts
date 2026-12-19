// Gestes de la carte « appel réel » : prendre, noter un essai, noter un contact, demander le message passent par le
// vrai moteur (`creerGestesAppel`). La carte ne propose le bouton « demander le message » que si
// `capacitesGestes().demanderMessage` est vrai (une seule constante, ici).
// Le moteur ne se déclenche que pour une demande du régime « appel_v4 » ; toute autre demande est refusée sans écriture.
import "server-only";

import {
  creerGestesAppel,
  type CodeFaitAppel,
  type CodeRefusAppel,
  type MoteurGestesAppel,
} from "@/server/equipe/demandes/appel-gestes";

import type { CodeFait, CodeRefus, GestesAppel, ResultatGeste } from "./contrat-appel";

// Les codes du moteur et ceux du contrat sont les mêmes, dans les deux sens : un code ajouté d'un côté seulement
// ne compile plus (et le texte à l'écran de chaque code est contrôlé par les tests).
type Egaux<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const _refusIdentiques: Egaux<CodeRefusAppel, CodeRefus> = true;
const _faitsIdentiques: Egaux<CodeFaitAppel, CodeFait> = true;
void _refusIdentiques;
void _faitsIdentiques;

const INDISPONIBLE = async (): Promise<ResultatGeste> => ({ ok: false, code: "indisponible" });

/** Ancien moteur : tout est « indisponible », rien n'est écrit. Gardé pour les tests et comme repli. */
export const GESTES_INDISPONIBLES: GestesAppel = {
  prendre: INDISPONIBLE,
  noterEssai: INDISPONIBLE,
  noterContact: INDISPONIBLE,
  demanderMessage: INDISPONIBLE,
};

/** Ce que le serveur sait faire : le moteur a le geste « demander le message ». */
export interface CapacitesGestes {
  demanderMessage: boolean;
}
const CAPACITES: CapacitesGestes = { demanderMessage: true };
export function capacitesGestes(): CapacitesGestes {
  return CAPACITES;
}

/** Branche le moteur ; les champs sont recopiés un par un : `auteur` et `saisiPar` (internes) ne passent jamais. */
export function brancherMoteur(moteur: MoteurGestesAppel): GestesAppel {
  return {
    prendre: (e) => moteur.prendre({ demandeId: e.demandeId, apporteurId: e.apporteurId }),
    noterEssai: (e) =>
      moteur.noterEssai({
        demandeId: e.demandeId,
        apporteurId: e.apporteurId,
        cleEnvoi: e.cleEnvoi,
        prolongationsVues: e.prolongationsVues,
        moyen: e.moyen,
        faitAt: e.faitAt,
      }),
    noterContact: (e) =>
      moteur.noterContact({
        demandeId: e.demandeId,
        apporteurId: e.apporteurId,
        cleEnvoi: e.cleEnvoi,
        moyen: e.moyen,
        faitAt: e.faitAt,
        personneJointe: e.personneJointe,
        suite: e.suite,
        motifSansSuite: e.motifSansSuite,
        suiteAt: e.suiteAt,
        note: e.note,
        certifie: e.certifie,
      }),
    demanderMessage: (e) =>
      moteur.demanderMessage({ demandeId: e.demandeId, apporteurId: e.apporteurId }),
  };
}

export function gestesAppel(): GestesAppel {
  return brancherMoteur(creerGestesAppel());
}
