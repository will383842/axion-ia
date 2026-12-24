/**
 * Tests — interdits de publication (module pur, doctrine Axion-IA).
 *
 * Chaque cas qui doit bloquer est rejoué dans huit variantes typographiques
 * (accents, majuscules, espaces insécables, apostrophe courbe, trait d'union
 * insécable, trait d'union conditionnel). Les phrases saines ne doivent jamais
 * être bloquées, quelle que soit la variante.
 */

import { describe, expect, it, vi } from "vitest";
import {
  detecterInterdits,
  detecterInterditsSurface,
  normaliserPourControle,
  type OptionsInterdits,
} from "../interdits-publication";
import {
  CAS_BLOQUANTS,
  CAS_BLOQUANTS_ELARGI,
  CAS_NON_ATTRAPES,
  CAS_SAINS,
  variantes,
} from "./interdits-publication.cas";

const STRICT: OptionsInterdits = { actualite: false, financementPublicAutorise: false };

const codes = (t: string, o: OptionsInterdits = STRICT) =>
  detecterInterdits(t, o).map((d) => d.code);

describe("normaliserPourControle", () => {
  it("retire accents, balises, insécables, apostrophes et tirets typographiques", () => {
    expect(normaliserPourControle("<p>L’Étude de cas ‑ Œuvre</p>")).toBe(
      " l'etude de cas - oeuvre ",
    );
  });

  it("décode les entités courantes", () => {
    expect(normaliserPourControle("Qualit&eacute; &amp; l&rsquo;&agrave;")).toBe("qualite & l'a");
  });

  it("retire le trait d'union conditionnel et les espaces de largeur nulle", () => {
    expect(normaliserPourControle("Quali­o​pi")).toBe("qualiopi");
  });
});

describe("detecterInterdits — cas qui doivent bloquer", () => {
  it("compte au moins 40 cas", () => {
    expect(CAS_BLOQUANTS.length).toBeGreaterThanOrEqual(40);
  });

  for (const [code, phrase] of CAS_BLOQUANTS) {
    it(`${code} : ${phrase}`, () => {
      for (const v of variantes(phrase)) {
        expect(codes(v), JSON.stringify(v)).toContain(code);
      }
    });
  }

  it("Qualiopi avec trait d'union conditionnel au milieu du mot", () => {
    expect(codes("Certifié Quali­opi")).toContain("qualiopi");
  });
});

describe("detecterInterdits — phrases saines", () => {
  it("compte au moins 30 phrases", () => {
    expect(CAS_SAINS.length).toBeGreaterThanOrEqual(30);
  });

  for (const phrase of CAS_SAINS) {
    it(phrase, () => {
      for (const v of variantes(phrase)) {
        expect(codes(v), JSON.stringify(v)).toEqual([]);
      }
    });
  }
});

describe("detecterInterdits — options", () => {
  const opco = "Une prise en charge par votre OPCO ou France Travail est possible.";

  it("bloque OPCO / France Travail quand le financement public n'est pas autorisé", () => {
    expect(codes(opco, { actualite: false, financementPublicAutorise: false })).toContain(
      "financement-public",
    );
  });

  it("accepte OPCO / France Travail quand le financement public est autorisé", () => {
    expect(codes(opco, { actualite: false, financementPublicAutorise: true })).not.toContain(
      "financement-public",
    );
  });

  const citation =
    "« Nous déployons l'assistant dans tous les services cette année », a déclaré le directeur général.";

  it("bloque une citation suivie d'une fonction hors actualité", () => {
    expect(codes(citation)).toContain("citation-temoin");
  });

  it("accepte une citation suivie d'une fonction dans une actualité", () => {
    expect(codes(citation, { actualite: true, financementPublicAutorise: false })).not.toContain(
      "citation-temoin",
    );
  });

  it("renvoie l'extrait et le nombre d'occurrences", () => {
    const r = detecterInterdits("Qualiopi, puis encore Qualiopi.", STRICT);
    expect(r).toHaveLength(1);
    expect(r[0]!.code).toBe("qualiopi");
    expect(r[0]!.occurrences).toBe(2);
    expect(r[0]!.extrait.toLowerCase()).toContain("qualiopi");
  });

  it("Grenoble (le siège) n'est plus un interdit", () => {
    expect(
      detecterInterdits("Notre siège est à Grenoble, nous intervenons partout.", STRICT),
    ).toEqual([]);
  });

  it("un texte vide ne renvoie rien", () => {
    expect(detecterInterdits("", STRICT)).toEqual([]);
  });
});

