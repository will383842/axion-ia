// Règle « appel réel », C1 : le champ facultatif `appel` de l'accusé « contact-confirmed ».
// Champ ABSENT : rendu et objet identiques À L'OCTET à ceux d'avant (empreintes SHA-256 relevées sur `origin/main`
// avant ce lot, pour trois formes de charge et deux langues). Champ présent : les textes de la fiche.
import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

/** [objet, html, texte] relevés sur `origin/main`, avant le champ `appel` ; « equipe-fr » recalé (fiche 14 : bouton sans durée ; slogan du 22/12/2026 dans l'en-tête). « simple-fr », « simple-en », « equipe-en » et « garde-en » recalés par la fiche L1 (accusés par type). Recette du 26/12/2026 : empreintes HTML et texte recalées, seuls les tirets longs du texte changent. Mise en service de l'habillage 2027 (28/12/2026) : empreintes HTML et texte recalées, objets inchangés, adresse du pied sans complément ; l'horloge est figée, le pied imprime l'année. REFONTE-432 (version légère, 29/12/2026) : seules les empreintes HTML sont recalées. */
const AVANT: Record<string, readonly [string, string, string]> = {
  "simple-fr": [
    "645354686566da8a9df2e84351aee30e54d24f8ce888e809b2a2892296a3e2fa",
    "88a307cca3004eca7b30d18e088a0ce03d05fd293d7dc30f280001d213107e77",
    "f266580f02eea6f3082ddcbd84b2e6b0ac8e58626bdbc125da21cf9c1f0e56a1",
  ],
  "simple-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "2809c6d9701103fd1159c1d4cad3f9c5a137a772b2e3fc9e74da3d80f6029f71",
    "5ac127e3e5a006edbb50d495eb12401208c4d3c1c0d46a0db9999f5df9b0e877",
  ],
  "equipe-fr": [
    "98c7fb9474f1142cc755a6d8d99d6c00ae984ff2dc2519e7d971c09340b7d32c",
    "237a51f2799dab2c62007de8b35bfe27eea0c74969d7455204277614c9af270c",
    "aec97f80963c66b6a81795a134c1b124609532e3dc464ee910e302893439651d",
  ],
  "equipe-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "a2cbce81e4dbc10cdc9bf84b4ea069f4a7f227e2b41a2053d5e2b5ddd6fa7c35",
    "cdb17e0d6dbcc34d17959737e6722b8ebe3ae9b6a532557468804aeafb04b7c4",
  ],
  "garde-fr": [
    "286694f9ed8dbb819e49008f2f37910ffb5399c1e69432997a6c275859895b32",
    "c86a4c0b64be454ecdc7b79929f38841cd55cec9d04f73d31886546430d45d61",
    "0133f5c2277e8c9fbedb0b4ab6520244ba21890922292790dead5ad8cab44c4b",
  ],
  "garde-en": [
    "c6d80a15c0af9e2a37df8a66ce0be5df0da8f21e42dfd51c8b016ae774adcd76",
    "a2cbce81e4dbc10cdc9bf84b4ea069f4a7f227e2b41a2053d5e2b5ddd6fa7c35",
    "cdb17e0d6dbcc34d17959737e6722b8ebe3ae9b6a532557468804aeafb04b7c4",
  ],
};

const APPEL = { v: 1, offreOuverte: true, prenom: "Dominique", promesse: "demain 12 h" } as const;
const rendre = (p: Record<string, unknown>, loc: "fr" | "en" = "fr") =>
  renderEmailTemplate("contact-confirmed" as never, loc, p);

describe("C1 : champ `appel` absent = rendu d'avant, à l'octet", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T10:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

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
