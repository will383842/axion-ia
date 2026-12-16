// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ actif: false, fiche: "", avis: "" }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({
  photoPng: async (j: string | null) =>
    j ? (await import("./__fixtures__/controles-v41")).photoFictive() : null,
}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => etat.actif,
}));
vi.mock("@/content/marque/google", () => ({
  lienFicheOfficielle: () => etat.fiche,
  lienAvisOfficiel: () => etat.avis,
}));

import { googleFiche } from "../google-fiche";
import { kitDe, rendreVisuelKit } from "../index";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import { PERSONNES, PERSONNES_REF } from "./__fixtures__/personnes";
import { delaiRendu } from "./__fixtures__/controles-v41";

delaiRendu();
const URL_FICHE = "https://maps.example/fiche";
const URL_AVIS = "https://maps.example/avis";
const cles = async () => kitDe(PERSONNES[0], await googleFiche()).reseaux.map((r) => r.cle);
const p = PERSONNES_REF[0];

beforeEach(() => Object.assign(etat, { actif: false, fiche: "", avis: "" }));

describe("interrupteur Google", () => {
  it("la clé existe, nommée comme la décision de Will", () => {
    expect(CLES_EQUIPE.kitGoogleFicheOfficielle).toBe("equipe.kit_google_fiche_officielle");
  });

  it("éteint + URL remplie : aucune carte, rendu null", async () => {
    Object.assign(etat, { actif: false, fiche: URL_FICHE, avis: URL_AVIS });
    expect(await cles()).not.toContain("google-business");
    expect(await rendreVisuelKit(p, "google-business", "gbp-photo")).toBeNull();
  });

  it("allumé + URL vide : aucune carte, rendu null", async () => {
    Object.assign(etat, { actif: true, fiche: "" });
    expect(await cles()).not.toContain("google-business");
    expect(await rendreVisuelKit(p, "google-business", "gbp-photo")).toBeNull();
  });

  it("allumé + URL remplie : carte montrée, gbp-photo rendu", async () => {
    Object.assign(etat, { actif: true, fiche: URL_FICHE, avis: URL_AVIS });
    expect(await cles()).toContain("google-business");
    expect(await rendreVisuelKit(p, "google-business", "gbp-photo")).not.toBeNull();
  });

  it("gbp-logo et gbp-couverture : null par l'API publique, dans tous les cas", async () => {
    for (const [actif, fiche] of [
      [false, ""],
      [false, URL_FICHE],
      [true, ""],
      [true, URL_FICHE],
    ] as const) {
      Object.assign(etat, { actif, fiche, avis: URL_AVIS });
      for (const id of ["gbp-logo", "gbp-couverture"])
        expect(
          await rendreVisuelKit(p, "google-business", id),
          `${actif}/${fiche}/${id}`,
        ).toBeNull();
    }
  });

  it("lien d'avis absent : l'étape du lien d'avis est masquée, jamais une chaîne vide à copier", async () => {
    Object.assign(etat, { actif: true, fiche: URL_FICHE, avis: "" });
    const g = kitDe(PERSONNES[0], await googleFiche()).reseaux.find(
      (r) => r.cle === "google-business",
    )!;
    expect(
      g.etapesAdaptees.some(
        (e) => e.action?.type === "copier" && e.action.longueur === "lien-avis-google",
      ),
    ).toBe(false);
    expect(
      g.etapesAdaptees.some(
        (e) => e.action?.type === "copier" && e.action.longueur === "lien-fiche-google",
      ),
    ).toBe(true);
  });
});
