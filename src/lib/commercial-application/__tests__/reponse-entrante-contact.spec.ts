// Lot L5b : les fonctions PURES du relevé des réponses des contacts (texte, citation, en-têtes, domaine).
import { describe, expect, it } from "vitest";

import {
  ADRESSE_SONDE_LIVRAISON,
  LONGUEUR_CORPS_MAX,
  estAdresseDeNotreDomaine,
  estTableOuColonneAbsente,
  idReponseDepuisEntetes,
  messageIdDeReponse,
  normaliserEntetes,
  objetEstUneReponse,
  separerCitation,
  texteDepuisHtml,
  tronquerCorps,
} from "../reponse-entrante";

describe("texteDepuisHtml : le texte seul, jamais le HTML", () => {
  it("retire balises, scripts, styles et commentaires ; garde les retours à la ligne", () => {
    const t = texteDepuisHtml(
      "<html><head><style>p{color:red}</style><title>x</title></head><body><script>alert(1)</script>" +
        "<!-- caché --><p>Bonjour,</p><p>Oui, jeudi me convient.<br>Cordialement</p></body></html>",
    );
    expect(t).toBe("Bonjour,\n\nOui, jeudi me convient.\nCordialement");
    expect(t).not.toMatch(/[<>]|alert|color|caché/);
  });

  it("décode les entités nommées et numériques", () => {
    expect(
      texteDepuisHtml("Caf&eacute; &amp; th&#233; &#x1F600; l&#39;ami &nbsp;ok &inconnue;"),
    ).toBe("Café & thé 😀 l'ami ok &inconnue;");
  });

  it("une citation HTML garde un « > » en début de ligne (elle pourra être repliée)", () => {
    const t = texteDepuisHtml(
      "<div>Merci !</div><blockquote>Le 12 déc. 2026, Axion a écrit :<br>Notre réponse</blockquote>",
    );
    expect(t.split("\n")[0]).toBe("Merci !");
    expect(t).toMatch(/^> Le 12 déc\. 2026, Axion a écrit :$/m);
    expect(t).toMatch(/^> Notre réponse$/m);
  });

  it("des citations imbriquées sont toutes préfixées", () => {
    const t = texteDepuisHtml("<p>Oui</p><blockquote>a<blockquote>b</blockquote></blockquote>");
    expect(t).toMatch(/^> a$/m);
    expect(t).toMatch(/^> > b$/m);
  });

  it("rend une chaîne vide pour rien", () => {
    expect(texteDepuisHtml(null)).toBe("");
    expect(texteDepuisHtml("<div> </div>")).toBe("");
  });
});

describe("separerCitation : ce que la personne a écrit, et ce qu'elle cite", () => {
  it("coupe à « Le … a écrit : »", () => {
    const r = separerCitation(
      "Oui, jeudi.\n\nLe 12 déc. 2026 à 10:00, Axion <contact@axion-ia.com> a écrit :\n> Bonjour",
    );
    expect(r.reponse).toBe("Oui, jeudi.");
    expect(r.citation).toMatch(/^Le 12 déc\. 2026/);
  });

  it("coupe à « On … wrote: » écrit sur deux lignes", () => {
    const r = separerCitation(
      "Thanks\n\nOn Sat, Dec 12, 2026 at 10:00 AM Axion <contact@axion-ia.com>\nwrote:\n> hi",
    );
    expect(r.reponse).toBe("Thanks");
    expect(r.citation).not.toBeNull();
  });

  it("coupe à « ----- Message d'origine ----- » et à « De : … Envoyé : »", () => {
    expect(separerCitation("OK\n-----Message d'origine-----\nDe : a").reponse).toBe("OK");
    const o = separerCitation("OK\nDe : Axion\nEnvoyé : samedi\nÀ : moi\nObjet : x\nbla");
    expect(o.reponse).toBe("OK");
    expect(o.citation).toMatch(/^De : Axion/);
  });

  it("coupe à la première ligne « > »", () => {
    expect(separerCitation("Bien reçu\n> ancien message").reponse).toBe("Bien reçu");
  });

  it("un « De : » seul (sans « Envoyé : » derrière) n'est pas une citation", () => {
    const r = separerCitation("Voici mon avis.\nDe : moi pour vous, un grand merci.");
    expect(r.citation).toBeNull();
  });

  it("sans marque : tout est la réponse ; tout cité : réponse vide", () => {
    expect(separerCitation("Bonjour\nMerci")).toEqual({
      reponse: "Bonjour\nMerci",
      citation: null,
    });
    const tout = separerCitation("> seulement une citation");
    expect(tout.reponse).toBe("");
    expect(tout.citation).toBe("> seulement une citation");
  });

  it("ne perd rien : réponse + citation redonnent le texte", () => {
    const texte = "Oui.\n\nLe 1 déc. 2026, X a écrit :\n> a\n> b";
    const r = separerCitation(texte);
    expect(`${r.reponse}\n\n${r.citation}`).toBe(texte);
  });
});

