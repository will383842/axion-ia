import { describe, expect, it } from "vitest";
import { ALL_KB_FACTS } from "../../../prisma/seeds/content-gen/seed-kb-facts";
import { resolvePriceTokens } from "../../content/pricing-tokens";
import { extractKeyFact } from "./article-enrich";
import { TITRE_AFFICHABLE_MAX, titreAffichable } from "./titre-affichable";

/** Même chemin que le seed (`upsertFact`) : 120 caractères, point final retiré, « … ». */
const titreDuSeed = (texte: string): string => texte.slice(0, 120).replace(/[.…]$/, "") + "…";
const FAITS = ALL_KB_FACTS.map((f) => ({ id: f.id, texte: resolvePriceTokens(f.text, "fr") }));
const vuDe = (id: string): string => {
  const fait = FAITS.find((f) => f.id === id);
  if (!fait) throw new Error(`fait absent : ${id}`);
  return titreAffichable(titreDuSeed(fait.texte));
};

describe("titreAffichable", () => {
  it("titre de ai-act-001 : coupe à la dernière proposition entière, marquée « … »", () => {
    expect(
      titreAffichable(
        "L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024, avec une application par étapes : prat…",
      ),
    ).toBe("L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024…");
  });

  it("un titre qui n'est pas coupé reste intact, même long", () => {
    for (const t of ["Part des entreprises qui utilisent l’IA", "Un mot ".repeat(20) + "fin"]) {
      expect(titreAffichable(t)).toBe(t);
    }
  });

  it("accepte « ... » comme « … »", () => {
    expect(
      titreAffichable(
        "Un audit IA comprend cinq dimensions : gouvernance des données, sécurité des accès, conformité au règlement et usa...",
      ),
    ).toBe("Un audit IA comprend cinq dimensions…");
  });

  it("s'arrête à la fin d'une phrase, pas au point d'une abréviation ni d'une adresse", () => {
    expect(
      titreAffichable(
        "Les données restent dans votre entreprise. Axion-IA.com ne les conserve pa…",
      ),
    ).toBe("Les données restent dans votre entreprise");
    expect(
      titreAffichable(
        "Pour les outils, Axion-IA.com suit l'art. 13 du règlement européen sur l'intelligence artificielle et ses lignes dire…",
      ),
    ).toBe(
      "Pour les outils, Axion-IA.com suit l'art. 13 du règlement européen sur l'intelligence…",
    );
  });

  it("une fin de phrase retenue l'emporte sur les virgules de la phrase suivante", () => {
    expect(vuDe("ville-068")).toBe(
      "Brest est un hub mondial en sciences marines et technologie sous-marine",
    );
  });

  it("un raccourci au dernier mot entier porte toujours « … » : l'affirmation est inachevée", () => {
    expect(vuDe("audit-021")).toBe(
      "Le RGPD art. 22 interdit toute décision automatisée produisant des effets juridiques…",
    );
    expect(vuDe("form-008")).toMatch(/les tâches où le gain de temps…$/);
    expect(vuDe("audit-024")).toMatch(/ne collecte et ne traite…$/);
    expect(vuDe("roi-ia-008")).toMatch(/a montré…$/);
  });

  it("une virgule décimale, une liste entamée ou un complément de tête ne sont pas des limites", () => {
    expect(
      titreAffichable(
        "Le marché français atteint 2,5 milliards d'euros chaque année selon les estimations publiées par les cabinets spécial…",
      ),
    ).toBe("Le marché français atteint 2,5 milliards d'euros chaque année selon les estimations…");
    expect(vuDe("audit-013")).toBe("L'audit de la qualité des données IA évalue 4 dimensions…");
    expect(
      titreAffichable(
        "Selon Accenture Technology Vision 2024, les dirigeants d'entreprise interrogés pensent que l'IA sera au cœur de leur s…",
      ),
    ).toBe(
      "Selon Accenture Technology Vision 2024, les dirigeants d'entreprise interrogés pensent…",
    );
  });

  it("une ouvrante sans fermante : coupe avant elle, même quand le début est court", () => {
    expect(vuDe("web-054")).toBe("L'analyse comportementale IA…");
    expect(
      titreAffichable(
        "La méthode Axion « cas réel d'entreprise apporté par les participants (un devis, un courrier) et repris ensemble pend…",
      ),
    ).toBe("La méthode Axion…");
  });

  it("« pas » et « plus » restent : les retirer inverserait la phrase", () => {
    expect(titreAffichable("L'IA ne remplace pas vos sal…")).toBe("L'IA ne remplace pas vos sal…");
    for (const mot of ["pas", "plus"]) {
      const debut = `Une intelligence artificielle bien installée dans votre entreprise ne remplace ${mot}`;
      expect(titreAffichable(`${debut} administrativement les personnes qui font le trav…`)).toBe(
        `${debut}…`,
      );
    }
  });

  it("vide ou trop court : le titre enregistré, tel quel", () => {
    for (const t of ["…", "...", "Intellig…", "Intelligen…", "« L'intelligence artificielle…"]) {
      expect(titreAffichable(t)).toBe(t);
    }
    const sansEspace = `${"x".repeat(119)}…`;
    expect(titreAffichable(sansEspace)).toBe(sansEspace);
  });

  it("titre complet suivi de « … » par le seed : aucun mot retiré", () => {
    for (const texte of [
      "La gouvernance des données commence par un inventaire.",
      "Axion-IA.com forme vos équipes, vos dirigeants et vos élus.",
      "Le taux d'adoption des outils atteint 47 %.",
    ]) {
      expect(titreAffichable(titreDuSeed(texte))).toBe(`${texte.slice(0, -1)}…`);
    }
  });
});

