import { describe, expect, it } from "vitest";

import { resumeInvitationFormateur } from "../invitation-formateur-resume";

const M = new Date("2026-10-20T10:00:00Z");
const NON_INVITEE = {
  invitationFormateurAt: null,
  rattrapageAt: null,
  clotureSansSuiteAt: null,
};

describe("V1-A-2 — la candidature attend AVEC SON MOTIF", () => {
  it("sans motif connu : « Pas encore invitée. » (le délai de 15 minutes court)", () => {
    expect(resumeInvitationFormateur(NON_INVITEE, M)).toBe("Pas encore invitée.");
  });

  it("opposition : le motif remplace « Pas encore invitée »", () => {
    const r = resumeInvitationFormateur(NON_INVITEE, M, { motifAttente: "opposition" });
    expect(r).not.toMatch(/Pas encore invitée/);
    expect(r).toMatch(/opposée|opposition/i);
    expect(r).toMatch(/aucune invitation/i);
  });

  it("SIRET fermé et registre muet : chacun dit sa raison", () => {
    expect(resumeInvitationFormateur(NON_INVITEE, M, { motifAttente: "siret-ferme" })).toMatch(
      /fermée/,
    );
    expect(resumeInvitationFormateur(NON_INVITEE, M, { motifAttente: "registre-muet" })).toMatch(
      /n'a pas répondu/,
    );
  });

  it("un motif sans libellé propre retombe sur « Pas encore invitée. »", () => {
    expect(resumeInvitationFormateur(NON_INVITEE, M, { motifAttente: "pas-freelance" })).toBe(
      "Pas encore invitée.",
    );
  });
});

describe("V1-A-4 — une personne invitée, sans réponse, est « à décider » après J+14", () => {
  const invitee = { ...NON_INVITEE, invitationFormateurAt: new Date("2026-10-01T10:00:00Z") };

  it("après J+14 sans réservation ni réponse : la phrase dit « à décider »", () => {
    expect(resumeInvitationFormateur(invitee, M, { aDecider: true })).toMatch(/À décider/);
  });

  it("sans le fait « à décider » : la phrase reste celle de J+7", () => {
    expect(resumeInvitationFormateur(invitee, M)).toContain("Plus aucun rappel");
  });
});

describe("anti-spam non vérifié : l'effet d'une note est dit juste", () => {
  const rien = { invitationFormateurAt: null, rattrapageAt: null, clotureSansSuiteAt: null };
  const resume = (heures: number) =>
    resumeInvitationFormateur(rien, new Date("2026-12-28T12:00:00Z"), {
      motifAttente: "antispam-non-verifie",
      deposeeLe: new Date(Date.parse("2026-12-28T12:00:00Z") - heures * 3_600_000),
    });

  it("dans les 72 h : une note laisse partir l'invitation", () => {
    expect(resume(24)).toContain("Consignez une note au journal avant le 30 décembre");
  });

  it("🔴 après 72 h : plus rien ne part tout seul", () => {
    expect(resume(73)).not.toContain("Consignez une note");
    expect(resume(73)).toContain("écrivez à la personne depuis la fiche");
  });
});
