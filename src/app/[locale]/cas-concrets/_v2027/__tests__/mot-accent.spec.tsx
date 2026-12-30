/**
 * Mot d'accent des intertitres venus des données (`motAccent`) : « aujourd'hui » est un seul mot, « pas » ne porte
 * jamais l'accent seul. Vérifié sur tous les intertitres des cas concrets enrichis.
 */
import { describe, expect, it } from "vitest";

import { motAccent } from "@/app/[locale]/cas-concrets/_v2027/blocs";
import { HUB } from "@/app/[locale]/cas-concrets/_v2027/textes";
import { enrichiParId, idsEnrichis } from "@/lib/cas-concrets/chargeur-enrichis";

const accent = (texte: string) => {
  const r = motAccent(texte);
  return typeof r === "string" ? null : r.accent;
};
const intertitres = [
  HUB.situations.titre,
  ...idsEnrichis().flatMap((id) => Object.values(enrichiParId(id)!.intertitres)),
].filter((t): t is string => typeof t === "string");

describe("motAccent", () => {
  it("« aujourd'hui », apostrophe droite ou courbe, est un seul mot (SP-08)", () => {
    const sp08 = enrichiParId("SP-08")!.intertitres.demonstration!;
    expect(sp08).toBe("Trois matières, une commande pour aujourd'hui");
    expect(accent(sp08)).toBe("aujourd'hui");
    expect(accent("La commande d’aujourd’hui ?")).toBe("aujourd’hui");
  });

  it("« pas » vient avec le mot qui le précède", () => {
    expect(motAccent("Quand la réponse ne suffit pas")).toEqual({
      avant: "Quand la réponse ne ",
      accent: "suffit pas",
      apres: "",
    });
    expect(motAccent("Et s'il ne vient pas ?")).toEqual({
      avant: "Et s'il ne ",
      accent: "vient pas",
      apres: " ?",
    });
  });

  it("jamais tout le titre, jamais le mot « IA »", () => {
    for (const t of [
      "Questions",
      "Aujourd'hui",
      "Pourquoi pas ?",
      "Ce que fait l'IA",
      "Une IA pas",
    ])
      expect(motAccent(t)).toBe(t);
  });

  it("tous les intertitres : texte identique, ni « pas » ni « hui » seul", () => {
    let accents = 0;
    let avecPas = 0;
    let avecAujourdhui = 0;
    let inchanges = 0;
    for (const texte of intertitres) {
      const r = motAccent(texte);
      if (typeof r === "string") {
        expect(r).toBe(texte);
        inchanges++;
        continue;
      }
      accents++;
      expect(`${r.avant}${r.accent}${r.apres}`).toBe(texte);
      expect(r.avant?.trim()).toBeTruthy();
      expect(["pas", "hui"]).not.toContain(r.accent.toLowerCase());
      expect(r.accent).not.toMatch(/\bIA\b/);
      if (/\spas$/i.test(r.accent)) avecPas++;
      if (/^aujourd['’]hui$/i.test(r.accent)) avecAujourdhui++;
    }
    console.warn(
      JSON.stringify({ total: intertitres.length, accents, inchanges, avecPas, avecAujourdhui }),
    );
    expect(intertitres.length).toBeGreaterThan(3000);
    expect(avecPas).toBeGreaterThan(0);
    expect(avecAujourdhui).toBeGreaterThan(0);
  });
});
