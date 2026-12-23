import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROLES_COLLABORATEUR, estRoleCollaborateur, libelleRole } from "@/lib/reviews/roles";
import { MOTIFS_REFUS, estMotifRefus, libelleMotifRefus } from "@/lib/reviews/motifs-refus";
import {
  BLOC_MIN_COUNT,
  AVIS_GOOGLE_SETTING_KEY,
  AVIS_AFFICHAGE_SETTING_KEY,
  RELANCE_COLLABORATEUR_JOURS,
  VALIDITE_INVITATION_CLIENT_JOURS,
  VALIDITE_INVITATION_COLLABORATEUR_JOURS,
  PROLONGATION_RELANCE_JOURS,
  MOTIFS_REVOCATION_INVITATION,
  TAILLES_ENTREPRISE,
  estTailleEntreprise,
} from "@/lib/reviews/config";

const sql = readFileSync(
  "prisma/migrations/20261206130000_avis_collaborateurs_invitations/migration.sql",
  "utf8",
);

describe("rôles collaborateur", () => {
  it("identiques au CHECK SQL", () => {
    const m = sql.match(/"collaborator_reviews_role_check"[^;]*?IN \(([^)]*)\)/s);
    const sqlVals = [...m![1]!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
    expect([...ROLES_COLLABORATEUR].sort()).toEqual(sqlVals.sort());
  });
  it("libellé public : « collaborateur », jamais « apporteur d'affaires »", () => {
    for (const r of ROLES_COLLABORATEUR) expect(libelleRole(r)).not.toMatch(/apporteur/i);
    expect(libelleRole("apporteur")).toBe("Collaborateur");
    expect(estRoleCollaborateur("formateur")).toBe(true);
    expect(estRoleCollaborateur("x")).toBe(false);
  });
});

describe("motifs de refus", () => {
  it("liste fermée, tous les libellés non vides, ≤ 40 caractères de code", () => {
    expect(MOTIFS_REFUS.length).toBeGreaterThanOrEqual(5);
    for (const m of MOTIFS_REFUS) {
      expect(m.code).toMatch(/^[a-z_]{1,40}$/);
      expect(libelleMotifRefus(m.code).length).toBeGreaterThan(5);
    }
    expect(estMotifRefus("hors_sujet")).toBe(true);
    expect(estMotifRefus("n_importe_quoi")).toBe(false);
  });
});

describe("config avis", () => {
  it("seuil de bloc = 3", () => expect(BLOC_MIN_COUNT).toBe(3));
  it("clés de réglage", () => {
    expect(AVIS_GOOGLE_SETTING_KEY).toBe("avis.lien_google");
    expect(AVIS_AFFICHAGE_SETTING_KEY).toBe("avis.affichage");
  });
  it("relance unique à J+60, lien encore valable à ce moment-là", () => {
    expect(RELANCE_COLLABORATEUR_JOURS).toBe(60);
    expect(VALIDITE_INVITATION_CLIENT_JOURS).toBe(60);
    expect(VALIDITE_INVITATION_COLLABORATEUR_JOURS).toBe(90);
    expect(VALIDITE_INVITATION_COLLABORATEUR_JOURS).toBeGreaterThan(RELANCE_COLLABORATEUR_JOURS);
    expect(PROLONGATION_RELANCE_JOURS).toBe(30);
    expect([...MOTIFS_REVOCATION_INVITATION]).toEqual([
      "remise_temoignage",
      "client_refuse",
      "litige",
      "autre",
    ]);
  });
  it("tailles d'entreprise : liste fermée", () => {
    expect(TAILLES_ENTREPRISE.length).toBeGreaterThanOrEqual(4);
    expect(estTailleEntreprise(TAILLES_ENTREPRISE[0]!)).toBe(true);
    expect(estTailleEntreprise("énorme")).toBe(false);
  });
});
