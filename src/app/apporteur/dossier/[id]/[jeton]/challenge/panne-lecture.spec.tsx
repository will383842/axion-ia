// Une panne de lecture des challenges est comptée, et l'écran ne dit jamais « Aucun challenge ».
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  enCours: vi.fn(),
  annonce: vi.fn(),
  signaler: vi.fn(),
  actifs: true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: h.enCours,
  lireAnnonceChallenge: h.annonce,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.actifs,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: h.signaler }));

import { VueChallenge } from "../_vues/VueChallenge";

import {
  lireAffichePourEspace,
  lireAnnoncePourEspace,
  lireEncartPourEspace,
} from "./EncartChallenge";

const ctx = { mode: "apporteur" as const, id: "i", jeton: "j", base: "/apporteur/dossier/i/j" };
const ecran = async () =>
  renderToStaticMarkup(
    <VueChallenge ctx={ctx} affiche={await lireAffichePourEspace("i")} />,
  ).replace(/&#x27;/g, "'");

beforeEach(() => {
  vi.clearAllMocks();
  h.actifs = true;
  h.enCours.mockResolvedValue(null);
  h.annonce.mockResolvedValue(null);
});

describe("panne de lecture des challenges", () => {
  it("en cours : comptée, et « Momentanément indisponible » au lieu de « Aucun challenge »", async () => {
    const panne = new Error("base");
    h.enCours.mockRejectedValue(panne);
    const html = await ecran();
    expect(html).toContain("Momentanément indisponible.");
    expect(html).not.toContain("Aucun challenge");
    expect(h.signaler).toHaveBeenCalledWith(expect.stringContaining("challenge"), panne);
  });

  it("annonce : même règle", async () => {
    h.annonce.mockRejectedValue(new Error("base"));
    expect(await ecran()).toContain("Momentanément indisponible.");
    expect(h.signaler).toHaveBeenCalledTimes(1);
  });

  it("accueil : la lecture ne casse rien et la panne est comptée", async () => {
    h.enCours.mockRejectedValue(new Error("base"));
    h.annonce.mockRejectedValue(new Error("base"));
    expect(await lireEncartPourEspace("i")).toEqual({ vue: null, panne: true });
    expect(await lireAnnoncePourEspace("i")).toEqual({ vue: null, panne: true });
    expect(h.signaler).toHaveBeenCalledTimes(2);
  });

  it("rien de publié : « Aucun challenge », rien de signalé ; éteint : aucune lecture", async () => {
    expect(await ecran()).toContain("Aucun challenge en cours.");
    expect(h.signaler).not.toHaveBeenCalled();
    h.actifs = false;
    vi.clearAllMocks();
    expect(await lireAffichePourEspace("i")).toBeNull();
    expect(h.enCours).not.toHaveBeenCalled();
  });
});
