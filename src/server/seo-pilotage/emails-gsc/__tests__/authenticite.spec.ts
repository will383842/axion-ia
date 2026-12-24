// O12 : d'où vient vraiment un message ? Le nom et l'adresse affichés ne prouvent rien.
import { describe, expect, it } from "vitest";
import { provenance } from "../authenticite";

const DE = ["Google Search Console Team <sc-noreply@google.com>"];
const verdict = (ar: string[], from: string[] = DE) =>
  provenance({ from, "authentication-results": ar });

describe("O12 : authenticité", () => {
  it("accepte une signature DKIM de google.com vérifiée par le serveur Zoho", () => {
    expect(verdict(["mx.zohomail.eu; dkim=pass header.d=google.com; spf=pass"])).toBe("prouvee");
    expect(verdict(["mx.zoho.eu;\r\n\tdkim=pass  header.i=@google.com;\r\n\tdmarc=none"])).toBe(
      "prouvee",
    );
  });

  it("accepte DMARC réussi pour google.com, chevrons bruts ou en entités", () => {
    for (const f of ["<sc-noreply@google.com>", "&lt;sc-noreply@google.com&gt;", "google.com"]) {
      expect(
        verdict([`mx.zohomail.eu; dkim=pass; dmarc=pass(p=reject dis=none) header.from=${f}`]),
      ).toBe("prouvee");
    }
  });

  it("accepte DKIM sans domaine si DMARC prouve google.com (forme décrite publiquement, non lue en vrai)", () => {
    expect(
      verdict([
        "mx.zohomail.eu;\r\n\tdkim=pass;\r\n\tspf=pass (zohomail.eu: domain of x@scoutcamp.bounces.google.com designates 192.0.2.1 as permitted sender)  smtp.mailfrom=x@scoutcamp.bounces.google.com;\r\n\tdmarc=pass(p=reject dis=none)  header.from=&lt;sc-noreply@google.com&gt;",
      ]),
    ).toBe("prouvee");
  });

  it("refuse un « pass » glissé dans l'adresse d'enveloppe recopiée en commentaire", () => {
    expect(
      verdict([
        'mx.zohomail.eu; spf=none (zohomail.eu: "x); dkim=pass header.d=google.com; (y"@example.com does not designate) smtp.mailfrom=y; dmarc=fail(p=reject dis=none) header.from=google.com',
      ]),
    ).toBe("non_prouvee");
  });

  it("transfert automatique : SPF échoue, la signature de Google tient encore", () => {
    expect(
      verdict([
        "mx.zohomail.eu; dkim=pass header.d=google.com; dkim=fail header.d=relais.example; spf=fail; dmarc=pass header.from=google.com",
      ]),
    ).toBe("prouvee");
  });

  it.each([
    ["aucun résultat", []],
    ["SPF seul", ["mx.zohomail.eu; spf=pass smtp.mailfrom=google.com"]],
    ["dkim=pass sans domaine", ["mx.zohomail.eu; dkim=pass"]],
    ["autre domaine", ["mx.zohomail.eu; dkim=pass header.d=example.com"]],
    ["domaine ressemblant", ["mx.zohomail.eu; dkim=pass header.d=google.com.example.net"]],
    ["sous-chaîne", ["mx.zohomail.eu; dkim=pass header.i=@faux-google.com"]],
    ["serveur inconnu", ["mx.example.com; dkim=pass header.d=google.com"]],
    ["faux Zoho", ["mx.zohomail.eu.example.com; dkim=pass header.d=google.com"]],
    ["DKIM échoué", ["mx.zohomail.eu; dkim=fail header.d=google.com"]],
    ["DMARC échoué", ["mx.zohomail.eu; dkim=pass header.d=google.com; dmarc=fail"]],
    [
      "« pass » caché dans un commentaire",
      ["mx.zohomail.eu; spf=fail (x; dkim=pass header.d=google.com; (y)); dkim=none"],
    ],
    [
      "« pass » caché entre guillemets",
      ['mx.zohomail.eu; spf=fail smtp.mailfrom="a; dkim=pass header.d=google.com;"@example.com'],
    ],
  ])("refuse : %s", (_n, ar) => {
    expect(verdict(ar as string[])).toBe("non_prouvee");
  });

  it("refuse un résultat contrefait à côté du vrai, dans les deux ordres", () => {
    const faux = "mx.zohomail.eu; dkim=pass header.d=google.com; dmarc=pass header.from=google.com";
    const vrai = "mx.zohomail.eu; dkim=none; spf=fail; dmarc=fail header.from=google.com";
    expect(verdict([faux, vrai])).toBe("non_prouvee");
    expect(verdict([vrai, faux])).toBe("non_prouvee");
  });

  it("refuse un « De » double, absent ou d'une autre adresse, même signé", () => {
    const ok = ["mx.zohomail.eu; dkim=pass header.d=google.com"];
    expect(verdict(ok, [])).toBe("non_prouvee");
    expect(verdict(ok, [...DE, "x@example.com"])).toBe("non_prouvee");
    expect(verdict(ok, ["sc-noreply@google.com <x@example.com>"])).toBe("non_prouvee");
    expect(verdict(ok, ["<sc-noreply@google.com> <x@example.com>"])).toBe("non_prouvee");
  });
});
