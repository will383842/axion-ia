/** Page du dossier : lien expiré → bouton, rien de personnel ; lien falsifié → 404 sans bouton. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lire: vi.fn(),
  etat: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("next/navigation", () => ({ notFound: h.notFound }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: h.lire,
  etatLienDossier: h.etat,
  vigilanceDemandeeA: vi.fn(),
}));
vi.mock("./actions-lien-expire", () => ({ demanderNouveauLien: vi.fn() }));

import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = Promise.resolve({ id: ID, jeton: "y".repeat(43) });

beforeEach(() => {
  vi.clearAllMocks();
  h.lire.mockResolvedValue(null);
});

describe("page d'un lien expiré", () => {
  it("expiré : message, bouton, aucune donnée personnelle", async () => {
    h.etat.mockResolvedValue({ expire: true, versionLien: 2 });
    const html = renderToStaticMarkup(await Page({ params })).replace(/&#x27;/g, "'");
    expect(html).toContain("Ce lien a expiré");
    expect(html).toContain("Recevoir un nouveau lien");
    expect(html).toContain("30 jours");
    expect(html).not.toMatch(/Claire|@/);
    expect(h.notFound).not.toHaveBeenCalled();
  });
  it("falsifié : 404 neutre, sans bouton", async () => {
    h.etat.mockResolvedValue("invalide");
    await expect(Page({ params })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
