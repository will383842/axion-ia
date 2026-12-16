/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  informer: true,
  fenetre: true,
  etat: "active" as "active" | "pause",
  leve: false,
  accord: "page-equipe-v2" as string | null,
  oppose: false,
  membreAbsent: false,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { informerCollaborateur: "i", fenetreRappel: "f" },
  lireInterrupteursEquipe: async () => {
    if (h.leve) throw new Error("base HS");
    return { i: { actif: h.informer }, f: { actif: h.fenetre } };
  },
}));
vi.mock("../reglages", () => ({ lireInformation: async () => ({ etat: h.etat }) }));
vi.mock("../opposition-collaborateur", () => ({ collaborateurOppose: async () => h.oppose }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: {
      findUnique: async () =>
        h.membreAbsent ? null : { apporteurReseauId: "a1", publicationConsentVersion: h.accord },
    },
  },
}));

import { CONSENTEMENT_PAGE_EQUIPE_V2 } from "@/features/apporteurs-reseau/page-equipe-regles";
import { promesseQuatreHeures } from "../promesse";

beforeEach(() => {
  h.informer = true;
  h.fenetre = true;
  h.etat = "active";
  h.leve = false;
  h.accord = CONSENTEMENT_PAGE_EQUIPE_V2.version;
  h.oppose = false;
  h.membreAbsent = false;
});

describe("promesseQuatreHeures", () => {
  it("tout allumé, personne active, accord v2, pas d'opposition : promesse permise", async () => {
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
  it("accord de publication v1, vide ou absent : rien promis (la demande sortirait en non_envoye_accord_manquant)", async () => {
    for (const v of ["page-equipe-v1", "", null]) {
      h.accord = v;
      expect(await promesseQuatreHeures("m1")).toBe(false);
    }
  });
  it("opposition de la personne aux e-mails : rien promis", async () => {
    h.oppose = true;
    expect(await promesseQuatreHeures("m1")).toBe(false);
  });
  it("membre inconnu ou erreur : rien promis", async () => {
    expect(await promesseQuatreHeures(null)).toBe(false);
    h.membreAbsent = true;
    expect(await promesseQuatreHeures("m1")).toBe(false);
    h.membreAbsent = false;
    h.leve = true;
    expect(await promesseQuatreHeures("m1")).toBe(false);
  });
});
