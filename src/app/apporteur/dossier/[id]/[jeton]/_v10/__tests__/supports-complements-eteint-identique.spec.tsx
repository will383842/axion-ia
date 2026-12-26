// LOT 0-D : « Mes supports », V10 éteint, avec l'affiche de la Journée IA allumée. Les références d'avant
// (`supports-*-avant-ds11.html`) ne sont pas touchées. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ affiche: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  redirect: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => DOSSIER_SIGNE,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => h.affiche,
}));
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePageEnLigne: async () => true,
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import Page from "../../supports/page";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: PARAMS(), searchParams: Promise.resolve({}) }));

exigerCompares(afterAll, ["supports-affiche"]);

beforeEach(() => {
  poserDecor();
  h.affiche = false;
});

describe("Mes supports, V10 éteint", () => {
  it("affiche allumée", async () => {
    const avant = await rendre();
    h.affiche = true;
    const html = await rendre();
    expect(html).not.toBe(avant);
    figer("supports-affiche", html);
  });
});
