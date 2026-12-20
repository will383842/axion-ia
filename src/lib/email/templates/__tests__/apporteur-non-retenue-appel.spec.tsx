import { render } from "@react-email/components";
import { describe, expect, it } from "vitest";

import {
  ApporteurPresentationNonRetenueEmail,
  apporteurPresentationNonRetenueSubject,
} from "../apporteur-presentation-non-retenue";

const FAITS = "Aucun échange avec le client n'a eu lieu à la date déclarée.";

async function html(payload: Record<string, unknown>) {
  return render(<ApporteurPresentationNonRetenueEmail locale="fr" payload={payload} />);
}

describe("apporteur-presentation-non-retenue, motif appel-non-retenu", () => {
  it("dit les faits, le droit de contester par écrit et la réponse sous trente jours", async () => {
    const h = await html({
      contactName: "Claire Durand",
      entreprise: "Atelier Test",
      motif: "appel-non-retenu",
      faits: FAITS,
    });
    expect(h).toContain("Aucun échange avec le client");
    expect(h).toContain("contester cette décision par écrit");
    expect(h).toContain("sous trente jours");
    expect(h).not.toContain("aucune démarche");
    expect(apporteurPresentationNonRetenueSubject("fr", { motif: "appel-non-retenu" })).toContain(
      "appel",
    );
  });

  it("les autres motifs ne changent pas", async () => {
    const h = await html({ entreprise: "Atelier Test", motif: "hors-champ" });
    expect(h).toContain("aucune démarche");
    expect(h).not.toContain("contester");
  });
});