describe("detecterInterditsSurface", () => {
  it("désigne le champ fautif et ignore les champs vides", () => {
    const r = detecterInterditsSurface(
      { titre: "Un titre sain", metaTitre: "Certifié Qualiopi", pointCle: undefined, corps: "" },
      STRICT,
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ code: "qualiopi", champ: "metaTitre" });
  });
});

describe("stat-axion élargi (CONTENU_STAT_AXION_ELARGI)", () => {
  /** Recharge le module avec la valeur voulue du réglage. */
  async function charger(valeur: string | undefined) {
    vi.stubEnv("CONTENU_STAT_AXION_ELARGI", valeur);
    vi.resetModules();
    const charge = await import("../interdits-publication");
    vi.unstubAllEnvs();
    return charge;
  }

  // Copie du motif de `main`, avant l'élargissement.
  const B = "(?<![a-z0-9])";
  const MOTIF_MAIN = String.raw`${B}(?:donnees|mesures|chiffres|statistiques?|etude|enquete|barometre|observatoire|analyse)s? (?:internes? )?(?:d'|de |du )?axion-?ia|${B}axion-?ia,? \(?20[0-9]{2}|source ?: ?axion|${B}etude interne|${B}evaluations? 20[0-9]{2}|${B}n ?= ?[0-9]`;
  const phrases = [...CAS_BLOQUANTS_ELARGI.map(([, p]) => p), ...CAS_NON_ATTRAPES, ...CAS_SAINS];

  it.each([undefined, "", "1", "TRUE", "false"])(
    "réglage %j : identique à main",
    async (valeur) => {
      const m = await charger(valeur);
      const entrees = m.MOTIFS_INTERDITS.filter((x) => x.code === "stat-axion");
      expect(entrees.map((x) => [x.re.source, x.re.flags, x.excuse])).toEqual([
        [new RegExp(MOTIF_MAIN).source, "g", undefined],
      ]);
      expect(m.motifInterdit("stat-axion").source).toBe(new RegExp(MOTIF_MAIN).source);
      for (const phrase of phrases) {
        for (const v of variantes(phrase)) {
          const attendu = new RegExp(MOTIF_MAIN).test(m.normaliserPourControle(v));
          const bloque = m.detecterInterdits(v, STRICT).some((d) => d.code === "stat-axion");
          expect(bloque, JSON.stringify(v)).toBe(attendu);
        }
      }
    },
  );

  it("allumé : bloque les cas élargis, un seul constat par phrase", async () => {
    const m = await charger("true");
    for (const [code, phrase] of [...CAS_BLOQUANTS, ...CAS_BLOQUANTS_ELARGI]) {
      for (const v of variantes(phrase)) {
        const trouves = m.detecterInterdits(v, STRICT).map((d) => d.code);
        expect(trouves, JSON.stringify(v)).toContain(code);
        expect(new Set(trouves).size, JSON.stringify(v)).toBe(trouves.length);
        expect(m.motifInterdit(code).test(m.normaliserPourControle(v)), v).toBe(true);
      }
    }
  });

  it("allumé : laisse passer les phrases saines", async () => {
    const m = await charger("true");
    for (const phrase of [...CAS_SAINS, ...CAS_NON_ATTRAPES]) {
      for (const v of variantes(phrase)) {
        expect(m.detecterInterdits(v, STRICT), JSON.stringify(v)).toEqual([]);
      }
    }
  });
});
