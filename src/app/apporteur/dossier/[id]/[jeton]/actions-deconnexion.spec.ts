// Déconnexion de l'espace apporteur : on ne rend jamais « déconnecté » à tort. Un lien faux
// ne révèle rien (aucune lecture), l'identifiant d'exemple n'est pas lu, les champs sont
// tronqués avant toute requête, et la redirection est toujours la même.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lire: vi.fn(),
  deconnecter: vi.fn(),
  noter: vi.fn(async (..._a: unknown[]) => undefined),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  quitter: vi.fn(async (_fd: FormData) => {
    throw new Error("NEXT_REDIRECT:/fr/console/apporteurs/x");
  }),
}));
vi.mock("@/features/apporteurs-reseau/emprunt/commandes", () => ({
  quitterEmpruntAction: (fd: FormData) => h.quitter(fd),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lire(...a),
}));
vi.mock("@/features/apporteurs-reseau/deconnexion", () => ({
  deconnecterApporteur: (...a: unknown[]) => h.deconnecter(...a),
}));
vi.mock("@/features/apporteurs-reseau/journal-connexions-requete", () => ({
  noterConnexionDeLaRequete: (...a: unknown[]) => h.noter(...a),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => h.redirect(url),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { seDeconnecterAction } from "./actions-deconnexion";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
/** L'identifiant réel renvoyé par la lecture : il diffère de celui du formulaire. */
const ID_RENVOYE = "11111111-1111-4111-8111-111111111111";
const ID_FORMULAIRE = "22222222-2222-4222-8222-222222222222";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const REDIRECTION = "/apporteur/dossier/retrouver?deconnecte=1";

const formulaire = (id: string, jeton: string) => {
  const f = new FormData();
  f.set("id", id);
  f.set("jeton", jeton);
  return f;
};

const champs = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(valeurs)) f.set(cle, valeur);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  h.lire.mockResolvedValue(null);
  h.deconnecter.mockResolvedValue(true);
});

describe("déconnexion par le lien personnel", () => {
  it("lien valide : coupe l'id RENVOYÉ par la lecture (pas celui du formulaire), puis redirige", async () => {
    h.lire.mockResolvedValue({ id: ID_RENVOYE, versionLien: 4 });
    await expect(seDeconnecterAction(formulaire(ID_FORMULAIRE, JETON))).rejects.toThrow(
      /NEXT_REDIRECT/,
    );
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(h.lire).toHaveBeenCalledWith(ID_FORMULAIRE, JETON);
    expect(h.deconnecter).toHaveBeenCalledTimes(1);
    expect(h.deconnecter).toHaveBeenCalledWith(ID_RENVOYE, 4);
    expect(h.deconnecter).not.toHaveBeenCalledWith(ID_FORMULAIRE, expect.anything());
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
    // Historique : la déconnexion est notée sur l'id RENVOYÉ, avec la version du lien coupé.
    expect(h.noter).toHaveBeenCalledTimes(1);
    expect(h.noter).toHaveBeenCalledWith(ID_RENVOYE, "deconnexion", 4);
    // Le jeton du formulaire ne doit apparaître ni dans l'écriture ni dans l'URL.
    expect(JSON.stringify(h.deconnecter.mock.calls)).not.toContain(JETON);
    expect(JSON.stringify(h.redirect.mock.calls)).not.toContain(JETON);
    expect(JSON.stringify(h.redirect.mock.calls)).not.toContain(ID_FORMULAIRE);
  });

  it("coupure non effectuée (déjà déconnecté) : rien n'est noté", async () => {
    h.lire.mockResolvedValue({ id: ID_RENVOYE, versionLien: 4 });
    h.deconnecter.mockResolvedValue(false);
    await expect(seDeconnecterAction(formulaire(ID, JETON))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.noter).not.toHaveBeenCalled();
  });

  it("lien faux ou révoqué : aucune écriture, même redirection", async () => {
    await expect(seDeconnecterAction(formulaire(ID, JETON))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledWith(ID, JETON);
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.noter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("id seul : lecture avec un jeton vide, redirection fixe", async () => {
    await expect(seDeconnecterAction(champs({ id: ID }))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(h.lire).toHaveBeenCalledWith(ID, "");
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledTimes(1);
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("jeton seul : lecture avec un id vide, redirection fixe", async () => {
    await expect(seDeconnecterAction(champs({ jeton: JETON }))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(h.lire).toHaveBeenCalledWith("", JETON);
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledTimes(1);
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("FormData vide : lecture avec deux chaînes vides, redirection fixe", async () => {
    await expect(seDeconnecterAction(new FormData())).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(h.lire).toHaveBeenCalledWith("", "");
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledTimes(1);
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it.each(["' OR 1=1 --", "ẞé💥<script>alert(1)</script>"])(
    "charge hostile %s : aucune écriture, redirection fixe",
    async (charge) => {
      await expect(seDeconnecterAction(formulaire(charge, charge))).rejects.toThrow(
        /NEXT_REDIRECT/,
      );
      expect(h.lire).toHaveBeenCalledWith(charge, charge);
      expect(h.deconnecter).not.toHaveBeenCalled();
      expect(h.redirect).toHaveBeenCalledTimes(1);
      expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
    },
  );

  it("identifiant d'exemple : rien n'est lu, même redirection", async () => {
    await expect(seDeconnecterAction(formulaire(ID_DOSSIER_EXEMPLE, JETON))).rejects.toThrow(
      /NEXT_REDIRECT/,
    );
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.redirect).toHaveBeenCalledWith(REDIRECTION);
  });

  it("identifiant d'exemple en MAJUSCULES : rien n'est lu, même redirection", async () => {
    await expect(
      seDeconnecterAction(formulaire(ID_DOSSIER_EXEMPLE.toUpperCase(), JETON)),
    ).rejects.toThrow(/NEXT_REDIRECT/);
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

describe("« voir en tant que » : se déconnecter quitte l'emprunt", () => {
  it("ne révoque JAMAIS le lien de l'apporteur et n'écrit rien dans son historique", async () => {
    h.lire.mockResolvedValue({ id: ID, versionLien: 4 });
    await expect(seDeconnecterAction(formulaire(ID, "voir-en-tant-que"))).rejects.toThrow(
      /NEXT_REDIRECT/,
    );
    expect(h.quitter).toHaveBeenCalledTimes(1);
    expect(h.quitter.mock.calls[0]![0].get("apporteurId")).toBe(ID);
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.deconnecter).not.toHaveBeenCalled();
    expect(h.noter).not.toHaveBeenCalled();
  });
});
