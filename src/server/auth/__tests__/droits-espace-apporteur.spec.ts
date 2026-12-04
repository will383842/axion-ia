// Lot 1 du plan ACCES-ESPACE-APPORTEUR (§ 2.3) : qui voit l'espace d'un apporteur et son
// historique de connexions. Décision de Williams : responsable_qualite et secretaire PEUVENT.
// Ce test rougit si une garde est retirée ou si un rôle exclu passe.
import { describe, expect, it } from "vitest";

import {
  ROLES_ADMIN,
  peutOuvrirDossierApporteur,
  peutVoirConnexionsApporteur,
  peutVoirEspaceApporteur,
} from "../habilitations";

const ATTENDU: Record<(typeof ROLES_ADMIN)[number], boolean> = {
  super_admin: true,
  admin: true,
  responsable_qualite: true,
  secretaire: true,
  editor: false,
  reader: false,
};

describe("droits sur l'espace et l'historique d'un apporteur", () => {
  for (const role of ROLES_ADMIN) {
    it(`${role} : espace=${ATTENDU[role]}, connexions=${ATTENDU[role]}`, () => {
      expect(peutVoirEspaceApporteur(role)).toBe(ATTENDU[role]);
      expect(peutVoirConnexionsApporteur(role)).toBe(ATTENDU[role]);
    });
  }

  it("la table couvre tous les rôles connus", () => {
    expect(Object.keys(ATTENDU).sort()).toEqual([...ROLES_ADMIN].sort());
  });

  it("refus par défaut : rôle absent, vide ou inconnu", () => {
    for (const r of [null, undefined, "", "inconnu", "ADMIN", "apporteur"]) {
      expect(peutVoirEspaceApporteur(r)).toBe(false);
      expect(peutVoirConnexionsApporteur(r)).toBe(false);
    }
  });

  it("restent alignées sur le droit d'ouvrir le dossier d'un apporteur", () => {
    for (const role of ROLES_ADMIN) {
      expect(peutVoirEspaceApporteur(role)).toBe(peutOuvrirDossierApporteur(role));
      expect(peutVoirConnexionsApporteur(role)).toBe(peutOuvrirDossierApporteur(role));
    }
  });
});
