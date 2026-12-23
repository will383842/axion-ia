// Lot 1 des écarts de données (13/12/2026) : sources uniques du premier contact et de la cible.
// Refuse le RETOUR, dans les fichiers du lot, des motifs corrigés : durée du premier échange,
// « PME et TPE » comme cible, borne « 2 à 250 salariés », slogan « bout en bout des PME »,
// promesses retirées de la charte. Les fichiers HORS lot (lots 2 à 9) ne sont pas lus ici.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RACINE = join(__dirname, "../../..");
const lire = (rel: string) => readFileSync(join(RACINE, rel), "utf8");

/** Retire les commentaires : seuls le code et les textes servis comptent. */
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

const FICHIERS_CODE = [
  "src/content/offre.ts",
  "src/server/content-gen/brand/positionnement.ts",
  "src/server/content-gen/brand/guide-conviction.ts",
];
const FICHIERS_CHARTE_BRANCHE = ["docs/charte/charte-axion-ia-com.html"];

/** Les trois littéraux gardés (@deprecated) pour des consommateurs hors lot : vérifiés plus bas. */
const DEPRECIEES = /export const (?:DUREE_RDV|DUREE_RDV_COURTE|EFFECTIF_CIBLE)\b/;

const MOTIFS: ReadonlyArray<readonly [string, RegExp]> = [
  ["durée du premier échange", /\b\d+\s?(?:-\s?\d+\s?)?(?:min\b|minutes?\b)/i],
  ["« PME et TPE » comme cible", /PME et (?:les )?TPE|TPE et PME/],
  ["borne d'effectif", /2 à 250|de 2 à 250|effectifM(?:in|ax)/],
  ["slogan PME", /bout en bout des PME/],
  ["« une fois » sur le prix", /une fois, HT/],
];

describe("lot 1 — aucun motif corrigé ne revient dans les fichiers du lot", () => {
  for (const f of FICHIERS_CODE) {
    it(`${f} : code et textes sans motif retiré`, () => {
      const texte = sansCommentaires(lire(f));
      for (const [nom, re] of MOTIFS) {
        // Les mentions d'INTERDIT (ex. « jamais de slogan « PME » ») sont écrites en toutes lettres
        // dans les consignes : on ne refuse que les motifs, hors phrase d'interdiction.
        const fautes = texte
          .split("\n")
          .filter(
            (l) =>
              re.test(l) &&
              !/jamais|interdit|n'a jamais|ne jamais|\bnot\b/i.test(l) &&
              !DEPRECIEES.test(l),
          );
        expect(fautes, `${f} — ${nom}`).toEqual([]);
      }
    });
  }

  it("offre.ts : la source n'a plus de durée ni de borne dans les DONNÉES (constantes dépréciées seules)", () => {
    const src = lire("src/content/offre.ts");
    expect(sansCommentaires(src)).not.toMatch(/dureeMinutes|effectifMin|effectifMax/);
    expect(src).not.toMatch(/libelle: "PME et TPE"/);
    // Les trois constantes gardées pour des consommateurs hors lot portent @deprecated.
    for (const nom of ["DUREE_RDV", "DUREE_RDV_COURTE", "EFFECTIF_CIBLE"]) {
      expect(src, nom).toMatch(new RegExp(`@deprecated[\\s\\S]{0,700}export const ${nom}\\b`));
    }
  });

  it("charte (md et html) : plus de durée ni de « Diagnostic IA » public", () => {
    for (const f of ["docs/charte/CHARTE-AXION-IA-COM.md", ...FICHIERS_CHARTE_BRANCHE]) {
      const texte = lire(f);
      expect(texte, f).not.toMatch(/Un appel de 45 minutes/);
      expect(texte, f).not.toMatch(/Le nom « Diagnostic IA gratuit » reste/);
    }
  });

  it("charte § 13 bis : les promesses retirées ne reviennent pas", () => {
    const md = lire("docs/charte/CHARTE-AXION-IA-COM.md");
    const debut = md.indexOf("## 13 bis. La Journée IA");
    const fin = md.indexOf("## 14. Accessibilité");
    expect(debut).toBeGreaterThan(0);
    const bloc = md.slice(debut, fin);
    for (const re of [
      /gratuit pendant 1 an/i,
      /des heures gagnées dès le lendemain/i,
      /la journée offerte pour la suite/i,
      /gains trouvés/i,
    ]) {
      expect(bloc, String(re)).not.toMatch(re);
    }
    expect(bloc).toContain("gains identifiés");
    expect(bloc).toContain("PREMIER_CONTACT");
    expect(bloc).not.toContain("outre-mer compris");
    expect(bloc).toContain(
      "Le prix (1 490 € HT, dans vos locaux, partout en France) est lu dans `pricing.ts`.",
    );
    expect(bloc).toContain("n'apparaît que dans les CGV, article 47.5");
  });

  it("guide-conviction : prix sans « une fois » et zone lue de la source", () => {
    const src = lire("src/server/content-gen/brand/guide-conviction.ts");
    expect(src).toContain("${ZONE_LANGUES_JOURNEE_IA}");
    expect(src).not.toMatch(/une fois, HT/);
  });
});
