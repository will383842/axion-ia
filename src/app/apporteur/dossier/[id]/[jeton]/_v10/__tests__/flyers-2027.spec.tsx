// @vitest-environment node
// Les flyers 2027 dans le mur de « Mes supports » : aperçu au nom de la personne, jamais un autre.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

import { lireFlyersPourVue } from "@/features/apporteurs-reseau/supports/flyers-2027/vue";

import { VuePourMesClientsV10 } from "../VuePourMesClientsV10";

const ctx = { mode: "apporteur", id: "d1", jeton: "j", base: "/apporteur/dossier/d1/j" } as const;
const rendu = async (prenom: string, telephone: string | null, q = "") =>
  renderToStaticMarkup(
    await VuePourMesClientsV10({
      ctx,
      q,
      carte: null,
      flyers: lireFlyersPourVue({ prenom, nom: "Fictif", telephone }, "abcdefghjk"),
    }),
  );

afterEach(() => vi.unstubAllEnvs());

describe("flyers 2027 dans Mes supports", () => {
  it("montre les trois flyers sans prix, leur aperçu et leurs PDF", async () => {
    const html = await rendu("Lea <i>", "0600000000");
    expect(html.match(/data-carte-flyer=/g)).toHaveLength(3);
    expect(html.match(/data-apercu-flyer=/g)).toHaveLength(3);
    expect(html).toContain("Lea &lt;i&gt; Fictif");
    expect(html).not.toContain("<i>");
    expect(html).toContain('href="/apporteur/dossier/d1/j/supports/flyer/formations/pdf"');
    expect(html).not.toContain("journee-ia-recto");
    expect(html).not.toMatch(/rattach/i);
  });

  it("sans téléphone : le dit, sans lien PDF de flyer", async () => {
    const html = await rendu("Noa", null);
    expect(html).toContain("data-sans-telephone");
    expect(html).not.toContain("/supports/flyer/");
  });

  it("la recherche trouve un flyer par son titre", async () => {
    const html = await rendu("Noa", "0600000000", "automatisations");
    expect(html).toContain('data-carte-flyer="automatisations"');
    expect(html).not.toContain('data-carte-flyer="formations"');
    expect(html).not.toContain("data-aucun-resultat");
  });

  it("réglage des prix allumé : les cinq, l'aperçu à prix sans adresse publique", async () => {
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    const html = await rendu("Noa", "0600000000");
    expect(html.match(/data-carte-flyer=/g)).toHaveLength(5);
    expect(html).toContain("data:image/webp;base64,");
  });
});
