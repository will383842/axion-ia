/**
 * @vitest-environment node
 */
// Garde de la PAGE, indépendant de la couche de données : la lecture est simulée et rend une demande
// `masquee: true` dont tous les champs sont REMPLIS. La page ne doit en laisser sortir aucun.
// Rougit si le garde `d.masquee ? null : (<ul>…)` de la page est retiré.
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ lire: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/equipe/demandes/acces-collaborateur", () => ({
  accesDemandesContactAllume: async () => true,
  lireAccesDemandesContact: m.lire,
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({
    id: "33333333-3333-4333-8333-333333333333",
    statut: "signe",
    restreint: false,
    prenom: "Zoe",
  }),
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: (p: { titre: string; children: ReactNode }) =>
    createElement("main", null, createElement("h1", null, p.titre), p.children),
}));
vi.mock("../actions", () => ({ demanderEffacementDemandesContactAction: vi.fn() }));

import Page from "../page";

const ID = "33333333-3333-4333-8333-333333333333";
const REMPLIS = {
  entreprise: "Boulangerie Martin",
  contact: "Paul Martin",
  telephone: "0600000000",
  email: "paul@example.org",
  ville: "Lyon",
  message: "Mon message prive",
};

const acces = (masquee: boolean) => ({
  generePar: "Axion-IA.com",
  genereLe: "2026-12-02T10:00:00.000Z",
  demandes: [
    {
      recueLe: "2026-12-01T10:00:00.000Z",
      avecCoordonnees: true,
      masquee,
      ...REMPLIS,
      rappelSouhaite: true,
      rappelPersonneLe: null,
      rappelPersonneIssue: null,
      secondEssaiLe: null,
      secondEssaiIssue: null,
    },
  ],
});

const rendre = async () =>
  renderToStaticMarkup(
    (await Page({
      params: Promise.resolve({ id: ID, jeton: "j" }),
      searchParams: Promise.resolve({}),
    })) as never,
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe("page « demandes de contact » : le garde de la page tient seul", () => {
  it("masquee: true avec des champs remplis : aucun n'est rendu", async () => {
    m.lire.mockResolvedValue(acces(true));
    const html = await rendre();
    for (const v of Object.values(REMPLIS)) expect(html).not.toContain(v);
    expect(html).toContain("Demande reçue le 01/12 à 11 h 00");
  });
  it("témoin, masquee: false : les mêmes champs sont rendus", async () => {
    m.lire.mockResolvedValue(acces(false));
    const html = await rendre();
    for (const v of Object.values(REMPLIS)) expect(html).toContain(v);
  });
});
