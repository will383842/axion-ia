// « Supports » en vue administrateur : lecture seule. Aucun lien de téléchargement, `assurerCodeCarte` jamais
// appelé ; sans code, une phrase neutre.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ assurer: vi.fn(), lire: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/carte-code", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/carte-code")>()),
  assurerCodeCarte: h.assurer,
  lireCodeCarte: h.lire,
}));

import {
  COULEURS_FIXES_CARTE,
  PALETTES_CARTE,
} from "@/features/apporteurs-reseau/carte-visite-palettes";

import { VueSupports } from "../VueSupports";

const ctx = {
  mode: "console",
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  base: "/fr/admin-x/apporteurs/6f1c/espace",
} as const;
const identite = {
  prenom: "Lea",
  nom: "Marchand",
  telephone: "0612345678",
  email: "lea@exemple.test",
};
const contexteCarte = { pageEnLigne: true, palette: null, accordPage: "n" as const };

beforeEach(() => {
  h.assurer.mockReset();
  h.lire.mockReset();
});

describe("VueSupports en console", () => {
  it("avec un code : aperçu, aucun lien de téléchargement, aucun formulaire", async () => {
    const html = renderToStaticMarkup(
      await VueSupports({ ctx, identite, code: "abcdefghjk", contexteCarte, accord: "m" }),
    );
    expect(html).toContain('data-carte="recto"');
    expect(html).toContain("data-carte-logo");
    expect(html).toContain("axion-ia-logo-vectoriel-couleur.svg");
    expect(html).toContain("data-carte-arche");
    expect(html).toContain("data-carte-bandeau");
    expect(html).not.toContain("supports/carte/pdf");
    expect(html).not.toContain("<form");
    expect(html).not.toMatch(/href="[^"]*\/c\//);
    expect(html).toContain("data-lien-inerte");
    expect(h.assurer).not.toHaveBeenCalled();
  });
  it("sans page ni photo (palette neutre) : logo, arche à initiale, bandeau, verso avec pictos", async () => {
    const html = renderToStaticMarkup(
      await VueSupports({
        ctx,
        identite: { ...identite, prenom: "Hugo", nom: "Essai" },
        code: "abcdefghjk",
        contexteCarte: { pageEnLigne: false, palette: null, accordPage: "n" },
        accord: "m",
      }),
    );
    expect(html).toContain("data-carte-logo");
    expect(html).toMatch(/data-carte-arche[^>]*>[\s\S]*?>H<\/span>/);
    expect(html).toContain("data-carte-bandeau");
    expect(html).toContain(PALETTES_CARTE.neutre.vif);
    expect(html).toContain("Apporteur d&#x27;affaires indépendant");
    expect(html).toContain("<em");
    expect(html.match(/<path /g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
  it("fidèle à la maquette : arche pâle→safran à bord ivoire, pilule à -2°, bulles, pastille QR à -3°", async () => {
    const rendu = async (telephone: string | null) =>
      renderToStaticMarkup(
        await VueSupports({
          ctx,
          identite: { ...identite, telephone },
          code: "abcdefghjk",
          contexteCarte: { pageEnLigne: false, palette: null, accordPage: "n" },
          accord: "f",
        }),
      );
    const html = await rendu("0612345678");
    const n = PALETTES_CARTE.neutre;
    expect(html).toContain(`linear-gradient(170deg, ${n.tendre}, ${n.sol})`);
    expect(html).toContain("border-bottom:0");
    expect(html).toContain(COULEURS_FIXES_CARTE.papier);
    expect(html).toContain("rotate:-2deg");
    expect(html).toContain("rotate:-3deg");
    expect(html).toContain("999px 999px 0 0");
    expect(html).toMatch(/class="[^"]*\bfont-extrabold\b/);
    expect(html).toContain("06 12 34 56 78");
    expect(html).not.toContain("<script");
    const sans = await rendu(null);
    expect(sans).not.toContain("06 12 34 56 78");
    expect(sans).toContain("lea@exemple.test");
  });
  it("sans code : une phrase neutre, aucune création", async () => {
    const html = renderToStaticMarkup(
      await VueSupports({ ctx, identite, code: null, contexteCarte, accord: "m" }),
    );
    expect(html).toContain("data-supports-sans-code");
    expect(html).toContain("n&#x27;a pas encore consulté Mes supports");
    expect(html).toContain("la console ne le crée jamais à sa place");
    expect(html).not.toContain('data-carte="recto"');
    expect(h.assurer).not.toHaveBeenCalled();
  });
});
