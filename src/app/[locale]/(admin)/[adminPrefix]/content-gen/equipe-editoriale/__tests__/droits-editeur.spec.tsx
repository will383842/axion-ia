// Relecture 510 : « Mettre l'équipe en marche / Arrêter l'équipe » est réservé aux administrateurs.
// L'éditeur lit l'état et garde tout le reste de l'écran.
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/server/actions/content-gen/equipe-editoriale", () => ({
  definirMarcheEquipe: vi.fn(),
  definirQuotasEquipe: vi.fn(),
  publierArticleEquipe: vi.fn(),
  renvoyerArticleEquipe: vi.fn(),
  getPilotageEquipe: async () => ({
    etat: { active: false, variable: true, console: false, raison: "arrêtée depuis la console" },
    quotas: { articlesMaxJour: 1, majMaxJour: 1 },
    delaisIndexation: null,
    aRelire: [
      {
        reviewId: "r1",
        jobId: "j1",
        titre: "Titre",
        causes: [],
        coutUsd: 1.5,
        journal: [],
        renvoisConsole: 0,
        statut: "pending",
        creeLe: new Date("2026-12-01"),
      },
    ],
  }),
}));
vi.mock("@/server/actions/content-gen/refus-reecriture", () => ({
  rejeterRefusReecriture: vi.fn(),
  validerRefusReecriture: vi.fn(),
  getRefusAValider: async () => [
    {
      id: "x",
      source: "maj",
      slug: "s",
      titre: "Refus",
      raison: "r",
      texteAvant: "a",
      texteApres: "b",
      creeAt: new Date("2026-12-01"),
    },
  ],
}));

import EquipeEditorialePage from "../page";
import type { EquipeEditorialeClient } from "../EquipeEditorialeClient";

const rendre = async (role: string): Promise<string> => {
  auth.mockResolvedValue({ user: { id: "u", email: "u@x.fr", role } });
  const el = (await EquipeEditorialePage({
    params: Promise.resolve({ locale: "fr", adminPrefix: "a" }),
  })) as React.ReactElement<ComponentProps<typeof EquipeEditorialeClient>>;
  return renderToStaticMarkup(el).replace(/&#x27;/g, "'");
};

describe("écran Équipe éditoriale", () => {
  beforeEach(() => auth.mockReset());

  it("éditeur : voit l'état, pas le bouton de marche, et sait pourquoi", async () => {
    const h = await rendre("editor");
    expect(h).toContain("Arrêtée");
    expect(h).toContain("Réglage console");
    expect(h).not.toContain("Mettre l'équipe en marche");
    expect(h).not.toContain("Arrêter l'équipe");
    expect(h).toContain("réservées aux administrateurs");
  });

  it("éditeur : toutes les autres actions restent là et actives", async () => {
    const h = await rendre("editor");
    for (const b of [
      "Enregistrer les quotas",
      "Publier",
      "Renvoyer en correction",
      "Valider",
      "Rejeter",
    ]) {
      expect(h).toMatch(new RegExp(`<button type="button" class="[^"]*">${b}</button>`));
    }
  });

  it.each(["admin", "super_admin"])("%s : garde le bouton", async (role) => {
    expect(await rendre(role)).toContain("Mettre l'équipe en marche");
  });
});
