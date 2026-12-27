import { describe, expect, it } from "vitest";

import { MAILTO_DROITS } from "@/app/[locale]/mes-donnees/_v2027/contenu-2027";
import { lienGmail, lienOutlook, lireMailto } from "../lire-mailto";

describe("lireMailto", () => {
  it("décode adresse, objet et corps avec accents, sans toucher au « + »", () => {
    expect(
      lireMailto(
        "mailto:contact%40axion-ia.com?subject=Droit%20d%E2%80%99acc%C3%A8s&body=a+b%0D%0A%C3%A9",
      ),
    ).toEqual({ adresse: "contact@axion-ia.com", objet: "Droit d’accès", corps: "a+b\r\né" });
  });

  it.each([
    "mailto:?subject=Titre&body=https%3A%2F%2Fexemple.fr",
    "mailto:",
    "mailto:a@b.fr,c@d.fr",
    "mailto:%3Cscript%3E@x.fr",
    "mailto:Nom%20%3Ca@b.fr%3E",
    "mailto:sans-arobase",
    "mailto:%E0%A4%A@x.fr",
    "https://exemple.fr",
  ])("refuse %s", (href) => {
    expect(lireMailto(href)).toBeNull();
  });

  it("garde l'adresse quand l'objet est mal encodé", () => {
    expect(lireMailto("mailto:a@b.fr?subject=%ZZ")).toEqual({
      adresse: "a@b.fr",
      objet: "",
      corps: "",
    });
  });

  it("encode les liens Gmail et Outlook, sans reprendre les copies cachées", () => {
    const lu = lireMailto(
      "mailto:a@b.fr?subject=%C3%89t%C3%A9%20%26%20co&body=l1%0Al2&bcc=x@y.fr",
    )!;
    for (const lien of [lienGmail(lu), lienOutlook(lu)]) {
      const u = new URL(lien);
      expect(u.searchParams.get("to")).toBe("a@b.fr");
      expect(u.searchParams.get("su") ?? u.searchParams.get("subject")).toBe("Été & co");
      expect(u.searchParams.get("body")).toBe("l1\nl2");
      expect(lien).not.toContain("x%40y");
      expect(lien).not.toContain("+");
    }
  });

  it("le message préparé de « Mes données » a son objet et son corps", () => {
    const lu = lireMailto(MAILTO_DROITS)!;
    expect(lu.adresse).toBe("contact@axion-ia.com");
    expect(lu.objet).toBe("Exercer un droit sur mes données");
    for (const champ of ["Droit demandé", "Nom", "Adresse e-mail concernée"])
      expect(lu.corps).toContain(champ);
  });
});
