// « Retrouver mon espace » après une déconnexion : le bandeau sauge et le titre de
// reconnexion n'apparaissent QUE lorsque `?deconnecte=1` est présent.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: vi.fn(),
}));
vi.mock("./FormulaireRetrouver", () => ({ FormulaireRetrouver: () => null }));

import Page from "./page";

const rendre = async (params: Record<string, string | string[] | undefined> = {}) =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));

describe("retrouver mon espace", () => {
  it("après déconnexion : le bandeau et le titre de reconnexion", async () => {
    const html = await rendre({ deconnecte: "1" });
    expect(html).toContain("bg-sage-soft");
    expect(html).toContain('role="status"');
    expect(html).toContain("Vous êtes déconnecté.");
    expect(html).toContain("Recevoir mon lien de connexion");
  });

  it("sans le paramètre : aucun bandeau, titre inchangé", async () => {
    const html = await rendre();
    expect(html).not.toContain("bg-sage-soft");
    expect(html).not.toContain("Vous êtes déconnecté.");
    expect(html).not.toContain("Recevoir mon lien de connexion");
    expect(html).toContain("Retrouver mon espace");
  });
});
