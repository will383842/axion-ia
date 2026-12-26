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
    "b335a25a00a82ce976a7466a8628a10dd2b272e4ddde977344b4aadb59ea9d6d",
    "d1be98d80c28c7a644cf145cbbc11beaaac6e250ef25a87f569bf92ffebb7598",
  ],
  "simple-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "9840e846b7d5d8d6349973a6acfe5cd7ac84ab6f0e7a1d1db7545fef4a285eee",
    "4dccb5c587340585f5ebea2b698d78814a20b157182e4b0f67717f4a4012334b",
  ],
  "equipe-fr": [
    "98c7fb9474f1142cc755a6d8d99d6c00ae984ff2dc2519e7d971c09340b7d32c",
    "be72596b329d3e74393cb1428a1c1b16f1bd43aee418bb51db1af9a4a3d3f4a7",
    "bd42fb58d4e52b78c273fb7bc0bb1e259dfcb5d169723bef739313a0b98c82d1",
  ],
  "equipe-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "6a204fc22cf232acf7f1b91bd65d1ff7b6f5e5f02f06162982812bec1721ae47",
    "db61adb61f2a3c06b3354c4c1521b98b2500e7a253ddfb46d97bf20fca74075a",
  ],
  "garde-fr": [
    "286694f9ed8dbb819e49008f2f37910ffb5399c1e69432997a6c275859895b32",
    "70e205a0a9ff8d6fa673d7fe140ea05c1feeb7c110fad350e1bc83733f463347",
    "77cbb03705f5ff8d32734f4221448976829a721f770bb738bd774ffe1c6c70fd",
  ],
  "garde-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "6a204fc22cf232acf7f1b91bd65d1ff7b6f5e5f02f06162982812bec1721ae47",
    "db61adb61f2a3c06b3354c4c1521b98b2500e7a253ddfb46d97bf20fca74075a",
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
