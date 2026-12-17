// Audit e-mails n°26 : l'invitation au questionnaire porte un List-Unsubscribe, donc une personne
// opposée ne la reçoit pas.
import { describe, expect, it } from "vitest";

import { estSollicitationSoumiseAOpposition } from "../verdict-envoi";

describe("equipe-questionnaire-invitation", () => {
  it("est soumise à l'opposition", () => {
    expect(estSollicitationSoumiseAOpposition("equipe-questionnaire-invitation", {})).toBe(true);
  });
});
