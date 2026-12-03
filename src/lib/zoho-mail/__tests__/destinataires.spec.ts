import { describe, expect, it } from "vitest";

import { extraireDestinataires } from "../destinataires";

describe("extraireDestinataires", () => {
  it("décode les entités HTML et lit l'adresse entre chevrons", () => {
    expect(extraireDestinataires("&quot;Camille D.&quot; &lt;Camille@Exemple.fr&gt;", "")).toEqual([
      { adresse: "camille@exemple.fr", champ: "to" },
    ]);
  });

  it("coupe sur `,` et `;`, garde les adresses nues, écarte le bruit", () => {
    expect(extraireDestinataires("a@b.fr; c@d.fr, pas-une-adresse", "e@f.fr")).toEqual([
      { adresse: "a@b.fr", champ: "to" },
      { adresse: "c@d.fr", champ: "to" },
      { adresse: "e@f.fr", champ: "cc" },
    ]);
  });

  it("dédoublonne, et `to` l'emporte sur `cc`", () => {
    expect(extraireDestinataires("A@b.fr, a@b.fr", "a@b.fr, x@y.fr")).toEqual([
      { adresse: "a@b.fr", champ: "to" },
      { adresse: "x@y.fr", champ: "cc" },
    ]);
  });

  it("retire les adresses internes d'Axion (domaine entier et adresse par défaut)", () => {
    expect(
      extraireDestinataires("contact@axion-ia.com, will@axion-ia.com", "ALIAS@AXION-IA.COM"),
    ).toEqual([]);
    expect(extraireDestinataires("a@sous.axion-ia.com", "")).toEqual([
      { adresse: "a@sous.axion-ia.com", champ: "to" },
    ]);
  });

  it("chaîne vide ou absente : aucun destinataire", () => {
    expect(extraireDestinataires("", "")).toEqual([]);
    expect(extraireDestinataires(undefined, null)).toEqual([]);
  });
});
