// « Retrouver mon espace » après une déconnexion : le bandeau sauge et le titre de
// reconnexion n'apparaissent QUE lorsque `?deconnecte=1` est présent.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Refonte 2027 : la clé de cette page reste à « ancienne » ; ces tests ne passent pas par l'aperçu admin.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: vi.fn(),
}));
vi.mock("./FormulaireRetrouver", () => ({ FormulaireRetrouver: () => null }));

import Page from "./page";

type Params = Record<string, string | string[] | undefined>;

const rendre = async (params: Params = {}) =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));

// Tout ce qui n'est PAS exactement la chaîne "1" garde la page neutre.
const CAS_SANS_BANDEAU: Array<[string, Params]> = [
  ["'0'", { deconnecte: "0" }],
  ["'true'", { deconnecte: "true" }],
  ["tableau ['1']", { deconnecte: ["1"] }],
  ["'1 ' (espace final)", { deconnecte: "1 " }],
];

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

  it.each(CAS_SANS_BANDEAU)(
    "deconnecte=%s : aucun bandeau, titre inchangé",
    async (_nom, params) => {
      const html = await rendre(params);
      expect(html).not.toContain("bg-sage-soft");
      expect(html).not.toContain('role="status"');
      expect(html).not.toContain("Vous êtes déconnecté.");
      expect(html).not.toContain("Recevoir mon lien de connexion");
      expect(html).toContain("Retrouver mon espace");
    },
  );
});
