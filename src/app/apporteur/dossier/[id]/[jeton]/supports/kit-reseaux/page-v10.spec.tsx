// DS-17 : l'aiguillage de « Mon kit réseaux » vers « Mes réseaux » V10. Interrupteur éteint = le rendu de main,
// SANS instantané : la vue V10 est remplacée par une SENTINELLE, qui ne doit apparaître que pour le bon cas.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ kit: true }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Lea",
    nom: "Marchand",
  })),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.kit,
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", () => ({
  CLES_RESEAUX: [],
  lirePersonneKit: vi.fn(async () => ({ etat: "indisponible" })),
  kitDe: vi.fn(),
}));
vi.mock("../../_v10/VueReseauxV10", () => ({
  VueReseauxV10: async ({ demande }: { demande?: string }) => (
    <p data-sentinelle-reseaux-v10={String(demande ?? "")} />
  ),
}));
vi.mock("../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../_vues/VueKitReseaux", () => ({
  VueKitReseaux: () => <p data-ancien-kit="" />,
}));

import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = async (q: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
      searchParams: Promise.resolve(q),
    }),
  );

beforeEach(() => {
  h.kit = true;
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("aiguillage « Mes réseaux » V10", () => {
  it("V10 éteint, kit allumé : l'ancien écran, jamais la sentinelle", async () => {
    const x = await rendre({ reseau: "facebook" });
    expect(x).toContain("data-ancien-kit");
    expect(x).not.toContain("data-sentinelle-reseaux-v10");
  });

  it("V10 éteint, kit éteint : « Réservé », jamais la sentinelle", async () => {
    h.kit = false;
    const x = await rendre();
    expect(x).toContain("Réservé");
    expect(x).not.toContain("data-sentinelle-reseaux-v10");
    expect(x).not.toContain("data-ancien-kit");
  });

  it("V10 allumé : la sentinelle, avec le réseau demandé", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const x = await rendre({ reseau: "linkedin" });
    expect(x).toContain('data-sentinelle-reseaux-v10="linkedin"');
    expect(x).not.toContain("data-ancien-kit");
  });

  it("apporteur pilote, kit éteint : la vue V10 (qui dit « Images prêtes éteintes »)", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    h.kit = false;
    expect(await rendre()).toContain("data-sentinelle-reseaux-v10");
  });

  it("un autre apporteur n'est pas pilote : ancien rendu", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "autre-id";
    expect(await rendre()).toContain("data-ancien-kit");
  });
});
