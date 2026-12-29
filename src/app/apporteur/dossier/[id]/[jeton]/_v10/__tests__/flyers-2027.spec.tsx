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
  it("montre les deux flyers sans prix, leur aperçu et leurs PDF", async () => {
    const html = await rendu("Lea <i>", "0600000000");
    expect(html.match(/data-carte-flyer=/g)).toHaveLength(2);
    expect(html.match(/data-apercu-flyer=/g)).toHaveLength(2);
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

  it("réglage des prix allumé : les quatre, l'aperçu à prix sans adresse publique", async () => {
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    const html = await rendu("Noa", "0600000000");
    expect(html.match(/data-carte-flyer=/g)).toHaveLength(4);
    expect(html).toContain("data:image/webp;base64,");
  });

  it("l'affiche Journée IA reste tant que le prix est éteint, le flyer la remplace ensuite : jamais les deux", async () => {
    const avec = async (telephone: string | null) =>
      renderToStaticMarkup(
        await VuePourMesClientsV10({
          ctx,
          q: "",
          carte: null,
          afficheJourneeIa: true,
          flyers: lireFlyersPourVue({ prenom: "Noa", nom: "Fictif", telephone }, "abcdefghjk"),
        }),
      );
    const affiche = "/supports/fiche/journee-ia/pdf";
    const flyer = "/supports/flyer/journee-ia/pdf";
    const eteint = await avec("0600000000");
    expect(eteint).toContain(affiche);
    expect(eteint).not.toContain(flyer);
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    const allume = await avec("0600000000");
    expect(allume).toContain(flyer);
    expect(allume).not.toContain(affiche);
    expect(allume.indexOf("data-fiche-vedette")).toBeLessThan(allume.indexOf("data-carte-support"));
    // Sans téléphone, le flyer ne peut pas se faire : l'affiche reste, et lui disparaît.
    const sans = await avec(null);
    expect(sans).toContain(affiche);
    expect(sans).not.toContain('data-carte-flyer="journee-ia"');
  });

  it("les anciennes fiches à remettre ne sont plus listées ; restent celles pour soi", async () => {
    const html = await rendu("Noa", "0600000000");
    for (const cle of [
      "services",
      "formation",
      "audit",
      "dirigeants",
      "mise-en-place",
      "prochaine-etape",
      "loi-ia",
    ]) {
      expect(html).not.toContain(`/supports/fiche/${cle}/pdf`);
    }
    for (const cle of ["aide-memoire", "paiement"]) {
      expect(html).toContain(`/supports/fiche/${cle}/pdf`);
    }
  });
});
