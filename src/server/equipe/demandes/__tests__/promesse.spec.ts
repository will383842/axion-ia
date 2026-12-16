/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  informer: true,
  fenetre: true,
  etat: "active" as "active" | "pause",
  leve: false,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { informerCollaborateur: "i", fenetreRappel: "f" },
  lireInterrupteursEquipe: async () => {
    if (h.leve) throw new Error("base HS");
    return { i: { actif: h.informer }, f: { actif: h.fenetre } };
  },
}));
vi.mock("../reglages", () => ({ lireInformation: async () => ({ etat: h.etat }) }));

import { promesseQuatreHeures } from "../promesse";

beforeEach(() => {
  h.informer = true;
  h.fenetre = true;
  h.etat = "active";
  h.leve = false;
});

describe("promesseQuatreHeures", () => {
  it("tout allumé, personne active : promesse permise", async () => {
    expect(await promesseQuatreHeures("m1")).toBe(true);
  });
  it("interrupteur informer éteint : rien promis", async () => {
    h.informer = false;
    expect(await promesseQuatreHeures("m1")).toBe(false);
  });
  it("interrupteur fenêtre de rappel éteint : rien promis", async () => {
    h.fenetre = false;
    expect(await promesseQuatreHeures("m1")).toBe(false);
  });
  it("personne en pause : rien promis", async () => {
    h.etat = "pause";
    expect(await promesseQuatreHeures("m1")).toBe(false);
  });
  it("membre inconnu ou erreur : rien promis", async () => {
    expect(await promesseQuatreHeures(null)).toBe(false);
    h.leve = true;
    expect(await promesseQuatreHeures("m1")).toBe(false);
  });
});
