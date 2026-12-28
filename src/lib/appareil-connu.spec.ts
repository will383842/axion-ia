// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";

import {
  DUREE_APPAREIL_S,
  empreinteAdresse,
  idAppareilConnu,
  nomCookieAppareil,
  nouvelleValeurAppareil,
  optionsCookieAppareil,
} from "./appareil-connu";
import { cleConnexionCompte } from "./limites-connexion-admin";

const T0 = Date.UTC(2026, 11, 28, 9);
const entete = (valeur: string, email = "a@b.fr") =>
  `autre=1; ${nomCookieAppareil(email)}=${valeur}; fin=2`;

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret de test des appareils 0123456789";
});

describe("appareil connu", () => {
  it("se relit pour le même compte, quelle que soit la casse de l'adresse", () => {
    const v = nouvelleValeurAppareil("A@b.fr", null, T0)!;
    const id = idAppareilConnu(entete(v), "a@B.fr", T0 + 1000);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    // Le renouvellement garde l'identifiant.
    const v2 = nouvelleValeurAppareil("a@b.fr", id, T0 + 5000)!;
    expect(idAppareilConnu(entete(v2), "a@b.fr", T0 + 6000)).toBe(id);
  });

  it("ne porte pas l'adresse en clair", () => {
    expect(nouvelleValeurAppareil("nom@exemple.fr", null, T0)).not.toMatch(/nom|exemple|@/);
    expect(empreinteAdresse("nom@exemple.fr")).toBe(empreinteAdresse("NOM@exemple.fr"));
  });

  it("autre compte, valeur modifiée, expirée, future, absente ou illisible : inconnu", () => {
    const v = nouvelleValeurAppareil("a@b.fr", null, T0)!;
    expect(idAppareilConnu(entete(v), "c@d.fr", T0)).toBeNull();
    // Même rangée sous le nom de l'autre compte.
    expect(idAppareilConnu(entete(v, "c@d.fr"), "c@d.fr", T0)).toBeNull();
    const champs = v.split(".");
    for (let i = 0; i < champs.length; i++) {
      const autre = champs.slice();
      autre[i] = (autre[i]!.startsWith("1") ? "2" : "1") + autre[i]!.slice(1);
      expect(idAppareilConnu(entete(autre.join(".")), "a@b.fr", T0), `champ ${i}`).toBeNull();
    }
    expect(idAppareilConnu(entete(v), "a@b.fr", T0 + DUREE_APPAREIL_S * 1000 + 1)).toBeNull();
    expect(idAppareilConnu(entete(v), "a@b.fr", T0 - 3_600_000)).toBeNull();
    for (const brut of [
      null,
      "",
      "x",
      `${nomCookieAppareil("a@b.fr")}=`,
      entete("%E9"),
      entete("a.b.c.d"),
    ]) {
      expect(idAppareilConnu(brut, "a@b.fr", T0)).toBeNull();
    }
  });

  it("sans secret : inconnu, aucune valeur, aucune exception", () => {
    const cookie = entete(nouvelleValeurAppareil("a@b.fr", null, T0)!);
    delete process.env["AUTH_SECRET"];
    expect(nomCookieAppareil("a@b.fr")).toBeNull();
    expect(idAppareilConnu(cookie, "a@b.fr", T0)).toBeNull();
    expect(nouvelleValeurAppareil("a@b.fr", null, T0)).toBeNull();
    expect(empreinteAdresse("a@b.fr")).toBeNull();
  });

  it("un cookie par compte : deux comptes sur le même navigateur restent connus", () => {
    const a = nouvelleValeurAppareil("a@b.fr", null, T0)!;
    const c = nouvelleValeurAppareil("c@d.fr", null, T0)!;
    const deux = `${entete(a)}; ${entete(c, "c@d.fr")}`;
    expect(idAppareilConnu(deux, "a@b.fr", T0)).toBe(a.split(".")[1]);
    expect(idAppareilConnu(deux, "c@d.fr", T0)).toBe(c.split(".")[1]);
  });

  it("le nom du cookie est stable, sans donnée personnelle ni empreinte du journal", () => {
    const nom = nomCookieAppareil("nom@exemple.fr")!;
    expect(nom).toMatch(/^axion_appareil_[0-9a-f]{16}$/);
    expect(nomCookieAppareil("NOM@exemple.fr")).toBe(nom);
    expect(empreinteAdresse("nom@exemple.fr")).not.toContain(nom.slice(-16));
  });

  it("attributs du cookie", () => {
    expect(optionsCookieAppareil()).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: DUREE_APPAREIL_S,
    });
  });

  it("choisit la clé du compteur", () => {
    expect(cleConnexionCompte("A@b.fr")).toBe(cleConnexionCompte("a@b.fr"));
    expect(cleConnexionCompte("a@b.fr", null)).toBe("auth:login:email:a@b.fr");
    expect(cleConnexionCompte("a@b.fr", "f00d")).toBe("auth:login:appareil:f00d");
  });
});
