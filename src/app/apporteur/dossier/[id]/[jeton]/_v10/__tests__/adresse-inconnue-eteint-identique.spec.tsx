// Adresse inconnue dans l'espace (I12) : le dessin de l'espace, « Cette page n'existe pas », 404, et la
// même réponse quel que soit le lien (rien n'est lu). Données inventées.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lire: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "identifiant", jeton: "jeton-invente" }),
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: h.lire }));

import PageInconnue, { metadata } from "../../[...reste]/not-found";
import Page from "../../[...reste]/page";

const texte = () =>
  renderToStaticMarkup(PageInconnue())
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'");

afterEach(() => vi.unstubAllEnvs());

describe("adresse inconnue", () => {
  it("répond 404 sans rien lire", () => {
    expect(() => Page()).toThrow("404");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it.each(["true", ""])("dit que la page n'existe pas, avec le retour (v10 = %s)", (v10) => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", v10);
    const html = renderToStaticMarkup(PageInconnue());
    expect(texte()).toContain("Cette page n'existe pas.");
    expect(texte()).toContain("Retour à l'accueil");
    expect(html).toContain('href="/apporteur/dossier/identifiant/jeton-invente"');
    expect(html).not.toMatch(/\bURL\b|axion-ia\.com\/fr|href="\/fr/);
    expect(html).not.toContain("jeton-invente</");
  });

  it("espace éteint : la sortie figée", () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    const attendu = readFileSync(
      join(__dirname, "__instantanes__", "adresse-inconnue-eteint.html"),
      "utf8",
    );
    expect(renderToStaticMarkup(PageInconnue())).toBe(attendu.trimEnd());
  });

  it("porte son repère pour le message sans JavaScript", () => {
    expect(metadata.other).toEqual({ "axion-page-inconnue": "1" });
  });
});
