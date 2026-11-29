// Déconnexion de l'espace apporteur : on ne rend jamais « déconnecté » à tort. Un lien faux
// ne révèle rien (aucune lecture), l'identifiant d'exemple n'est pas lu, les champs sont
// tronqués avant toute requête, et la redirection est toujours la même.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lire: vi.fn(),
  deconnecter: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lire(...a),
}));
vi.mock("@/features/apporteurs-reseau/deconnexion", () => ({
  deconnecterApporteur: (...a: unknown[]) => h.deconnecter(...a),
}));
vi.mock("next/navigation", () => ({
  redirect: (...a: unknown[]) => h.redirect(...a),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { seDeconnecterAction } from "./actions-deconnexion";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const REDIRECTION = "/apporteur/dossier/retrouver?deconnecte=1";

const formulaire = (id: string, jeton: string) => {
  const f = new FormData();
  f.set("id", id);
  f.set("jeton", jeton);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  h.lire.mockResolvedValue(null);
  h.deconnecter.mockResolvedValue(true);
});

describe("déconnexion par le lien personnel", () => {
  it("lien valide : coupe le lien à sa version lue, puis redirige", async () => {
    h.lire.mockResolvedValue({ id: ID, versionLien: 4 });
    await expect(seDeconnecterAction(formulaire(ID, JETON))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledWith(ID, JETON);
    expect(h.deconnecter).toHaveBeenCalledWith(ID, 4);
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("lien faux ou révoqué : aucune écriture, même redirection", async () => {
    await expect(seDeconnecterAction(formulaire(ID, JETON))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledWith(ID, JETON);
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("identifiant d'exemple : rien n'est lu, même redirection", async () => {
    await expect(seDeconnecterAction(formulaire(ID_DOSSIER_EXEMPLE, JETON))).rejects.toThrow(
      /NEXT_REDIRECT/,
    );
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("identifiant ou jeton démesuré : tronqué à 100 caractères avant lecture", async () => {
    const id = "a".repeat(150);
    const jeton = "b".repeat(150);
    await expect(seDeconnecterAction(formulaire(id, jeton))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledWith("a".repeat(100), "b".repeat(100));
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });
});
