import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const lireDossierParLien = vi.fn();
const declarerEntreprise = vi.fn();
const checkRateLimit = vi.fn();

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => lireDossierParLien(...a),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  declarerEntreprise: (...a: unknown[]) => declarerEntreprise(...a),
  MESSAGE_NEUTRE: "neutre",
}));
const lireEtablissementParSiret = vi.fn();
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: (...a: unknown[]) => lireEtablissementParSiret(...a),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...a),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import {
  declarerEntrepriseAction,
  rechercherEntrepriseDeclarationAction,
} from "./actions-declaration";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";

function formulaire(): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", JETON);
  fd.set("prevenue", "on");
  fd.set("siret", "73282932000074");
  fd.set("personnePrenom", "Claire");
  fd.set("personneNomFamille", "Durand");
  fd.set("adresseRue", "12 rue des Fleurs");
  fd.set("adresseCodePostal", "75001");
  fd.set("adresseVille", "Paris");
  fd.set("adresseOrigine", "registre");
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  checkRateLimit.mockResolvedValue({ allowed: true });
  lireDossierParLien.mockResolvedValue({ id: ID, statut: "signe" });
  declarerEntreprise.mockResolvedValue({ ok: true });
});

describe("declarerEntrepriseAction", () => {
  it("jeton invalide : réponse neutre, rien n'est déclaré", async () => {
    lireDossierParLien.mockResolvedValue(null);
    expect(await declarerEntrepriseAction(formulaire())).toEqual({ ok: false, message: "neutre" });
    expect(declarerEntreprise).not.toHaveBeenCalled();
  });

  it("statut autre que signé : même réponse neutre", async () => {
    lireDossierParLien.mockResolvedValue({ id: ID, statut: "a_verifier" });
    expect((await declarerEntrepriseAction(formulaire())).ok).toBe(false);
    expect(declarerEntreprise).not.toHaveBeenCalled();
  });

  it("débit dépassé : refus avant toute lecture", async () => {
    checkRateLimit.mockResolvedValue({ allowed: false });
    expect((await declarerEntrepriseAction(formulaire())).ok).toBe(false);
    expect(lireDossierParLien).not.toHaveBeenCalled();
  });

  it("succès : déclare pour l'apporteur du LIEN, jamais pour un identifiant du formulaire", async () => {
    expect(await declarerEntrepriseAction(formulaire())).toEqual({ ok: true });
    expect(declarerEntreprise.mock.calls[0]![0]).toBe(ID);
  });

  it("[E9c] `demandeId` du formulaire est transmis tel quel à la déclaration (le contrôle est dans le service)", async () => {
    const fd = formulaire();
    fd.set("demandeId", "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    await declarerEntrepriseAction(fd);
    expect(declarerEntreprise.mock.calls[0]![1]).toMatchObject({
      demandeId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    });
  });

  it("transmet prénom, nom de famille et adresse SÉPARÉS (jamais un nom unique)", async () => {
    await declarerEntrepriseAction(formulaire());
    const saisie = declarerEntreprise.mock.calls[0]![1];
    expect(saisie).toMatchObject({
      personnePrenom: "Claire",
      personneNomFamille: "Durand",
      adresseRue: "12 rue des Fleurs",
      adresseCodePostal: "75001",
      adresseVille: "Paris",
      adresseOrigine: "registre",
    });
    expect(saisie).not.toHaveProperty("personneNom");
  });

  it("ancien onglet : ni prénom ni nom de famille envoyés = `undefined`, jamais une chaîne vide", async () => {
    const fd = formulaire();
    fd.delete("personnePrenom");
    fd.delete("personneNomFamille");
    fd.set("personneNom", "Claire Durand");
    await declarerEntrepriseAction(fd);
    const saisie = declarerEntreprise.mock.calls[0]![1];
    expect(saisie.personnePrenom).toBeUndefined();
    expect(saisie.personneNomFamille).toBeUndefined();
  });
});

describe("rechercherEntrepriseDeclarationAction : adresse du registre", () => {
  it("rend l'adresse découpée du registre pour pré-remplir", async () => {
    lireEtablissementParSiret.mockResolvedValue({
      ok: true,
      entreprise: {
        denomination: "BOULANGERIE MARTIN",
        adresse: "12 RUE DES FLEURS 75001 PARIS",
        codePostal: "75001",
        ville: "PARIS",
      },
    });
    expect(await rechercherEntrepriseDeclarationAction(ID, JETON, "732 829 320 00074")).toEqual({
      ok: true,
      denomination: "BOULANGERIE MARTIN",
      adresse: { rue: "12 RUE DES FLEURS", codePostal: "75001", ville: "PARIS" },
    });
  });

  it("registre sans adresse : `adresse: null`, la saisie reste possible", async () => {
    lireEtablissementParSiret.mockResolvedValue({
      ok: true,
      entreprise: { denomination: "X", adresse: null, codePostal: null, ville: null },
    });
    expect(await rechercherEntrepriseDeclarationAction(ID, JETON, "73282932000074")).toEqual({
      ok: true,
      denomination: "X",
      adresse: null,
    });
  });

  it("registre muet : `ok: false`, jamais une erreur", async () => {
    lireEtablissementParSiret.mockResolvedValue({ ok: false, raison: "indisponible" });
    expect(await rechercherEntrepriseDeclarationAction(ID, JETON, "73282932000074")).toEqual({
      ok: false,
    });
  });
});
