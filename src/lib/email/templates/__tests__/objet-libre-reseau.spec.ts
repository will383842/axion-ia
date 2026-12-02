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
    expect(remplirModele("Salut {prenom}", { prenom: "{lien}" })).toBe("Salut {lien}");
    expect(variablesInconnues(remplirModele("Salut {prenom}", { prenom: "{nom}" }))).toEqual([]);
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
