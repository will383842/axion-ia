import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { estUnArticle } from "../backlog-recovery";

describe("balayage des fiches manquantes : seulement de vrais articles", () => {
  it("un article (titre et corps) reçoit une fiche", () => {
    expect(estUnArticle({ title: "Titre", bodyHtml: "<p>Texte</p>" })).toBe(true);
  });
  it("un job de chaîne en attente ou à trancher n'en reçoit pas", () => {
    expect(estUnArticle({ chaine: { issue: "a_trancher" } })).toBe(false);
  });
  it("une sortie vide ou partielle n'en reçoit pas", () => {
    expect(estUnArticle(null)).toBe(false);
    expect(estUnArticle({ title: "Titre seul" })).toBe(false);
  });
});
