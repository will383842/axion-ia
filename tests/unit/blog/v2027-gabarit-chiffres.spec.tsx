import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerAnalyse2027 } from "@/app/[locale]/blog/_v2027/gabarits/analyse";
import { preparerChiffres2027 } from "@/app/[locale]/blog/_v2027/gabarits/chiffres";
import type { Releve } from "@/server/content-gen/blog/charger-releve";

const releve: Releve = {
  dateIso: "2026-12-01",
  total: 412,
  constats: [
    { cle: "competitors_use_ai", pct: 61 },
    { cle: "no_formal_strategy", pct: 47 },
    { cle: "rgpd_concern", pct: 38 },
    { cle: "investment_intent", pct: 52 },
  ],
  maturite: [
    { valeur: "exploration", pct: 40 },
    { valeur: "poc", pct: 30 },
    { valeur: "inconnu", pct: 5 },
  ],
};
const entree = (html: string, r?: Releve | null) => ({
  html,
  titre: "T",
  categorySlug: null,
  villeNom: null,
  ...(r === undefined ? {} : { releve: r }),
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const h2 = (id: string, t: string) => `<h2 id="${id}">${t}</h2><p>texte ${id}</p>`;
const corps = h2("a", "Le constat") + h2("b", "Ce qui change") + h2("c", "Fin");
const tout = (s: ReturnType<typeof preparerChiffres2027>) =>
  s.blocs.map((b) => (b.type === "html" ? b.html : "")).join("");

describe("gabarit Chiffres v2027", () => {
  it("est branché sur la clé « chiffres »", () => {
    expect(GABARITS_2027.chiffres).toBe(preparerChiffres2027);
  });

  it("sans relevé : repli sur Analyse, aucun chiffre", () => {
    for (const r of [undefined, null]) {
      const s = preparerChiffres2027(entree(corps, r));
      expect(s).toEqual(preparerAnalyse2027(entree(corps)));
      expect(tout(s)).not.toContain("g-big");
    }
  });

  it("avec relevé : bandeau, chiffres, barres, lecture, texte conservé", () => {
    const s = preparerChiffres2027(entree(corps, releve));
    const h = tout(s);
    expect(s.feuille).toBe("blog-gabarit-chiffres");
    expect(h).toContain("Données au");
    expect(h).toContain("1er décembre 2026");
    expect(h).toContain("61\u00a0%");
    expect(h).toContain("Comment lire ces chiffres");
    expect(h).toContain("412 répondants");
    expect(h).toContain('style="width:40%"');
    expect(h).not.toContain("inconnu");
    for (const t of ["Le constat", "texte b", "Ce qui change", "Fin"]) expect(h).toContain(t);
    expect(h).not.toMatch(/\b00\b|\bxx\b|<h1/i);
  });

  it("le résumé du relevé compte de 40 à 60 mots, quel que soit le relevé", () => {
    const variantes: Releve[] = [
      releve,
      { ...releve, constats: [] },
      { ...releve, constats: [releve.constats[2]!] },
      { ...releve, total: 12345 },
    ];
    for (const r of variantes) {
      const h = tout(preparerChiffres2027(entree(corps, r)));
      const m = /<section class="g-ess"[^>]*><h2[^>]*>[^<]*<\/h2><p>([^<]*)<\/p>/.exec(h);
      const n = (m?.[1] ?? "").split(/\s+/).filter(Boolean).length;
      expect(n).toBeGreaterThanOrEqual(40);
      expect(n).toBeLessThanOrEqual(60);
    }
  });

  it("l'encart vient après le dernier bloc de chiffres, avant la lecture", () => {
    const s = preparerChiffres2027(entree(corps, releve));
    const i = s.pointEncart ?? -1;
    const bloc = (k: number) => {
      const b = s.blocs[k];
      return b && b.type === "html" ? b.html : "";
    };
    expect(bloc(i - 1)).toContain("g-bars");
    expect(bloc(i)).toContain("g-lire");
  });

  it("pas de distribution : aucun Dataset, isBasedOn et citation présents", () => {
    const s = preparerChiffres2027(entree(corps, releve));
    expect(s.jsonLdEnPlus.some((n) => n["@type"] === "Dataset")).toBe(false);
    const n = s.jsonLdEnPlus[0]!;
    expect(n["isBasedOn"]).toEqual({ "@id": "https://axion-ia.com/fr/observatoire-ia#dataset" });
    expect(typeof n["citation"]).toBe("string");
  });

  it("avec distribution : un Dataset", () => {
    const r = {
      ...releve,
      distribution: [{ contentUrl: "https://axion-ia.com/d.csv", encodingFormat: "text/csv" }],
    } as Releve;
    const s = preparerChiffres2027(entree(corps, r));
    expect(s.jsonLdEnPlus.filter((n) => n["@type"] === "Dataset")).toHaveLength(1);
  });

  it("pas de second « L’essentiel » ni de [data-en-bref] ; le bloc passe avant le bandeau", () => {
    const h = tout(preparerChiffres2027(entree(corps, releve)));
    expect(h).not.toContain("L’essentiel");
    expect(h).not.toContain("data-en-bref");
    expect(h).toContain("Le relevé en bref");
    expect(h.indexOf("g-ess")).toBeLessThan(h.indexOf("g-band"));
  });

  it("« Comment lire ces chiffres » : Champ, Période, Échantillon, Limites", () => {
    const h = tout(preparerChiffres2027(entree(corps, releve)));
    for (const dt of ["Champ", "Période", "Échantillon", "Limites"])
      expect(h).toContain(`<dt>${dt}</dt>`);
  });

  it("nom de la marque : « Observatoire Axion-IA.com 2026 », jamais « Axion-IA » seul", () => {
    const r = { ...releve, distribution: [{ contentUrl: "https://axion-ia.com/d.csv" }] };
    const s = preparerChiffres2027(entree(corps, r as Releve));
    const json = JSON.stringify(s.jsonLdEnPlus) + tout(s);
    expect(json).toContain("Observatoire Axion-IA.com 2026");
    expect(json).not.toMatch(/Observatoire Axion-IA(?!\.com)/);
  });

  it("date mal formée : repli sur la date brute, aucune exception", () => {
    const h = tout(preparerChiffres2027(entree(corps, { ...releve, dateIso: "n’importe quoi" })));
    expect(h).toContain("n’importe quoi");
  });

  it("barres bornées entre 0 et 100 %, total nul : repli sur Analyse", () => {
    const r: Releve = {
      ...releve,
      maturite: [
        { valeur: "poc", pct: 250 },
        { valeur: "none", pct: -10 },
      ],
    };
    const h = tout(preparerChiffres2027(entree(corps, r)));
    expect(h).toContain('style="width:100%"');
    expect(h).toContain('style="width:0%"');
    const s = preparerChiffres2027(entree(corps, { ...releve, total: 0 }));
    expect(s).toEqual(preparerAnalyse2027(entree(corps)));
  });

  it("le nœud BlogPosting en plus est un fragment fusionnable par @id (pas d’article complet)", () => {
    const [n] = preparerChiffres2027(entree(corps, releve)).jsonLdEnPlus;
    expect(n?.["@type"]).toBe("BlogPosting");
    expect(n?.["@id"]).toBe("https://axion-ia.com/fr/blog/x#article");
    expect(n).not.toHaveProperty("headline");
  });
});
