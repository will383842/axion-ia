import { describe, expect, it } from "vitest";
import { verifierReglesMarque } from "./commun";
import {
  controlerSeo,
  normaliserMarque,
  occurrencesExactes,
  presenceMotCle,
  versCorrections,
  type EntreeSeo,
} from "./seo-article";

const base = (
  surcharge: Partial<EntreeSeo["article"]> = {},
  e: Partial<EntreeSeo> = {},
): EntreeSeo => ({
  article: {
    directAnswer: "Automatiser les notes de frais fait gagner du temps aux équipes.",
    bodyHtml:
      "<h2>Pourquoi automatiser les notes de frais ?</h2><p>Texte.</p><ul><li>a</li></ul>" +
      "<h2>Comment choisir ?</h2><p>Texte.</p>",
    faq: [],
    ...surcharge,
  },
  motCle: "automatiser notes de frais",
  requetesSecondaires: [],
  planH2: ["Pourquoi automatiser les notes de frais ?", "Comment choisir ?"],
  faits: [],
  ...e,
});

describe("presenceMotCle", () => {
  it("accepte tous les mots significatifs, même dispersés et au pluriel", () => {
    expect(
      presenceMotCle("Comment l IA aide les artisans du batiment", "IA artisan batiment"),
    ).toBe(true);
  });
  it("refuse si un mot manque", () => {
    expect(presenceMotCle("Comment l IA aide les artisans", "IA artisan batiment")).toBe(false);
  });
});

describe("occurrencesExactes", () => {
  it("compte la phrase exacte normalisée", () => {
    expect(occurrencesExactes("Notes de frais. Les notes de frais !", "notes de frais")).toBe(2);
  });
});

describe("controlerSeo", () => {
  it("article conforme : aucun constat", () => {
    expect(controlerSeo(base())).toEqual([]);
  });

  it("réponse directe sans mot-clé : corriger sur directAnswer", () => {
    const c = controlerSeo(base({ directAnswer: "Une réponse sans rapport avec le sujet." }));
    const k = c.find((x) => x.code === "mot_cle_absent_reponse_directe");
    expect(k).toMatchObject({ niveau: "corriger", section: "directAnswer" });
    expect(versCorrections(c)).toEqual([
      expect.objectContaining({
        section: "directAnswer",
        probleme: "mot_cle_absent_reponse_directe",
      }),
    ]);
  });

  it("3 H2 sans mot-clé : avertir, aucune correction", () => {
    const c = controlerSeo(
      base({
        bodyHtml:
          "<h2>Quoi ?</h2><p>a</p><ul><li>a</li></ul><h2>Qui ?</h2><p>b</p><h2>Où ?</h2><p>c</p>",
      }),
    );
    const k = c.filter((x) => x.code === "mot_cle_absent_h2");
    expect(k).toHaveLength(1);
    expect(k[0]!.niveau).toBe("avertir");
    expect(versCorrections(c)).toEqual([]);
  });

  it("mot-clé de 8 mots significatifs : seulement mot_cle_trop_long", () => {
    const c = controlerSeo(
      base(
        { directAnswer: "Rien." },
        {
          motCle:
            "automatiser gestion comptabilité facturation paie recrutement formation logistique",
        },
      ),
    );
    expect(c.map((x) => x.code)).toEqual(["mot_cle_trop_long"]);
  });

  it("bourrage : plus d'1 pour 100 mots ET plus de 6 au total", () => {
    const bourre = Array(8).fill("automatiser notes de frais").join(" ");
    const c = controlerSeo(base({ directAnswer: `${bourre}.` }));
    expect(c.some((x) => x.code === "mot_cle_bourrage")).toBe(true);
  });

  it("moins de 3 requêtes secondaires présentes : avertir", () => {
    const c = controlerSeo(
      base({}, { requetesSecondaires: ["justificatif", "plafond", "remboursement", "carte"] }),
    );
    expect(c.some((x) => x.code === "secondaires_insuffisants")).toBe(true);
  });

  it("GEO : chiffre sans année, H2 sans question, ni liste ni tableau, liens", () => {
    const c = controlerSeo(
      base(
        {
          bodyHtml:
            '<h2>Automatiser les notes de frais</h2><p>Le coût est de 40 <a href="https://src.fr/x">source</a>.</p>',
        },
        { faits: [{ url: "https://src.fr/x" }], liensInternesMin: 2 },
      ),
    );
    const codes = c.map((x) => x.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "chiffre_sans_annee",
        "h2_peu_de_questions",
        "ni_liste_ni_tableau",
        "liens_internes_insuffisants",
      ]),
    );
    expect(c.every((x) => x.niveau === "avertir")).toBe(true);
  });

  it("aucun constat « corriger » n'a une section null", () => {
    const cas = [
      base({ directAnswer: "Sans rapport." }),
      base({ bodyHtml: "<p>rien</p>" }),
      base({}, { motCle: "a b c d e f g h" }),
    ];
    for (const e of cas) {
      for (const c of controlerSeo(e)) {
        if (c.niveau === "corriger") expect(c.section).not.toBeNull();
      }
    }
  });
});

describe("normaliserMarque", () => {
  it("remplace dans les nœuds texte, jamais dans href ni attribut", () => {
    const html =
      '<p>Axion IA aide. <a href="https://axion-ia.com/Axion-IA" title="Axion IA">Axion-IA</a></p>';
    const r = normaliserMarque(html);
    expect(r).toContain('href="https://axion-ia.com/Axion-IA"');
    expect(r).toContain('title="Axion IA"');
    expect(r.match(/Axion-IA\.com/g)).toHaveLength(2);
  });
  it("est idempotent", () => {
    const une = normaliserMarque("<p>Axion IA et Axion-IA.com</p>");
    expect(normaliserMarque(une)).toBe(une);
    expect(une).toBe("<p>Axion-IA.com et Axion-IA.com</p>");
  });
  it("la forme normalisée ne déclenche aucun motif de marque", () => {
    expect(verifierReglesMarque("Axion-IA.com accompagne les équipes.")).toEqual([]);
  });
});

describe("normaliserMarque : cas limites", () => {
  it("point final normalisé ; domaines, suffixes et blocs de code laissés tels quels", () => {
    expect(normaliserMarque("<p>Avec Axion IA.</p>")).toBe("<p>Avec Axion-IA.com.</p>");
    expect(normaliserMarque("<p>axion-ia.fr et Axion-IA-Pro</p>")).toBe(
      "<p>axion-ia.fr et Axion-IA-Pro</p>",
    );
    const code = "<pre><code>Axion IA</code></pre><p>Axion IA</p>";
    expect(normaliserMarque(code)).toBe("<pre><code>Axion IA</code></pre><p>Axion-IA.com</p>");
  });
});