describe("titres réellement importés", () => {
  it("ni mot coupé, ni ouvrante orpheline, ni vide ; fin de phrase ou « … »", () => {
    expect(FAITS.length).toBeGreaterThan(200);
    for (const { id, texte } of FAITS) {
      const vu = titreAffichable(titreDuSeed(texte));
      const corps = vu.replace(/…$/, "");
      expect(vu.length, id).toBeLessThanOrEqual(TITRE_AFFICHABLE_MAX);
      expect(corps.length, id).toBeGreaterThanOrEqual(25);
      expect(texte.startsWith(corps), id).toBe(true);
      // Mot entier : le caractère suivant du texte complet n'est ni une lettre ni un chiffre.
      expect(texte.charAt(corps.length), id).not.toMatch(/[\p{L}\d]/u);
      expect(corps, id).not.toMatch(/[\s,;:(«–—-]$/u);
      for (const [ouvrante, fermante] of [
        ["(", ")"],
        ["«", "»"],
      ] as const) {
        expect(vu.split(ouvrante).length, `${id} ${ouvrante}`).toBe(vu.split(fermante).length);
      }
      // Sans « … », la coupe tombe sur une vraie fin de phrase du texte complet.
      if (corps === vu) expect(texte.slice(corps.length), id).toMatch(/^\.(?:\s+[\p{Lu}«]|$)/u);
      // Un texte plus court que la coupe du seed n'a pas de mot coupé : il garde son dernier mot.
      if (texte.length < TITRE_AFFICHABLE_MAX && corps !== vu) {
        expect(corps, id).toBe(texte.replace(/[.…]$/, ""));
      }
    }
  });

  it("grands chiffres : jamais une année collée, une borne, un seuil ni une ancienneté", () => {
    const chiffres = FAITS.flatMap(({ id, texte }) => {
      const cle = extractKeyFact({
        type: "industry_use_case",
        title: titreDuSeed(texte),
        excerpt: texte.slice(0, 300),
      });
      return cle ? [{ id, valeur: cle.value }] : [];
    });
    expect(chiffres.length).toBeGreaterThan(50);
    for (const { id, valeur } of chiffres) {
      expect(valeur, id).not.toMatch(/^(?:19|20)\d{2}\s\d/);
      expect(valeur, id).toMatch(/^(?:×\d|\d{1,3}(?: \d{3})*(?:,\d+)? \S)/);
    }
    const parId = Object.fromEntries(chiffres.map((c) => [c.id, c.valeur]));
    expect(parId).toMatchObject({
      "ville-031": "295 000 habitants",
      "ville-006": "522 000 habitants",
      "roi-ia-008": "14 %",
      "roi-ia-012": "15 700 milliards USD",
    });
    // Cible (« >95 % visé »), durée minimale, fourchettes (« 2 600 à 4 400 milliards », « 15-25 % »).
    for (const id of ["audit-013", "audit-028", "roi-ia-001", "roi-ia-043"]) {
      expect(parId[id], id).toBeUndefined();
    }
  });
});
