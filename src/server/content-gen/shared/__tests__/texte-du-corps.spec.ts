import { describe, it, expect } from "vitest";
import { texteDuCorps } from "../sources-et-chapo";

describe("texteDuCorps (repli de la « Réponse rapide »)", () => {
  it("ne laisse aucune balise ni titre dans le texte", () => {
    const t = texteDuCorps(
      "<h2>Pourquoi agir</h2><p>Première phrase &amp; suite.</p><script>x()</script><p>Deuxième.</p>",
    );
    expect(t).toBe("Première phrase & suite. Deuxième.");
    expect(t).not.toMatch(/[<>]/);
  });

  it("rend un corps sans balise tel quel", () => {
    expect(texteDuCorps("Du texte brut. Et une suite.")).toBe("Du texte brut. Et une suite.");
  });
});
