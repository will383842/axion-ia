// GARDE — deux textes d'e-mail apporteur ne reprennent plus d'ancien slogan supprimé.
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

describe("e-mails apporteur : pas d'ancien slogan", () => {
  it("« quiSommesNous » ne dit plus « de bout en bout »", async () => {
    const r = await renderEmailTemplate("entreprise-prise-de-contact-apporteur", "fr", {});
    const paragraphe = r.text.split("\n").find((l) => l.includes("Je dirige Axion-IA.com"));
    expect(paragraphe).toBeDefined();
    expect(paragraphe).not.toContain("de bout en bout");
  });

  it("la réponse à un candidat signe « Williams » puis « Axion-IA.com » par défaut", async () => {
    const r = await renderEmailTemplate("candidature-reponse", "fr", {
      subject: "Votre candidature",
      bodyMarkdown: "Bonjour,\n\nMerci.",
    });
    expect(r.text).not.toContain("cabinet IA opérationnel");
    expect(r.text).toMatch(/Williams\s*\n\s*Axion-IA\.com\s*(\n|$)/);
  });
});
