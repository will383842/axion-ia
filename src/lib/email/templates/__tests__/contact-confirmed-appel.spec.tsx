// Règle « appel réel », C1 : le champ facultatif `appel` de l'accusé « contact-confirmed ».
// Champ ABSENT : rendu et objet identiques À L'OCTET à ceux d'avant (empreintes SHA-256 relevées sur `origin/main`
// avant ce lot, pour trois formes de charge et deux langues). Champ présent : les textes de la fiche.
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const plat = (s: string): string => s.replace(/\s+/g, " ").replace(/\u00a0|\u202f/g, " ");

const CAS: Record<string, Record<string, unknown>> = {
  simple: { submissionId: "sub-1", prenom: "Camille", civilite: "madame", nomFamille: "Démo" },
  equipe: {
    submissionId: "sub-1",
    prenom: "Camille",
    equipe: {
      prenom: "Dominique",
      accord: "f",
      informe: true,
      rappelSouhaite: true,
      depuis: "equipe-d-lyon-email",
      rappelLe: "lundi 7 décembre",
    },
  },
  garde: {
    submissionId: "sub-1",
    prenom: "Camille",
    equipe: {
      prenom: "Dominique",
      informe: true,
      rappelSouhaite: true,
      depuis: "equipe-d-lyon-email",
      promesse: "aujourd'hui à 19 h",
      accordClient: "f",
    },
  },
};

/** [objet, html, texte] relevés sur `origin/main`, avant le champ `appel` ; « equipe-fr » recalé (fiche 14 : bouton sans durée ; slogan du 22/12/2026 dans l'en-tête). « simple-fr », « simple-en », « equipe-en » et « garde-en » recalés par la fiche L1 (accusés par type). Recette du 26/12/2026 : empreintes HTML et texte recalées, seuls les tirets longs du texte changent. */
const AVANT: Record<string, readonly [string, string, string]> = {
  "simple-fr": [
    "645354686566da8a9df2e84351aee30e54d24f8ce888e809b2a2892296a3e2fa",
    "e3fe0a64618e4ac64b0b0d0692cb8453d561b64f4060d9c86b40e9ab5eca8eba",
    "dc6d7ac91063a61b672acb9e513abf162f034f5ec056107195a056bdfae40e03",
  ],
  "simple-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "7d6e93b978187fe73f9f548b254b4f5660495b74111782dcba0eb8f4d0b075b7",
    "8854e793de061e0ae3946f450ffd13f203d62a2dac698cbc15af760a6f784b7d",
  ],
  "equipe-fr": [
    "98c7fb9474f1142cc755a6d8d99d6c00ae984ff2dc2519e7d971c09340b7d32c",
    "80c010931fcee45b6f0056d3c47590f68e0af95c4805a8b33955abf1582ce3c3",
    "e644936774ed067d80268736e88c2c027cdef52c37af5ece4a82e22677c2a566",
  ],
  "equipe-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "e7d8e8ea61fa9c98aa74970319940a92676081942fd4f44098665052b0037a7a",
    "63bc9624e193d16c53b5662768dc4495a9185ca59d3aa123c30438a2768d22bf",
  ],
  "garde-fr": [
    "286694f9ed8dbb819e49008f2f37910ffb5399c1e69432997a6c275859895b32",
    "4d2e6e3968385428102c8dcdc550abc93b5132b63b58253667d4942bde146da2",
    "dc82edb232ddbceb655d091c9e735181a4f7a40bba743868738b4b0f0ad5e247",
  ],
  "garde-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "e7d8e8ea61fa9c98aa74970319940a92676081942fd4f44098665052b0037a7a",
    "63bc9624e193d16c53b5662768dc4495a9185ca59d3aa123c30438a2768d22bf",
  ],
};

const APPEL = { v: 1, offreOuverte: true, prenom: "Dominique", promesse: "demain 12 h" } as const;
const rendre = (p: Record<string, unknown>, loc: "fr" | "en" = "fr") =>
  renderEmailTemplate("contact-confirmed" as never, loc, p);

