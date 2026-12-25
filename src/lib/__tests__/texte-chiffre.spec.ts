import { describe, it, expect, afterEach, vi } from "vitest";
import { encryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { contientTexteChiffre, masquerTexteChiffre, retirerTexteChiffre } from "../texte-chiffre";

afterEach(() => vi.unstubAllEnvs());

function chiffre(valeur: string, v2 = false): string {
  vi.stubEnv("PII_ENCRYPTION_KEY", "a".repeat(64));
  return v2 ? encryptPii(valeur, { aad: "x" }) : encryptPii(valeur);
}

describe("détection", () => {
  it("reconnaît ce que pii-crypto produit (v1 et v2)", () => {
    expect(contientTexteChiffre(`Bonjour ${chiffre("Camille")},`)).toBe(true);
    expect(contientTexteChiffre(chiffre("Camille", true))).toBe(true);
  });

  it("reconnaît une valeur mise en majuscules ou encodée dans une adresse", () => {
    const c = chiffre("Camille");
    expect(contientTexteChiffre(c.toUpperCase())).toBe(true);
    expect(contientTexteChiffre(`?x=${encodeURIComponent(c)}`)).toBe(true);
  });

  it("reconnaît le texte de remplacement, brut, HTML et MarkdownV2", () => {
    const t = PII_DECRYPT_PLACEHOLDER;
    for (const forme of [
      t,
      t.replace("—", "&mdash;"),
      t.replace("—", "&#8212;"),
      t.replace("—", "&#x2014;"),
      t.replace("[", "\\[").replace("]", "\\]"),
    ]) {
      expect(contientTexteChiffre(`Bonjour ${forme},`)).toBe(true);
    }
  });

  it("laisse passer une phrase qui cite le préfixe", () => {
    for (const phrase of [
      "Le format commence par enc:v1: puis des données.",
      "enc:v1:abc:def:123",
      "enc:v2:<iv>:<chiffré>:<tag>",
      "[encrypted]",
      "",
    ]) {
      expect(contientTexteChiffre(phrase)).toBe(false);
    }
  });

  it("reste rapide sur un long texte piégeux", () => {
    const debut = Date.now();
    contientTexteChiffre(`enc:v1:${"a".repeat(24)}:`.repeat(2000) + "f".repeat(200_000));
    expect(Date.now() - debut).toBeLessThan(2000);
  });
});

describe("remplacement et retrait", () => {
  it("remplace chaque occurrence, sans caractère réservé MarkdownV2", () => {
    const c = chiffre("Camille");
    expect(masquerTexteChiffre(`A ${c} B ${c} C \\[encrypted — key missing\\]`)).toBe(
      "A non communiqué B non communiqué C non communiqué",
    );
  });

  it("vide les champs texte touchés, sans toucher à l'original, et nomme les champs", () => {
    const c = chiffre("Camille");
    const payload = { prenom: c, n: 2, sous: { liste: ["ok", c] }, date: new Date(0) };
    const r = retirerTexteChiffre(payload);
    expect(r.valeur).toEqual({ prenom: "", n: 2, sous: { liste: ["ok", ""] }, date: new Date(0) });
    expect(r.champs).toEqual(["prenom", "sous.liste.1"]);
    expect(payload.prenom).toBe(c);
  });

  it("ne recopie pas une clé qui n'est pas un nom de champ", () => {
    const r = retirerTexteChiffre({ "a@b.fr": chiffre("x") });
    expect(r.champs).toEqual(["?"]);
  });
});
