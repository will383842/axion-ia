/** AU14 : « Tout télécharger » et « Télécharger » qui échouent le DISENT, et n'enregistrent rien de faux. */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ enPng: vi.fn(), creerZip: vi.fn() }));
vi.mock("./dessin", () => ({
  chargerRessources: async () => ({}),
  dessinerFacebook: vi.fn(),
  dessinerLinkedin: vi.fn(),
  dessinerLogo: vi.fn(),
  dessinerVisuel: vi.fn(),
  enPng: h.enPng,
}));
vi.mock("./zip", () => ({ creerZip: h.creerZip }));

import { OutilsCommunication } from "./OutilsCommunication";

const ECHEC = "Le téléchargement n'a pas abouti. Vérifiez votre connexion, puis réessayez.";
const tout = /Tout télécharger/;

beforeEach(() => {
  vi.clearAllMocks();
  h.enPng.mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(1) });
  h.creerZip.mockReturnValue(new Uint8Array(1));
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

const rendre = () => render(<OutilsCommunication nomComplet="Marie D." lienCharte="/c" />);
const reponse = (ok: boolean) => ({ ok, arrayBuffer: async () => new ArrayBuffer(1) });

describe("outils de communication : échec d'un téléchargement", () => {
  it.each([
    ["réseau coupé", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["logo refusé par le serveur", () => Promise.resolve(reponse(false))],
  ])("%s : message, aucune archive, bouton de nouveau utilisable", async (_n, f) => {
    vi.stubGlobal("fetch", vi.fn(f));
    const u = userEvent.setup();
    rendre();
    await u.click(await screen.findByRole("button", { name: tout }));
    expect(await screen.findByRole("alert")).toHaveTextContent(ECHEC);
    expect(h.creerZip).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: tout })).toBeEnabled();
  });

  it("réussite : l'archive part et le message d'échec disparaît", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(new TypeError("x")).mockResolvedValueOnce(reponse(true)),
    );
    const u = userEvent.setup();
    rendre();
    await u.click(await screen.findByRole("button", { name: tout }));
    await screen.findByRole("alert");
    await u.click(screen.getByRole("button", { name: tout }));
    await vi.waitFor(() => expect(h.creerZip).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("une image seule qui échoue le dit aussi", async () => {
    h.enPng.mockRejectedValue(new Error("png"));
    const u = userEvent.setup();
    rendre();
    await u.click((await screen.findAllByRole("button", { name: "↓ Télécharger" }))[0]!);
    expect(await screen.findByRole("alert")).toHaveTextContent(ECHEC);
  });
});

describe("outils de communication : copie refusée par le navigateur", () => {
  const REFUS =
    "Votre navigateur a refusé la copie. Sélectionnez le texte ci-dessus, puis copiez-le à la main.";
  const copier = async (u: ReturnType<typeof userEvent.setup>) =>
    u.click((await screen.findAllByRole("button", { name: "Copier" }))[1]!);

  it("le dit, puis efface le message quand la copie passe", async () => {
    const u = userEvent.setup();
    const ecrire = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValueOnce(new DOMException("NotAllowedError"))
      .mockResolvedValue(undefined);
    rendre();
    await copier(u);
    expect(await screen.findByRole("alert")).toHaveTextContent(REFUS);
    expect(screen.queryByRole("button", { name: "✓ Copié" })).toBeNull();
    await copier(u);
    expect(await screen.findByRole("button", { name: "✓ Copié" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(ecrire).toHaveBeenCalledTimes(2);
  });

  it("presse-papiers absent du navigateur : même message", async () => {
    const u = userEvent.setup();
    vi.stubGlobal("navigator", { userAgent: "x" });
    rendre();
    await copier(u);
    expect(await screen.findByRole("alert")).toHaveTextContent(REFUS);
  });
});
