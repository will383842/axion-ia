// Objet et variables des modèles d'e-mail du réseau d'apporteurs (chantier Kbis, PR 1).
// Module pur : validation de l'objet, `{prenom}` remplacé, variables inconnues repérées.

import { describe, expect, it } from "vitest";

import {
  OBJET_LIBRE_MAX,
  objetLibreOuNull,
  remplirModele,
  validerObjetLibre,
  variablesInconnues,
} from "../objet-libre-reseau";

describe("validerObjetLibre", () => {
  it("absent : pas de réécriture", () => {
    expect(validerObjetLibre(undefined)).toEqual({ ok: true, objet: undefined });
    expect(validerObjetLibre(null)).toEqual({ ok: true, objet: undefined });
  });

  it("normalise : une ligne, caractères de contrôle retirés, espaces resserrés", () => {
    const r = validerObjetLibre("  Votre \u0007Kbis,\n merci  !  ");
    expect(r).toEqual({ ok: true, objet: "Votre Kbis, merci !" });
  });

  it("refuse le vide, le non-texte et l'objet trop long", () => {
    expect(validerObjetLibre("   ").ok).toBe(false);
    expect(validerObjetLibre(42).ok).toBe(false);
    expect(validerObjetLibre("a".repeat(OBJET_LIBRE_MAX)).ok).toBe(true);
    expect(validerObjetLibre("a".repeat(OBJET_LIBRE_MAX + 1)).ok).toBe(false);
    expect(OBJET_LIBRE_MAX).toBe(150);
  });
});

describe("objetLibreOuNull (lecture tolérante au rendu)", () => {
  it("rend l'objet nettoyé, ou null", () => {
    expect(objetLibreOuNull("Bonjour\nà vous")).toBe("Bonjour à vous");
    expect(objetLibreOuNull("")).toBeNull();
    expect(objetLibreOuNull(undefined)).toBeNull();
    expect(objetLibreOuNull({})).toBeNull();
  });
});

describe("remplirModele", () => {
  it("remplace {prenom}, sans toucher {lien}", () => {
    expect(remplirModele("Bonjour {prenom} ! {lien}", { prenom: "Claire" })).toBe(
      "Bonjour Claire ! {lien}",
    );
  });

  it("sans prénom, {prenom} disparaît proprement", () => {
    expect(remplirModele("Merci {prenom}, à vite", { prenom: "" })).toBe("Merci, à vite");
  });

  it("le prénom n'est jamais réinterprété (pas de variable cachée dedans)", () => {
    // Les accolades d'une valeur sont retirées : aucune seconde passe ne peut les reprendre.
    expect(remplirModele("Salut {prenom}", { prenom: "{lien}" })).toBe("Salut lien");
    expect(remplirModele("Salut {prenom}", { prenom: "{nom}" })).toBe("Salut nom");
  });

  it("remplit les autres variables en une passe, avec les replis du texte par défaut", () => {
    const v = { prenom: "Léa", entreprise: "ACME", date: "lundi 5 octobre" };
    expect(remplirModele("{prenom}, {entreprise} du {date}.", v)).toBe(
      "Léa, ACME du lundi 5 octobre.",
    );
    expect(remplirModele("{entreprise}", { entreprise: "" })).toBe("l'entreprise");
    expect(remplirModele("Reçu du {date}.", { date: "" })).toBe("Reçu.");
    expect(remplirModele("Écrit chez {entreprise}.", { entreprise: "" })).toBe("Écrit.");
    // Une valeur non fournie reste telle quelle.
    expect(remplirModele("{motif}", { prenom: "Léa" })).toBe("{motif}");
  });
});

describe("variablesInconnues", () => {
  it("accepte {prenom} et {lien} seulement", () => {
    expect(variablesInconnues("{prenom} {lien}")).toEqual([]);
  });

  it("refuse {prénom}, {nom} et toute autre accolade, sans doublon", () => {
    expect(variablesInconnues("{prénom} {nom} {nom} {lien}")).toEqual(["{prénom}", "{nom}"]);
  });
});

describe("objetLibrePourGabarit : les huit gabarits modifiables", () => {
  it("l'objet du modèle « prise de contact » (e-mail à l'entreprise) est pris en compte", async () => {
    const { objetLibrePourGabarit } = await import("../apporteur-demarrage");
    const { renderEmailTemplate } = await import("../index");
    const payload = {
      contactName: "Claire Martin",
      entreprise: "Boulangerie Dubois",
      nomApporteur: "Léa Martin",
      objetLibre: "Une présentation de {apporteur} pour {entreprise}",
    };
    expect(objetLibrePourGabarit("entreprise-prise-de-contact-apporteur", payload)).toBe(
      "Une présentation de Léa Martin pour Boulangerie Dubois",
    );
    const r = await renderEmailTemplate(
      "entreprise-prise-de-contact-apporteur" as never,
      "fr",
      payload,
    );
    expect(r.subject).toBe("Une présentation de Léa Martin pour Boulangerie Dubois");
    // Hors des huit gabarits : jamais d'objet réécrit.
    expect(objetLibrePourGabarit("apporteur-compte-change", payload)).toBeNull();
  });
});
