// Les invitations au questionnaire de page suivent la personne à l'export (art. 15) : dates et état, jamais le jeton,
// ni les empreintes, ni l'adresse chiffrée, ni l'identifiant de l'administrateur.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "src/app/api/gdpr-export/route.ts"), "utf8");

describe("export RGPD — invitations au questionnaire", () => {
  it("les lit par SES fiches ou SON adresse et les rend dans la réponse", () => {
    const debut = route.indexOf("teamQuestionnaireInvite.findMany");
    expect(debut).toBeGreaterThan(0);
    expect(route).toMatch(/\n\s+invitationsQuestionnaire,\n/);
    const bloc = route.slice(debut, debut + 900);
    expect(bloc).toMatch(/emailHash: lookupHash/);
    expect(bloc).toMatch(/memberId: \{ in: fiches \}/);
    expect(bloc).toMatch(/sentAt: true/);
    expect(bloc).not.toMatch(
      /(tokenHash|emailHash|contactEmailEnc|createdByAdminId|failedAttempts): true/,
    );
  });
});
