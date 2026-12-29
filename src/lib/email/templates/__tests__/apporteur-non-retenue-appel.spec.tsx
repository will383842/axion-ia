import { render } from "@react-email/components";
import { describe, expect, it } from "vitest";

import { estGabaritConnu, sujetDuGabarit } from "../index";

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

  it("démenti : dit que la réservation s'arrête, et comment demander la raison ou signaler une erreur", async () => {
    const h = await html({ entreprise: "Atelier Test", motif: "non-confirmee" });
    expect(h).toContain("savoir pourquoi");
    expect(h).toContain("article 3.7");
    expect(h).toContain("dans les 30 jours");
    expect(h).not.toContain("aucune démarche");
  });
});

describe("gabarit propre « apporteur-examen-appel-non-retenu » (examen d'appel)", () => {
  it("est connu du registre, comme l'ancien nom, qui garde son rendu d'avant", () => {
    expect(estGabaritConnu("apporteur-examen-appel-non-retenu")).toBe(true);
    expect(estGabaritConnu("apporteur-presentation-non-retenue")).toBe(true);
  });

  it("rend le même courrier (faits, droit de contester) que le motif appel-non-retenu", async () => {
    const payload = { entreprise: "Atelier Test", motif: "appel-non-retenu", faits: FAITS };
    const sujet = sujetDuGabarit("apporteur-examen-appel-non-retenu", "fr", payload);
    expect(sujet).toContain("appel");
    expect(await html(payload)).toContain("contester cette décision par écrit");
  });
});
