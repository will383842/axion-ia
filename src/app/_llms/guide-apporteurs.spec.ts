import { describe, expect, it, vi } from "vitest";

import {
  guideApporteursPourLlms,
  ligneGuideApporteursLlms,
  sectionGuideApporteursLlms,
} from "./guide-apporteurs";

const { lignesLlms, etatEffectifPages } = vi.hoisted(() => ({
  lignesLlms: vi.fn<(etat: unknown, siteUrl: string) => Promise<string[]>>(),
  etatEffectifPages: vi.fn<() => Promise<unknown>>(),
}));
vi.mock("@/features/pages-apporteurs/plan-et-llms", () => ({ lignesLlms }));
vi.mock("@/features/pages-apporteurs/vagues/etat-effectif", () => ({ etatEffectifPages }));

const SITE = "https://axion-ia.com";
const ENTREE = `- [Définition](${SITE}/fr/devenir-commercial-ia/guide/apporteur-d-affaires-definition): Une réponse.`;
const AUTRE = `- [Retraité](${SITE}/fr/devenir-commercial-ia/guide/retraite-apporteur-d-affaires): Une autre.`;

describe("guide des apporteurs dans llms.txt et llms-full.txt", () => {
  it("rien d'ouvert : aucune ligne, aucune section", () => {
    expect(ligneGuideApporteursLlms([], SITE)).toBe("");
    expect(sectionGuideApporteursLlms([])).toBe("");
  });

  it("page d'entrée fermée : le fichier court n'annonce pas une adresse absente", () => {
    expect(ligneGuideApporteursLlms([AUTRE], SITE)).toBe("");
  });

  it("le fichier court annonce le nombre, la version longue porte chaque page", () => {
    expect(ligneGuideApporteursLlms([ENTREE, AUTRE], SITE)).toContain("Pages du guide : 2");
    const section = sectionGuideApporteursLlms([ENTREE, AUTRE]);
    expect(section).toContain(ENTREE);
    expect(section).toContain(AUTRE);
  });

  it("lit l'état effectif (pages du code et pages ouvertes par vagues) et l'adresse du site", async () => {
    const etat = { ouvertes: ["a"] };
    etatEffectifPages.mockResolvedValueOnce(etat);
    lignesLlms.mockResolvedValueOnce([ENTREE]);
    expect(await guideApporteursPourLlms(SITE)).toEqual([ENTREE]);
    expect(lignesLlms).toHaveBeenCalledWith(etat, SITE);
  });

  it("base illisible : les pages du code restent listées", async () => {
    etatEffectifPages.mockRejectedValueOnce(new Error("base muette"));
    lignesLlms.mockResolvedValueOnce([AUTRE]);
    expect(await guideApporteursPourLlms(SITE)).toEqual([AUTRE]);
    expect(lignesLlms).toHaveBeenLastCalledWith(undefined, SITE);
  });

  it("une panne de lecture n'empêche pas le fichier de sortir", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    etatEffectifPages.mockResolvedValueOnce({});
    lignesLlms.mockRejectedValueOnce(new Error("base muette"));
    expect(await guideApporteursPourLlms(SITE)).toEqual([]);
    expect(erreur).toHaveBeenCalled();
  });
});
