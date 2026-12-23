// « Votre photo est à refaire » (lot 39, PR 6) : motif de la liste fermée, aucun nom de famille, aucun IBAN.
import { describe, expect, it } from "vitest";

import { estGabaritConnu, renderEmailTemplate } from "../index";

const NOM = "apporteur-photo-a-refaire";

describe(NOM, () => {
  it("est connu du worker", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
  });
  it("dit le motif, garde la page, ne montre que le prénom", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", {
      prenom: "Claire Martin",
      motif: "La photo est nette et bien éclairée.",
    });
    const t = r.text.replace(/\s+/g, " ");
    expect(r.subject).toBe("Votre page : une autre photo, s'il vous plaît");
    expect(t).toContain("Claire");
    expect(t).not.toContain("Martin");
    expect(t).toContain("Ce que la photo doit respecter : La photo est nette et bien éclairée.");
    expect(t).toContain("Votre page est gardée");
    expect(t).toContain("L'ancienne n'est pas affichée.");
  });
  it("sans motif, l'e-mail part quand même (sans phrase de motif)", async () => {
    const r = await renderEmailTemplate(NOM as never, "fr", { prenom: "Claire" });
    expect(r.text).not.toContain("Ce que la photo doit respecter");
  });
});
