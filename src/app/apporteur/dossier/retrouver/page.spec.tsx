// « Retrouver mon espace » après une déconnexion : le bandeau sauge et le titre de
// reconnexion n'apparaissent QUE lorsque `?deconnecte=1` est présent.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Refonte 2027 : la porte 2027 est allumée (lot 11). Les premiers tests gardent l'ancienne page (retour arrière), le
// dernier groupe lit la nouvelle.
const choix = vi.hoisted(() => ({ nouvelle: false }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => choix.nouvelle,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: vi.fn(),
}));
vi.mock("./FormulaireRetrouver", () => ({ FormulaireRetrouver: () => null }));

import Page, { generateMetadata } from "./page";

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

describe("porte 2027 (clé allumée)", () => {
  beforeEach(() => {
    choix.nouvelle = true;
  });
  afterEach(() => {
    choix.nouvelle = false;
  });
  const sansStyle = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, "");

  it("page 2027 servie, jamais indexée, titre à « Axion-IA.com »", async () => {
    expect(await rendre()).toContain('data-page="porte-apporteur"');
    expect(await generateMetadata()).toEqual({
      title: { absolute: "Retrouver mon espace d’apporteur · Axion-IA.com" },
      robots: { index: false, follow: false },
    });
  });

  it("après déconnexion : le message d'état et le titre de reconnexion", async () => {
    const html = sansStyle(await rendre({ deconnecte: "1" }));
    expect(html).toContain('role="status"');
    expect(html).toContain("Vous êtes déconnecté.");
    expect(html).toContain("Recevoir mon ");
  });

  it.each(CAS_SANS_BANDEAU)("deconnecte=%s : aucun message", async (_nom, params) => {
    const html = sansStyle(await rendre(params));
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain("Vous êtes déconnecté.");
    expect(html).toContain("Retrouver mon ");
  });
});
