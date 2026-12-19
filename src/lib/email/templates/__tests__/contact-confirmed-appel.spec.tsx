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

/** [objet, html, texte] relevés sur `origin/main`, avant le champ `appel`. */
const AVANT: Record<string, readonly [string, string, string]> = {
  "simple-fr": [
    "a3c02864d3687f0c32a1656f6b0e96f67588485369f23f44ab1125e96ba400c3",
    "99568072658c264bad3ed67ce0337cff0b1a2910df02b4f553f43350d833a9b3",
    "f1f07441644269157875a09a8e0c85d33e9bd86ea5fc3028a3ba3580cfeece7b",
  ],
  "simple-en": [
    "6750e23c415548c8ec4198a86058ea8e6caf07665ffc31d2bd2e32f2dc2052ca",
    "c0c7d7d6e901f29920ffc14ba2bbb3922e0fc0b3491cb3e66767aabf716fcfaf",
    "9a962a5b3fb40d971479b369a88b72f15410b20a893e635d7805761f36866147",
  ],
  "equipe-fr": [
    "98c7fb9474f1142cc755a6d8d99d6c00ae984ff2dc2519e7d971c09340b7d32c",
    "010b875eaf167d629f7971e2699022f9b559f25ba18702157d038df05615f959",
    "562516cb8863c6880bcb4c149ae57244d10f40a9ed461c46739ba27700c20c46",
  ],
  "equipe-en": [
    "6750e23c415548c8ec4198a86058ea8e6caf07665ffc31d2bd2e32f2dc2052ca",
    "c7f5f98cb8e9a5d7392f1f7ab4fee2364b35dea870d40153df305d0d6eff9f6e",
    "e937f7ad06e29fde92f6719b6379a9e2e38f5dfbbab9aebf9593b0673e90b549",
  ],
  "garde-fr": [
    "286694f9ed8dbb819e49008f2f37910ffb5399c1e69432997a6c275859895b32",
    "7ea22caad536bae1a149f6a10ccf65430624022b88f6a1f603bd9c9f3d0576ba",
    "4ad57f8b266445bda22e1ea684f4c2cad0d42cfa76a51703c460146dfa0e88f8",
  ],
  "garde-en": [
    "6750e23c415548c8ec4198a86058ea8e6caf07665ffc31d2bd2e32f2dc2052ca",
    "c7f5f98cb8e9a5d7392f1f7ab4fee2364b35dea870d40153df305d0d6eff9f6e",
    "e937f7ad06e29fde92f6719b6379a9e2e38f5dfbbab9aebf9593b0673e90b549",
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
      "Votre demande est bien arrivée. Dominique, collaborateur indépendant d'Axion-IA.com, ou notre équipe vous contacte d'ici demain 12 h. Vous pouvez aussi répondre à cet e-mail.",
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
    expect(plat(r.text)).toMatch(/collaborateur indépendant d'Axion-IA\.com/);
  });

  it("`appel` prime sur le régime garde (une seule promesse dans l'e-mail)", async () => {
    const r = await rendre({ ...CAS["garde"], appel: APPEL });
    const t = plat(r.text);
    expect(t).toContain("d'ici demain 12 h");
    expect(t).not.toContain("Vous êtes rappelé");
  });
});
