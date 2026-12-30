/** Défaut 10 : les campagnes ne s'arrêtent pas quand les brouillons s'accumulent ; la console le dit. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const compter = vi.hoisted(() => vi.fn());
vi.mock("../compteurs", () => ({ compterARelire: compter }));

import { AvertissementBrouillons } from "../AvertissementBrouillons";
import { compterBrouillonsOuNull } from "../brouillons-en-attente";

const html = (brouillons: number | null) =>
  renderToStaticMarkup(<AvertissementBrouillons adminPrefix="pfx" brouillons={brouillons} />);

beforeEach(() => compter.mockReset());

describe("avertissement « brouillons en attente »", () => {
  it("10 ou moins, ou nombre inconnu : rien", () => {
    for (const n of [0, 10, null]) expect(html(n)).toBe("");
  });
  it("à partir de 11 : le nombre, ce que cela veut dire, et le lien pour relire", () => {
    const h = html(11);
    expect(h).toContain("11 brouillons attendent");
    expect(h).toContain("continuent d’écrire");
    expect(h).toContain("/contenus/relire");
    expect(h).toContain('role="status"');
  });
  it("lecture en panne : inconnu, la page des campagnes reste affichée", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    compter.mockRejectedValue(new Error("base"));
    expect(await compterBrouillonsOuNull()).toBeNull();
    compter.mockResolvedValue(12);
    expect(await compterBrouillonsOuNull()).toBe(12);
    erreur.mockRestore();
  });
});
