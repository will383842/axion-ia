import { describe, it, expect } from "vitest";
import {
  ecrireMarqueAxionIaCom,
  nettoyerTexteGenere,
  nettoyerValeurGeneree,
  retirerPersonaEtSignature,
} from "./signature-et-marque";

describe("persona et signature (C28)", () => {
  it("retire le préfixe « Manon, plume IA d'Axion-IA (…) : » de l'encadré", () => {
    const t =
      "Manon, plume IA d'Axion-IA (assistance IA supervisée par l'équipe) : je recommande de commencer par un test.";
    const out = retirerPersonaEtSignature(t);
    expect(out).not.toMatch(/Manon/);
    expect(out).toBe("je recommande de commencer par un test.");
  });

  it("retire le préfixe en tête de paragraphe HTML", () => {
    const out = retirerPersonaEtSignature(
      "<p>Manon, plume IA d'Axion-IA (assistance IA) : voici le point.</p>",
    );
    expect(out).not.toMatch(/Manon/);
    expect(out).toContain("voici le point.");
  });

  it("supprime la signature de fin « L'équipe Axion-IA »", () => {
    expect(retirerPersonaEtSignature("<p>Conclusion.</p>\n<p>L'équipe Axion-IA</p>")).toBe(
      "<p>Conclusion.</p>",
    );
    expect(retirerPersonaEtSignature("Conclusion.\nL'équipe Axion-IA")).toBe("Conclusion.");
  });

  it("garde la section Sources après la suppression de la signature", () => {
    const html =
      '<p>Fin.</p><p>L\'équipe Axion-IA</p>\n<section id="sources-axion"><h2>Sources</h2><ul><li>x</li></ul></section>';
    const out = retirerPersonaEtSignature(html);
    expect(out).not.toContain("L'équipe");
    expect(out).toContain('id="sources-axion"');
  });
});

describe("marque « Axion-IA.com » (C28)", () => {
  it("remplace « Axion-IA » seul dans le texte", () => {
    expect(ecrireMarqueAxionIaCom("Axion-IA propose un Diagnostic IA.")).toBe(
      "Axion-IA.com propose un Diagnostic IA.",
    );
    expect(ecrireMarqueAxionIaCom("Point de vue d'Axion-IA")).toBe("Point de vue d'Axion-IA.com");
    expect(ecrireMarqueAxionIaCom("dans la méthodologie d'Axion-IA, puis Axion-IA.")).toBe(
      "dans la méthodologie d'Axion-IA.com, puis Axion-IA.com.",
    );
  });

  it("est idempotent et ne double pas « .com »", () => {
    const t = "Axion-IA.com prépare la certification.";
    expect(ecrireMarqueAxionIaCom(t)).toBe(t);
    expect(ecrireMarqueAxionIaCom(ecrireMarqueAxionIaCom("Axion-IA"))).toBe("Axion-IA.com");
  });

  it("laisse intacts l'e-mail et les URL", () => {
    const t =
      "Écrivez à contact@axion-ia.com ou voyez https://axion-ia.com/fr/blog/axion-ia-guide.";
    expect(ecrireMarqueAxionIaCom(t)).toBe(t);
    const html =
      '<p>Axion-IA : <a href="https://axion-ia.com/fr/Axion-IA" title="Axion-IA">Axion-IA</a> et contact@axion-ia.com</p>';
    const out = ecrireMarqueAxionIaCom(html);
    expect(out).toContain('href="https://axion-ia.com/fr/Axion-IA"');
    expect(out).toContain('title="Axion-IA"');
    expect(out).toContain(">Axion-IA.com</a>");
    expect(out).toContain("<p>Axion-IA.com :");
    expect(out).toContain("contact@axion-ia.com");
  });

  it("la chaîne complète nettoie persona, signature et marque, y compris dans du JSON", () => {
    expect(
      nettoyerTexteGenere("Manon, plume IA d'Axion-IA (assistance IA) : Axion-IA recommande ceci."),
    ).toBe("Axion-IA.com recommande ceci.");
    expect(
      nettoyerValeurGeneree({ faq: [{ q: "Axion-IA ?", a: "Oui, Axion-IA le fait." }], n: 3 }),
    ).toEqual({ faq: [{ q: "Axion-IA.com ?", a: "Oui, Axion-IA.com le fait." }], n: 3 });
  });
});
