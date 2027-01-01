// Ancien espace : « Premiers pas » montré, dates en lettres, jamais « Aucun challenge en cours » dessous.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ liste: [] as Array<Record<string, unknown>> }));
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
vi.mock("next/navigation", () => ({ useParams: () => ({}) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => ({
    id: ID,
    statut: "signe",
    prenom: "Camille",
    restreint: false,
  })),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  reglementsAAccepter: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/premiers-pas-espace", () => ({
  lireMesPremiersPas: async () => h.liste,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./EncartChallenge", () => ({
  lireAffichePourEspace: async () => ({ enCours: null, aVenir: null }),
  LienReglementsPasses: () => null,
}));

import Page from "./page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "j" }) }))
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
const PP = { id: "c-pp", titre: "Premiers pas", debutLe: "2031-03-12", finLe: "2031-06-20" };

describe("ancien espace", () => {
  it("dates en lettres, et rien ne dit qu'il n'y a aucun challenge", async () => {
    h.liste = [PP];
    const t = await rendre();
    expect(t).toContain("Votre période : du 12 mars au 20 juin 2031.");
    expect(t).not.toContain("Aucun challenge en cours");
  });

  it.each([
    [{ suspenduLe: "2031-04-01" }, "Challenge suspendu le 1ᵉʳ avril 2031"],
    [{ fini: true }, "Période terminée le 20 juin 2031"],
  ])("%j : dit, pas caché", async (plus, dit) => {
    h.liste = [{ ...PP, ...plus }];
    const t = await rendre();
    expect(t).toContain(dit);
    expect(t).toContain("Premiers pas");
    expect(t).not.toContain("Aucun challenge en cours");
  });

  it("sans « Premiers pas » : la phrase d'avant", async () => {
    h.liste = [];
    expect(await rendre()).toContain("Aucun challenge en cours");
  });
});