describe("idReponseDepuisEntetes : notre Message-ID, même si la personne change d'adresse", () => {
  it("lit In-Reply-To puis References, sans doublon", () => {
    const e = normaliserEntetes({
      "In-Reply-To": "<reponse-clx1abcdefgh@axion-ia.com>",
      References:
        "<autre@exemple.fr> <reponse-clx1abcdefgh@axion-ia.com> <reponse-clx2zzzzzzzz@axion-ia.com>",
    });
    expect(idReponseDepuisEntetes(e)).toEqual(["clx1abcdefgh", "clx2zzzzzzzz"]);
  });

  it("ignore tout autre identifiant, et un domaine qui n'est pas le nôtre", () => {
    const e = normaliserEntetes({
      "in-reply-to": "<reponse-clx1abcdefgh@exemple.fr>",
      references: "<abc@axion-ia.com>",
    });
    expect(idReponseDepuisEntetes(e)).toEqual([]);
    expect(idReponseDepuisEntetes(null)).toEqual([]);
  });

  it("messageIdDeReponse est l'inverse exact", () => {
    expect(
      idReponseDepuisEntetes(
        normaliserEntetes({ "in-reply-to": messageIdDeReponse("clx1abcdefgh") }),
      ),
    ).toEqual(["clx1abcdefgh"]);
  });
});

describe("notre domaine, la sonde, l'objet « Re : »", () => {
  it("reconnaît notre domaine et ses sous-domaines, rien d'autre", () => {
    expect(estAdresseDeNotreDomaine("contact@axion-ia.com")).toBe(true);
    expect(estAdresseDeNotreDomaine("x@mail.axion-ia.com")).toBe(true);
    expect(estAdresseDeNotreDomaine(ADRESSE_SONDE_LIVRAISON)).toBe(true);
    expect(estAdresseDeNotreDomaine("x@axion-ia.com.evil.fr")).toBe(false);
    expect(estAdresseDeNotreDomaine("x@notaxion-ia.com")).toBe(false);
    expect(estAdresseDeNotreDomaine("x@exemple.fr")).toBe(false);
    expect(estAdresseDeNotreDomaine(null)).toBe(false);
  });

  it("« Re : » et « RE: » sont des réponses ; « Reçu » et « Référence » non", () => {
    expect(objetEstUneReponse("Re : votre demande")).toBe(true);
    expect(objetEstUneReponse("RE: x")).toBe(true);
    expect(objetEstUneReponse("Re[2]: x")).toBe(true);
    expect(objetEstUneReponse("Reçu pour vous")).toBe(false);
    expect(objetEstUneReponse("Référence 12")).toBe(false);
    expect(objetEstUneReponse(null)).toBe(false);
  });
});

describe("tronquerCorps : 20 000 caractères au plus", () => {
  it("laisse un texte court, coupe un texte long à 20 000 avec « … »", () => {
    expect(tronquerCorps("abc")).toBe("abc");
    const long = "a".repeat(LONGUEUR_CORPS_MAX + 500);
    const t = tronquerCorps(long);
    expect(t.length).toBeLessThanOrEqual(LONGUEUR_CORPS_MAX);
    expect(t.endsWith("…")).toBe(true);
  });

  it("ne coupe jamais une paire de substitution (émoji)", () => {
    const t = tronquerCorps("😀".repeat(20), 10);
    expect(t.length).toBeLessThanOrEqual(10);
    expect(/[\ud800-\udbff]…$/.test(t)).toBe(false);
  });

  it("le plafond du plan est bien 20 000", () => {
    expect(LONGUEUR_CORPS_MAX).toBe(20_000);
  });
});

describe("P2021 et P2022", () => {
  it("table OU colonne absente", () => {
    expect(estTableOuColonneAbsente({ code: "P2021" })).toBe(true);
    expect(estTableOuColonneAbsente({ code: "P2022" })).toBe(true);
    expect(estTableOuColonneAbsente({ code: "P2002" })).toBe(false);
    expect(estTableOuColonneAbsente(null)).toBe(false);
    expect(estTableOuColonneAbsente(new Error("x"))).toBe(false);
  });
});
