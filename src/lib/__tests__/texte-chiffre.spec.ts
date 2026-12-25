import { describe, it, expect, afterEach, vi } from "vitest";
import { encryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { contientTexteChiffre, masquerTexteChiffre, retirerTexteChiffre } from "../texte-chiffre";

afterEach(() => vi.unstubAllEnvs());

/** Coupé avant le tiret : trop court pour être reconnu. */
const avantLeTiret = () => PII_DECRYPT_PLACEHOLDER.slice(0, PII_DECRYPT_PLACEHOLDER.indexOf("—"));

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

  it("reconnaît une valeur coupée dès 8 caractères hexadécimaux, v1 et v2", () => {
    for (const v2 of [false, true]) {
      const c = chiffre("Camille", v2);
      for (const n of [15, 30, 45, c.length - 1]) {
        expect(contientTexteChiffre(`A ${c.slice(0, n)}… B`)).toBe(true);
        expect(masquerTexteChiffre(`A ${c.slice(0, n)}… B`)).toBe("A non communiqué… B");
      }
      expect(masquerTexteChiffre(`A ${c} B`)).toBe("A non communiqué B");
      expect(masquerTexteChiffre(encodeURIComponent(c))).toBe("non communiqué");
    }
  });

  it("reconnaît le texte de remplacement encodé dans une adresse, entier ou coupé", () => {
    const encode = encodeURIComponent(PII_DECRYPT_PLACEHOLDER);
    for (const forme of [encode, encode.replace(/%20/g, "+"), encode.slice(0, 20)]) {
      expect(contientTexteChiffre(`?x=${forme}`)).toBe(true);
      expect(masquerTexteChiffre(`?x=${forme}&y=1`)).toContain("?x=non communiqué");
    }
  });

  it("reconnaît le texte de remplacement brut mais coupé", () => {
    const t = PII_DECRYPT_PLACEHOLDER;
    const debut = t.indexOf("—") + 1;
    for (let n = debut; n < t.length; n++) {
      expect(contientTexteChiffre(`Bonjour ${t.slice(0, n)}…`)).toBe(true);
    }
    for (const forme of [
      t.slice(0, debut),
      t.slice(0, debut).replace("—", "&mdash;"),
      t.slice(0, debut).replace("[", "\\["),
    ]) {
      expect(masquerTexteChiffre(`A ${forme}… B`)).toBe("A non communiqué… B");
    }
    expect(masquerTexteChiffre(`A ${t} B`)).toBe("A non communiqué B");
  });

  it("laisse passer un crochet qui ressemble au début du remplacement", () => {
    for (const phrase of [
      avantLeTiret(),
      "[encrypted file]",
      "[encrypted data — v2]",
      "Fichier [encrypted - key]",
      "un fichier encrypted — key missing",
    ]) {
      expect(contientTexteChiffre(phrase)).toBe(false);
    }
  });

  it("reste rapide sur un gros HTML", () => {
    const html = `<p style="a:b">enc:v1: enc:v1:abcdef </p>`.repeat(50_000);
    const debut = Date.now();
    expect(contientTexteChiffre(html)).toBe(false);
    expect(masquerTexteChiffre(html)).toBe(html);
    expect(Date.now() - debut).toBeLessThan(2000);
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
