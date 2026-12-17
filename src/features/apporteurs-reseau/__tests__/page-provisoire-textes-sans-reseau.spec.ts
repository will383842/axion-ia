// Audit e-mails n°32 : le texte de politique ne dit pas « réseau » ; l'ancienne marque (« Axion-IA » sans .com) n'y est plus.
import { describe, expect, it } from "vitest";

import * as textes from "../page-provisoire-textes";

describe("textes de la page provisoire", () => {
  it("aucun texte ne parle de « collaborateur du réseau »", () => {
    expect(JSON.stringify(textes)).not.toMatch(/collaborateur du réseau/i);
  });
});