describe("C1 : champ `appel` absent = rendu d'avant, à l'octet", () => {
  for (const [nom, base] of Object.entries(CAS)) {
    for (const loc of ["fr", "en"] as const) {
      it(`${nom} / ${loc} : sans champ, avec \`appel: undefined\`, avec un champ illisible`, async () => {
        const [objet, html, texte] = AVANT[`${nom}-${loc}`]!;
        for (const p of [
          base,
          { ...base, appel: undefined },
          { ...base, appel: null },
          { ...base, appel: "oui" },
          { ...base, appel: { v: 2, offreOuverte: true, prenom: "Dominique" } },
          { ...base, appel: { v: 1 } },
          { ...base, appel: { v: 1, offreOuverte: "oui" } },
          // Offre ouverte sans prénom : on n'invente pas qui rappelle.
          { ...base, appel: { v: 1, offreOuverte: true } },
        ]) {
          const r = await rendre(p, loc);
          expect(sha(r.subject)).toBe(objet);
          expect(sha(r.html)).toBe(html);
          expect(sha(r.text)).toBe(texte);
        }
      });
    }
  }

  it("l'anglais ignore `appel` même valide (EN désactivé)", async () => {
    const [objet, html, texte] = AVANT["simple-en"]!;
    const r = await rendre({ ...CAS["simple"], appel: APPEL }, "en");
    expect([sha(r.subject), sha(r.html), sha(r.text)]).toEqual([objet, html, texte]);
  });
});

describe("C1 : textes de la fiche", () => {
  const base = CAS["simple"]!;

  it("offre ouverte", async () => {
    const r = await rendre({ ...base, appel: APPEL });
    expect(r.subject).toBe("Votre demande est bien arrivée");
    expect(plat(r.text)).toContain(
      "Votre demande est bien arrivée. Dominique, collaborateur d'Axion-IA.com, ou notre équipe vous contacte d'ici demain 12 h. Vous pouvez aussi répondre à cet e-mail.",
    );
  });

  it("sans offre : l'équipe seule", async () => {
    const r = await rendre({
      ...base,
      appel: { v: 1, offreOuverte: false, prenom: "Dominique", promesse: "18 h 30" },
    });
    expect(r.subject).toBe("Votre demande est bien arrivée");
    const t = plat(r.text);
    expect(t).toContain(
      "Votre demande est bien arrivée. Notre équipe vous contacte d'ici 18 h 30. Vous pouvez aussi répondre à cet e-mail.",
    );
    expect(t).not.toContain("Dominique");
    expect(t).not.toContain("collaborateur indépendant");
  });

  it("sans heure sûre : « rapidement » (absente, ou qui ne ressemble pas à une heure)", async () => {
    for (const promesse of [undefined, "", "bientôt", "demain <b>12 h</b>"]) {
      const a = plat(
        (
          await rendre({
            ...base,
            appel: { v: 1, offreOuverte: true, prenom: "Dominique", promesse },
          })
        ).text,
      );
      expect(a).toContain("ou notre équipe vous contacte rapidement. Vous pouvez aussi répondre");
      expect(a).not.toContain("d'ici");
      const b = plat(
        (await rendre({ ...base, appel: { v: 1, offreOuverte: false, promesse } })).text,
      );
      expect(b).toContain("Notre équipe vous contacte rapidement. Vous pouvez aussi répondre");
    }
  });

  it("le prénom est échappé et borné ; « Axion-IA.com » reste entier", async () => {
    const r = await rendre({
      ...base,
      appel: {
        v: 1,
        offreOuverte: true,
        prenom: '<img src=x onerror="alert(1)">',
        promesse: "18 h",
      },
    });
    expect(r.html).not.toContain("<img src=x");
    expect(r.html).toContain("&lt;img");
    expect(plat(r.text)).toMatch(/collaborateur d'Axion-IA\.com/);
  });

  it("`appel` prime sur le régime garde (une seule promesse dans l'e-mail)", async () => {
    const r = await rendre({ ...CAS["garde"], appel: APPEL });
    const t = plat(r.text);
    expect(t).toContain("d'ici demain 12 h");
    expect(t).not.toContain("Vous êtes rappelé");
  });
});
