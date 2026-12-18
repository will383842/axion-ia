import { describe, expect, it } from "vitest";
import { deposerArticle } from "../depot";
import { SUJET, markdownValide, portsFactices } from "./outils";

describe("deposerArticle avec autresPages", () => {
  it("sujet identique à une FAQ publiée : refusé, rien n'est créé", async () => {
    const { ports, creer } = portsFactices({
      autresPages: async () => [{ titre: SUJET.question, slug: "", genre: "faq" }],
    });
    const r = await deposerArticle(ports, [SUJET], {
      id: SUJET.id,
      markdown: markdownValide(),
      ecrire: true,
    });
    expect(r.issue).toBe("refuse");
    expect(JSON.stringify(r)).toContain("doublon_publie");
    expect(creer).not.toHaveBeenCalled();
  });
  it("FAQ sans rapport : le dépôt passe", async () => {
    const { ports } = portsFactices({
      autresPages: async () => [{ titre: "Tarifs des formations", slug: "", genre: "faq" }],
    });
    const r = await deposerArticle(ports, [SUJET], {
      id: SUJET.id,
      markdown: markdownValide(),
      ecrire: false,
    });
    expect(r.issue).toBe("essai");
  });
  it("lecture des autres pages en échec : échec fermé, le dépôt lève et rien n'est créé", async () => {
    const { ports, creer } = portsFactices({
      autresPages: async () => {
        throw new Error("base indisponible");
      },
    });
    await expect(
      deposerArticle(ports, [SUJET], { id: SUJET.id, markdown: markdownValide(), ecrire: true }),
    ).rejects.toThrow("base indisponible");
    expect(creer).not.toHaveBeenCalled();
  });
});
