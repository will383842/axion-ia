// La fiche : plus de « Code NAF », le libellé du métier s'il est connu ; « Axion-IA.com » ne se coupe
// jamais en fin de ligne. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ fiche: {} as Record<string, unknown> }));
vi.mock("@/features/apporteurs-reseau/annuaire/lecture", () => ({
  rechercherEntreprises: vi.fn(),
  lireFicheEntreprise: async () => ({ etat: "ok", fiche: h.fiche }),
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

import { Insecable } from "../Insecable";
import { VueTrouver } from "../VueTrouver";

const page = async () =>
  renderToStaticMarkup(
    await VueTrouver({
      dossier: { id: "a1", prenom: "Alix", adresse: null } as never,
      jeton: "jeton-a",
      contexte: { mode: "apporteur", id: "a1", jeton: "jeton-a", base: "/x" },
      recherche: null,
      fiche: "90000000100012",
    }),
  );
const lignes = (html: string) =>
  [...html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [
    m[1],
    m[2],
  ]);

beforeEach(() => {
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  h.fiche = {
    siren: "900000001",
    siret: "90000000100012",
    denomination: "Atelier Exemple",
    enseigne: null,
    secteurLibelle: "Bâtiment",
    naf: "16.23Z",
    nafLibelle: "Fabrication de charpentes",
    commune: "Bron",
    departement: "69",
    trancheEffectif: "11",
    siteWeb: null,
    dateCreation: null,
    disponibilite: "disponible",
  };
});
afterEach(() => vi.unstubAllEnvs());

describe("fiche", () => {
  it("le métier en mots, jamais le code", async () => {
    const html = await page();
    expect(html).not.toMatch(/NAF|16\.23Z/);
    expect(lignes(html)).toContainEqual(["Activité", "Bâtiment"]);
    expect(lignes(html)).toContainEqual(["Métier", "Fabrication de charpentes"]);
  });

  it.each([
    ["inconnu", { nafLibelle: null }],
    ["déjà dit par l'activité", { secteurLibelle: null }],
  ])("métier %s : pas de ligne « Métier », et toujours pas de code", async (_cas, autre) => {
    Object.assign(h.fiche, autre);
    const html = await page();
    expect(html).not.toMatch(/Métier|NAF|16\.23Z/);
  });

  it("« Axion-IA.com » reste d'un seul tenant", async () => {
    const html = await page();
    expect(html).toContain('<span class="whitespace-nowrap">Axion-IA.com</span>');
    expect(html.match(/Axion-IA\.com/g)).toHaveLength(
      html.match(/<span class="whitespace-nowrap">Axion-IA\.com<\/span>/g)!.length,
    );
  });

  it("une phrase sans la marque reste telle quelle ; deux fois la marque, deux blocs", () => {
    expect(renderToStaticMarkup(<Insecable texte="Bonjour." />)).toBe("Bonjour.");
    const deux = renderToStaticMarkup(<Insecable texte="Axion-IA.com et Axion-IA.com." />);
    expect(deux.match(/whitespace-nowrap/g)).toHaveLength(2);
    expect(deux.replace(/<[^>]+>/g, "")).toBe("Axion-IA.com et Axion-IA.com.");
  });
});
