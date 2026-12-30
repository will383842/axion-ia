// @vitest-environment node
// « Mon kit à imprimer » : éteint, l'ancien onglet est inchangé ; allumé, la page ne porte que les données de la
// personne, aucun prix d'impression, et ne demande rien d'obligatoire.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

import { lireFlyersPourVue } from "@/features/apporteurs-reseau/supports/flyers-2027/vue";

import type { DonneesCarte } from "../supports/CarteDeVisite";
import { VuePourMesClientsV10 } from "../VuePourMesClientsV10";

const ctxDe = (id: string) =>
  ({ mode: "apporteur", id, jeton: "j", base: `/apporteur/dossier/${id}/j` }) as const;
const carteDe = (prenom: string): DonneesCarte => ({
  identite: {
    prenom,
    nom: "Fictif",
    email: `${prenom.toLowerCase()}@exemple.invalid`,
    telephone: "0600000000",
    ville: null,
  } as unknown as DonneesCarte["identite"],
  code: "abcdefghjk",
  contexteCarte: {
    accordPage: "n",
    pageEnLigne: false,
  } as unknown as DonneesCarte["contexteCarte"],
  accord: null,
});

const rendu = async ({
  id = "d1",
  prenom = "Noa",
  telephone = "0600000000" as string | null,
  kit = true,
  erreur = false,
  q = "",
} = {}) =>
  renderToStaticMarkup(
    await VuePourMesClientsV10({
      ctx: ctxDe(id),
      q,
      carte: carteDe(prenom),
      flyers: lireFlyersPourVue({ prenom, nom: "Fictif", telephone }, "abcdefghjk"),
      ...(kit ? { kitImprimer: true, kitErreur: erreur } : {}),
    }),
  );

beforeEach(() => vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true"));
afterEach(() => vi.unstubAllEnvs());

/** La seule section du kit (les aperçus des flyers, ailleurs dans la page, portent des données). */
const kitDe = (html: string): string => html.slice(html.indexOf("data-kit-imprimer"));

describe("Mon kit à imprimer", () => {
  it("sans le kit : « Bien imprimer », aucun imprimeur cité", async () => {
    const html = await rendu({ kit: false });
    expect(html).not.toContain("data-kit-imprimer");
    expect(html).not.toContain("data-titre-kit");
    expect(html).not.toMatch(/vistaprint/i);
    expect(html).toContain("Bien imprimer");
  });

  it("avec le kit : cinq documents, le bouton de téléchargement, l'imprimeur sans partenariat", async () => {
    const html = await rendu();
    expect(html).not.toContain("Bien imprimer");
    expect(html.match(/data-kit-document=/g)).toHaveLength(5);
    expect(html).toContain('href="/apporteur/dossier/d1/j/supports/kit/zip"');
    expect(html).toContain("sans partenariat avec Axion-IA.com");
    expect(html).toContain("L’impression est à vos frais");
    expect(html).toContain("Rien ne vous est imposé");
    expect(html).toContain("300 g ou plus");
    // La section « Ma carte », ailleurs sur la page, garde sa note technique ; le kit, lui, ne donne aucun chiffre.
    expect(kitDe(html)).not.toMatch(/fond perdu/i);
  });

  it("n'écrit aucun prix ; le dépliant remplace « Toutes nos offres » et la liste au dos est supposée", async () => {
    const kit = kitDe(await rendu()).replace(/data:image[^"]*/g, "");
    expect(kit).not.toMatch(/€|\beuros?\b/i);
    expect(kit).toContain('data-kit-document="depliant"');
    expect(kit).not.toContain("Toutes nos offres");
    expect(kit).toContain("Quel métier voulez-vous former en premier");
    expect(kit).toContain("sur le bord court");
  });

  it("sans téléphone : le dit et propose d'écrire, sans aucun téléchargement de flyer", async () => {
    const kit = kitDe(await rendu({ telephone: null }));
    expect(kit).toContain("data-kit-sans-telephone");
    expect(kit).toContain('href="/apporteur/dossier/d1/j/aide"');
    expect(kit).not.toContain("/supports/kit/zip");
    expect(kit).not.toContain("/supports/flyer/");
  });

  it("après un échec du dossier compressé : le message, et les documents un par un", async () => {
    const html = await rendu({ erreur: true });
    expect(html).toContain("data-kit-erreur");
    expect(html).toContain("/supports/flyer/depliant/pdf?sortie=imprimeur");
    expect(await rendu()).not.toContain("data-kit-erreur");
  });

  it("deux apporteurs : aucun ne reçoit une adresse de l'autre", async () => {
    const a = await rendu({ id: "d1", prenom: "Noa" });
    const b = await rendu({ id: "d2", prenom: "Lea" });
    expect(a).not.toContain("/dossier/d2/");
    expect(b).not.toContain("/dossier/d1/");
    expect(b).not.toContain("Noa Fictif");
  });
});
