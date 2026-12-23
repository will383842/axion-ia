import { describe, expect, it } from "vitest";

import {
  aujourdhuiParis,
  composerAdresse,
  dateContactValide,
  decouperAdresseRegistre,
  etatPourApporteur,
  LIBELLE_ETAT_DECLARATION,
  MESSAGE_FORMULAIRE_CHANGE,
  validerDeclaration,
} from "../declaration-regles";

const MAINTENANT = new Date("2026-10-05T10:00:00Z");
const BONNE = {
  siret: "732 829 320 00074",
  denomination: "Boulangerie Martin",
  adresseRue: "12 rue des Fleurs",
  adresseCodePostal: "75001",
  adresseVille: "Paris",
  adresseOrigine: "registre",
  personnePrenom: "Claire",
  personneNomFamille: "Durand",
  personneFonction: "Gérante",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "06 12 34 56 78",
  dateContact: "2026-10-01",
};

describe("déclaration d'entreprise — règles pures (art. 3.2)", () => {
  it("accepte une déclaration complète et nettoie le SIRET (contrat 2.6)", () => {
    const r = validerDeclaration(BONNE, MAINTENANT);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.valeur.siret).toBe("73282932000074");
  });

  it.each([
    ["siret", "73282932000075"],
    ["siret", "732829320"],
    ["denomination", ""],
    ["personnePrenom", " "],
    ["personneNomFamille", ""],
    ["personneFonction", ""],
    ["personneEmail", "pas-un-mail"],
    ["personneTelephone", "abc"],
    ["personneTelephone", "12345"],
    ["adresseRue", ""],
    ["adresseCodePostal", ""],
    ["adresseCodePostal", "7500"],
    ["adresseCodePostal", "750012"],
    ["adresseCodePostal", "75O01"],
    ["adresseVille", " "],
    ["adresseOrigine", "inconnue"],
    ["dateContact", ""],
  ])("refuse %s = « %s »", (cle, valeur) => {
    expect(validerDeclaration({ ...BONNE, [cle]: valeur }, MAINTENANT).ok).toBe(false);
  });

  it("refuse un champ absent ou d'un autre type", () => {
    const { personneFonction: _f, ...sans } = BONNE;
    expect(validerDeclaration(sans, MAINTENANT).ok).toBe(false);
    expect(validerDeclaration({ ...BONNE, personnePrenom: 42 }, MAINTENANT).ok).toBe(false);
  });

  it("accepte un portable français et un numéro international (ligne directe ou portable)", () => {
    for (const tel of ["06 39 98 12 34", "0639981234", "+212 6 61 23 45 67", "+33 1 23 45 67 89"])
      expect(validerDeclaration({ ...BONNE, personneTelephone: tel }, MAINTENANT).ok).toBe(true);
  });

  it("le téléphone est facultatif : vide accepté, e-mail toujours obligatoire", () => {
    expect(validerDeclaration({ ...BONNE, personneTelephone: "" }, MAINTENANT).ok).toBe(true);
    expect(validerDeclaration({ ...BONNE, personneTelephone: "   " }, MAINTENANT).ok).toBe(true);
    expect(validerDeclaration({ ...BONNE, personneEmail: "" }, MAINTENANT).ok).toBe(false);
  });

  it("dit les messages en français simple, un par champ manquant", () => {
    const msg = (cle: string) => {
      const r = validerDeclaration({ ...BONNE, [cle]: "" }, MAINTENANT);
      return r.ok ? "" : r.message;
    };
    expect(msg("personnePrenom")).toBe("Indiquez le prénom de la personne rencontrée.");
    expect(msg("personneNomFamille")).toBe("Indiquez le nom de famille de la personne rencontrée.");
    expect(msg("personneFonction")).toBe("Indiquez son poste dans l'entreprise.");
    expect(msg("adresseRue")).toBe("Indiquez l'adresse de l'entreprise (numéro et rue).");
    expect(msg("adresseCodePostal")).toBe("Le code postal doit avoir 5 chiffres.");
    const r = validerDeclaration({ ...BONNE, personneTelephone: "abc" }, MAINTENANT);
    expect(r.ok ? "" : r.message).toMatch(/^Ce numéro n'est pas valide\./);
    for (const c of Object.keys(BONNE).filter((k) => k !== "personneTelephone"))
      expect(msg(c)).not.toMatch(/!|garanti/i);
  });

  it("un ancien onglet (ni prénom ni nom de famille envoyés) reçoit « rechargez la page »", () => {
    const { personnePrenom: _p, personneNomFamille: _n, ...ancien } = BONNE;
    const r = validerDeclaration({ ...ancien, personneNom: "Claire Durand" }, MAINTENANT);
    expect(r).toEqual({ ok: false, message: MESSAGE_FORMULAIRE_CHANGE });
    expect(MESSAGE_FORMULAIRE_CHANGE).toMatch(/rechargez la page/);
  });

  it("compose l'adresse enregistrée et découpe celle du registre", () => {
    expect(composerAdresse(" 12 rue des Fleurs ", "75001", " Paris ")).toBe(
      "12 rue des Fleurs, 75001 Paris",
    );
    expect(decouperAdresseRegistre("12 RUE DES FLEURS 75001 PARIS", "75001", "PARIS")).toEqual({
      rue: "12 RUE DES FLEURS",
      codePostal: "75001",
      ville: "PARIS",
    });
    // Registre muet ou incomplet : null, l'apporteur écrit l'adresse (jamais bloqué).
    expect(decouperAdresseRegistre(null, "75001", "PARIS")).toBeNull();
    expect(decouperAdresseRegistre("12 RUE X", null, "PARIS")).toBeNull();
    expect(decouperAdresseRegistre("12 RUE X", "7500", "PARIS")).toBeNull();
  });

  it("refuse des longueurs excessives", () => {
    expect(validerDeclaration({ ...BONNE, personnePrenom: "x".repeat(76) }, MAINTENANT).ok).toBe(
      false,
    );
    expect(validerDeclaration({ ...BONNE, denomination: "x".repeat(251) }, MAINTENANT).ok).toBe(
      false,
    );
  });

  it("la date : aujourd'hui passe, demain et le 31 février non", () => {
    expect(aujourdhuiParis(MAINTENANT)).toBe("2026-10-05");
    expect(dateContactValide("2026-10-05", MAINTENANT)).toBe(true);
    expect(dateContactValide("2026-10-06", MAINTENANT)).toBe(false);
    expect(dateContactValide("2026-02-31", MAINTENANT)).toBe(false);
    expect(dateContactValide("05/10/2026", MAINTENANT)).toBe(false);
    expect(dateContactValide("2019-12-31", MAINTENANT)).toBe(false);
  });

  it("aucun plafond de déclarations par apporteur n'est exporté (art. 3.7)", async () => {
    const regles = await import("../declaration-regles");
    expect(Object.keys(regles).filter((k) => /MAX|PLAFOND|LIMITE/i.test(k))).toEqual([]);
  });

  // 2026-10-07 (décision de Will) : un état EN CLAIR, avec la date de fin.
  it("l'état montré à l'apporteur : À l'étude, Réservée jusqu'au …, Non disponible, Expirée", () => {
    const recueAt = new Date("2026-10-05T09:00:00Z");
    const base = { recueAt, protegeeJusquAt: null as Date | null };
    const le = new Date("2026-10-07T12:00:00Z");
    // Pas encore traitée : à l'étude, sans date.
    expect(etatPourApporteur({ ...base, statut: "reservee", contactEnvoyeAt: null }, le)).toEqual({
      etat: "a_l_etude",
      jusquAu: null,
    });
    // Contact envoyé : réservée 6 mois À COMPTER DE LA DÉCLARATION.
    expect(etatPourApporteur({ ...base, statut: "reservee", contactEnvoyeAt: le }, le)).toEqual({
      etat: "reservee",
      jusquAu: new Date("2027-04-05T09:00:00Z"),
    });
    // Confirmée : la date de fin enregistrée fait foi.
    const fin = new Date("2027-04-20T00:00:00Z");
    expect(
      etatPourApporteur(
        { ...base, statut: "confirmee", contactEnvoyeAt: le, protegeeJusquAt: fin },
        le,
      ),
    ).toEqual({ etat: "confirmee", jusquAu: fin });
    // Échue : expirée, avec sa date de fin.
    expect(
      etatPourApporteur(
        { ...base, statut: "confirmee", contactEnvoyeAt: le, protegeeJusquAt: fin },
        new Date("2027-05-01T00:00:00Z"),
      ),
    ).toEqual({ etat: "expiree", jusquAu: fin });
    expect(
      etatPourApporteur(
        { ...base, statut: "terminee", contactEnvoyeAt: le, protegeeJusquAt: fin },
        le,
      ),
    ).toEqual({ etat: "expiree", jusquAu: null });
    // Déjà connue, hors champ : non disponible.
    for (const statut of ["deja_connue", "hors_champ"]) {
      expect(etatPourApporteur({ ...base, statut, contactEnvoyeAt: null }, le)).toEqual({
        etat: "non_disponible",
        jusquAu: null,
      });
    }
    // Démentie : non montrée (litige).
    expect(
      etatPourApporteur({ ...base, statut: "dementie", contactEnvoyeAt: null }, le),
    ).toBeNull();
    expect(LIBELLE_ETAT_DECLARATION).toEqual({
      a_l_etude: "À l'étude",
      sans_reponse: "En attente d'une réponse — nous revenons vers vous",
      reservee: "Réservée",
      confirmee: "Confirmée",
      non_disponible: "Non disponible",
      expiree: "Expirée",
      // A1 : avec une réservation seulement (cf. declarations-meme-date-partout.spec.ts).
      terminee: "Terminée",
      validee: "Validée",
      // Art. 3.5 (file d'attente) : ni rang, ni occupant, ni date.
      en_attente: "En attente (l'entreprise n'est pas disponible pour le moment)",
    });
  });
});
